import { Button, Drawer, NumberInput, Stack, Textarea } from '@mantine/core';
import { Shot, ShotPlanStore } from 'entities/shotPlan';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import s from './shotPlan.module.scss';

interface TransitionEditSheetProps {
  store: ShotPlanStore;
  // Кадр, ПЕРЕД которым идёт перестановка (её мы и редактируем).
  shot: Shot | null;
  autoMinutes: number;
  open: boolean;
  onClose: () => void;
}

interface FormState {
  setupMin: number | '';
  light: string;
  camera: string;
  art: string;
}

function initForm(shot: Shot | null): FormState {
  return {
    setupMin:
      shot?.setupDurationMin !== null && shot?.setupDurationMin !== undefined
        ? shot.setupDurationMin
        : '',
    light: shot?.lightNote ?? '',
    camera: shot?.cameraNote ?? '',
    art: shot?.artNote ?? '',
  };
}

export const TransitionEditSheet = observer(
  (props: TransitionEditSheetProps) => {
    const { store, shot, autoMinutes, open, onClose } = props;
    const [form, setForm] = useState<FormState>(() => initForm(shot));

    useEffect(() => {
      if (open) setForm(initForm(shot));
    }, [open, shot]);

    const set = (patch: Partial<FormState>) =>
      setForm((f) => ({ ...f, ...patch }));

    const onSave = async () => {
      if (!shot) return;
      await store.patchShot(shot.id, {
        setupDurationMin: form.setupMin === '' ? null : Number(form.setupMin),
        lightNote: form.light.trim(),
        cameraNote: form.camera.trim(),
        artNote: form.art.trim(),
      });
      onClose();
    };

    return (
      <Drawer
        opened={open}
        onClose={onClose}
        position="bottom"
        size="80%"
        radius="lg"
        title="Перестановка"
      >
        <Stack gap="sm" pb="xl">
          <NumberInput
            label="Время на перестановку (мин)"
            description={`Если пусто — рассчитается автоматически (сейчас ~${autoMinutes} мин)`}
            min={0}
            placeholder={String(autoMinutes)}
            value={form.setupMin}
            onChange={(v) => set({ setupMin: v === '' ? '' : Number(v) || 0 })}
          />
          <Textarea
            label="Свет — что меняем"
            autosize
            minRows={2}
            placeholder="например: перевесить приборы на контровой"
            value={form.light}
            onChange={(e) => set({ light: e.currentTarget.value })}
          />
          <Textarea
            label="Камера — что меняем"
            autosize
            minRows={2}
            placeholder="например: поставить на кран, объектив 35мм"
            value={form.camera}
            onChange={(e) => set({ camera: e.currentTarget.value })}
          />
          <Textarea
            label="Художка — что меняем"
            autosize
            minRows={2}
            placeholder="например: накрыть стол, убрать вазу"
            value={form.art}
            onChange={(e) => set({ art: e.currentTarget.value })}
          />
          <div className={s.sheetActions}>
            <Button fullWidth onClick={onSave}>
              Сохранить
            </Button>
          </div>
        </Stack>
      </Drawer>
    );
  },
);
