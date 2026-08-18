import {
  ActionIcon,
  Button,
  Drawer,
  Group,
  NumberInput,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { Constraint, parseHHMM, ShotPlanStore } from 'entities/shotPlan';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import s from './shotPlan.module.scss';

interface MeetingChangesSheetProps {
  store: ShotPlanStore;
  open: boolean;
  onClose: () => void;
}

type ChangeType =
  | 'fixTime'
  | 'setDuration'
  | 'pinFirst'
  | 'pinLast'
  | 'adjacent'
  | 'availableUntil'
  | 'availableFrom';

interface ChangeRow {
  key: number;
  type: ChangeType;
  shotId?: string;
  shotIdB?: string;
  actor?: string;
  time?: string;
  minutes?: number;
}

const TYPE_OPTIONS = [
  { value: 'fixTime', label: 'Зафиксировать время сцены' },
  { value: 'setDuration', label: 'Изменить длительность сцены' },
  { value: 'pinFirst', label: 'Снять сцену первой' },
  { value: 'pinLast', label: 'Снять сцену последней' },
  { value: 'adjacent', label: 'Снять две сцены подряд' },
  { value: 'availableUntil', label: 'Актёр доступен до' },
  { value: 'availableFrom', label: 'Актёр доступен с' },
];

export const MeetingChangesSheet = observer(
  (props: MeetingChangesSheetProps) => {
    const { store, open, onClose } = props;
    const [rows, setRows] = useState<ChangeRow[]>([]);
    const [nextKey, setNextKey] = useState(1);

    const shotOptions = (store.plan?.shots ?? []).map((sh) => ({
      value: String(sh.id),
      label: `Сцена ${sh.sceneNo || sh.id}`,
    }));
    const actorOptions = store.actorOptions;

    const addRow = () => {
      setRows((r) => [...r, { key: nextKey, type: 'fixTime' }]);
      setNextKey((k) => k + 1);
    };
    const removeRow = (key: number) =>
      setRows((r) => r.filter((row) => row.key !== key));
    const patchRow = (key: number, patch: Partial<ChangeRow>) =>
      setRows((r) =>
        r.map((row) => (row.key === key ? { ...row, ...patch } : row)),
      );

    const apply = async () => {
      const constraints: Constraint[] = [];
      for (const row of rows) {
        const shotId = row.shotId ? Number(row.shotId) : undefined;
        const shotIdB = row.shotIdB ? Number(row.shotIdB) : undefined;
        const minute = row.time ? parseHHMM(row.time) : null;

        if (row.type === 'fixTime' && shotId && minute !== null) {
          await store.patchShot(shotId, {
            isPinned: true,
            fixedStartMin: minute,
          });
        } else if (
          row.type === 'setDuration' &&
          shotId &&
          row.minutes !== undefined
        ) {
          await store.patchShot(shotId, { estimatedDurationMin: row.minutes });
        } else if (row.type === 'pinFirst' && shotId) {
          constraints.push({ type: 'pinFirst', shotId });
        } else if (row.type === 'pinLast' && shotId) {
          constraints.push({ type: 'pinLast', shotId });
        } else if (row.type === 'adjacent' && shotId && shotIdB) {
          constraints.push({ type: 'adjacent', shotId, shotIdB });
        } else if (
          row.type === 'availableUntil' &&
          row.actor &&
          minute !== null
        ) {
          constraints.push({
            type: 'actorAvailableUntil',
            actor: row.actor,
            minute,
          });
        } else if (
          row.type === 'availableFrom' &&
          row.actor &&
          minute !== null
        ) {
          constraints.push({
            type: 'actorAvailableFrom',
            actor: row.actor,
            minute,
          });
        }
      }
      store.previewOptimize(constraints);
      setRows([]);
      onClose();
    };

    const needsShot = (t: ChangeType) =>
      t !== 'availableUntil' && t !== 'availableFrom';
    const needsActor = (t: ChangeType) =>
      t === 'availableUntil' || t === 'availableFrom';
    const needsTime = (t: ChangeType) =>
      t === 'fixTime' || t === 'availableUntil' || t === 'availableFrom';

    return (
      <Drawer
        opened={open}
        onClose={onClose}
        position="bottom"
        size="80%"
        radius="lg"
        title="Изменения после встречи"
      >
        <Stack gap="sm" pb="xl">
          <Text size="sm" c="dimmed">
            Добавьте структурированные изменения — план пересоберётся с их
            учётом.
          </Text>

          {rows.map((row) => (
            <div key={row.key} className={s.constraintRow}>
              <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
                <Group gap={6} wrap="nowrap">
                  <Select
                    style={{ flex: 1 }}
                    data={TYPE_OPTIONS}
                    value={row.type}
                    allowDeselect={false}
                    onChange={(v) =>
                      patchRow(row.key, {
                        type: (v as ChangeType) ?? 'fixTime',
                      })
                    }
                  />
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => removeRow(row.key)}
                    aria-label="Удалить"
                  >
                    ✕
                  </ActionIcon>
                </Group>

                {needsShot(row.type) && (
                  <Select
                    placeholder="Сцена"
                    data={shotOptions}
                    value={row.shotId ?? null}
                    onChange={(v) =>
                      patchRow(row.key, { shotId: v ?? undefined })
                    }
                  />
                )}
                {row.type === 'adjacent' && (
                  <Select
                    placeholder="и сцена"
                    data={shotOptions}
                    value={row.shotIdB ?? null}
                    onChange={(v) =>
                      patchRow(row.key, { shotIdB: v ?? undefined })
                    }
                  />
                )}
                {needsActor(row.type) && (
                  <Select
                    placeholder="Актёр"
                    data={actorOptions}
                    value={row.actor ?? null}
                    searchable
                    onChange={(v) =>
                      patchRow(row.key, { actor: v ?? undefined })
                    }
                  />
                )}
                {needsTime(row.type) && (
                  <TextInput
                    placeholder="ЧЧ:ММ"
                    value={row.time ?? ''}
                    onChange={(e) =>
                      patchRow(row.key, { time: e.currentTarget.value })
                    }
                  />
                )}
                {row.type === 'setDuration' && (
                  <NumberInput
                    placeholder="Длительность, мин"
                    min={0}
                    value={row.minutes}
                    onChange={(v) =>
                      patchRow(row.key, {
                        minutes: typeof v === 'number' ? v : Number(v) || 0,
                      })
                    }
                  />
                )}
              </Stack>
            </div>
          ))}

          <Button variant="light" onClick={addRow}>
            + Добавить изменение
          </Button>

          <div className={s.sheetActions}>
            <Button
              fullWidth
              style={{ background: 'var(--green)', color: '#010101' }}
              onClick={apply}
              disabled={rows.length === 0}
            >
              Применить и пересобрать
            </Button>
          </div>
        </Stack>
      </Drawer>
    );
  },
);
