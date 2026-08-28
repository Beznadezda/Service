import {
  Autocomplete,
  Button,
  Drawer,
  FileButton,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Switch,
  TagsInput,
  Textarea,
  TextInput,
} from '@mantine/core';
import {
  formatMinutes,
  parseHHMM,
  Shot,
  ShotInput,
  ShotPlanStore,
} from 'entities/shotPlan';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { AppImage } from 'shared/ui/AppImage';
import s from './shotPlan.module.scss';

interface ShotEditSheetProps {
  store: ShotPlanStore;
  shot: Shot | null; // null — создание нового кадра
  open: boolean;
  onClose: () => void;
}

interface FormState {
  sceneNo: string;
  actors: string[];
  scriptText: string;
  description: string;
  notes: string;
  location: string;
  intExt: string;
  dayNight: string;
  estimatedDurationMin: number;
  lightSetup: string;
  cameraSetup: string;
  artSetup: string;
  isPinned: boolean;
  fixedStart: string;
}

function initForm(shot: Shot | null): FormState {
  return {
    sceneNo: shot?.sceneNo ?? '',
    actors: shot?.actors ?? [],
    scriptText: shot?.scriptText ?? '',
    description: shot?.description ?? '',
    notes: shot?.notes ?? '',
    location: shot?.location ?? '',
    intExt: shot?.intExt || 'none',
    dayNight: shot?.dayNight || 'none',
    estimatedDurationMin: shot?.estimatedDurationMin ?? 30,
    lightSetup: shot?.lightSetup ?? '',
    cameraSetup: shot?.cameraSetup ?? '',
    artSetup: shot?.artSetup ?? '',
    isPinned: shot?.isPinned ?? false,
    fixedStart:
      shot?.fixedStartMin !== null && shot?.fixedStartMin !== undefined
        ? formatMinutes(shot.fixedStartMin)
        : '',
  };
}

// Полная форма шлёт пустую строку (а не null) для очищаемых полей: Go-хендлер
// трактует JSON null как «не менять», а "" — как явную очистку до пустого значения.
function toStr(v: string): string {
  return v.trim();
}

function buildInput(form: FormState): ShotInput {
  return {
    sceneNo: toStr(form.sceneNo),
    actors: form.actors,
    scriptText: toStr(form.scriptText),
    description: toStr(form.description),
    notes: toStr(form.notes),
    location: toStr(form.location),
    intExt: form.intExt === 'none' ? '' : form.intExt,
    dayNight: form.dayNight === 'none' ? '' : form.dayNight,
    estimatedDurationMin: form.estimatedDurationMin,
    lightSetup: toStr(form.lightSetup),
    cameraSetup: toStr(form.cameraSetup),
    artSetup: toStr(form.artSetup),
    isPinned: form.isPinned,
    fixedStartMin:
      form.fixedStart.trim() === '' ? null : parseHHMM(form.fixedStart),
  };
}

export const ShotEditSheet = observer((props: ShotEditSheetProps) => {
  const { store, shot, open, onClose } = props;
  const [form, setForm] = useState<FormState>(() => initForm(shot));

  useEffect(() => {
    if (open) setForm(initForm(shot));
  }, [open, shot]);

  const set = (patch: Partial<FormState>) =>
    setForm((f) => ({ ...f, ...patch }));

  const onSave = async () => {
    const input = buildInput(form);
    if (shot) await store.patchShot(shot.id, input);
    else await store.addShot(input);
    onClose();
  };

  const onDelete = async () => {
    if (shot) {
      await store.deleteShotById(shot.id);
      onClose();
    }
  };

  return (
    <Drawer
      opened={open}
      onClose={onClose}
      position="bottom"
      size="92%"
      radius="lg"
      title={shot ? `Сцена ${shot.sceneNo || ''}`.trim() : 'Новый кадр'}
    >
      <Stack gap="sm" pb="xl">
        <Group grow>
          <TextInput
            label="№ сцены"
            value={form.sceneNo}
            onChange={(e) => set({ sceneNo: e.currentTarget.value })}
          />
          <NumberInput
            label="Длительность, мин"
            min={0}
            value={form.estimatedDurationMin}
            onChange={(v) =>
              set({
                estimatedDurationMin:
                  typeof v === 'number' ? v : Number(v) || 0,
              })
            }
          />
        </Group>

        <Autocomplete
          label="Локация / декорация"
          data={store.locationOptions}
          value={form.location}
          onChange={(v) => set({ location: v })}
        />

        <Group grow>
          <div>
            <div className={s.deptTitle}>ИНТ / НАТ</div>
            <SegmentedControl
              fullWidth
              data={[
                { label: '—', value: 'none' },
                { label: 'ИНТ', value: 'ИНТ' },
                { label: 'НАТ', value: 'НАТ' },
              ]}
              value={form.intExt}
              onChange={(v) => set({ intExt: v })}
            />
          </div>
          <div>
            <div className={s.deptTitle}>Режим</div>
            <SegmentedControl
              fullWidth
              data={[
                { label: '—', value: 'none' },
                { label: 'ДЕНЬ', value: 'ДЕНЬ' },
                { label: 'НОЧЬ', value: 'НОЧЬ' },
              ]}
              value={form.dayNight}
              onChange={(v) => set({ dayNight: v })}
            />
          </div>
        </Group>

        <TagsInput
          label="Актёры в кадре"
          data={store.actorOptions}
          value={form.actors}
          onChange={(v) => set({ actors: v })}
        />

        <Textarea
          label="Текст кадра"
          autosize
          minRows={2}
          value={form.scriptText}
          onChange={(e) => set({ scriptText: e.currentTarget.value })}
        />
        <Textarea
          label="Описание кадра"
          autosize
          minRows={2}
          value={form.description}
          onChange={(e) => set({ description: e.currentTarget.value })}
        />

        <div className={s.deptTitle}>Схемы для авто-группировки</div>
        <Autocomplete
          label="Схема света"
          placeholder="например: мягкий, контровой"
          data={store.setupOptions}
          value={form.lightSetup}
          onChange={(v) => set({ lightSetup: v })}
        />
        <Autocomplete
          label="Схема камеры"
          placeholder="например: общий, крупный"
          data={store.setupOptions}
          value={form.cameraSetup}
          onChange={(v) => set({ cameraSetup: v })}
        />
        <Autocomplete
          label="Схема художки"
          placeholder="например: накрытый стол"
          data={store.setupOptions}
          value={form.artSetup}
          onChange={(v) => set({ artSetup: v })}
        />
        <div className={s.hint}>
          Что менять при перестановке (свет/камера/художка) и сколько на неё
          времени — задаётся на плашке перестановки между кадрами.
        </div>

        <Textarea
          label="Дополнительные примечания"
          autosize
          minRows={1}
          value={form.notes}
          onChange={(e) => set({ notes: e.currentTarget.value })}
        />

        <Switch
          label="Закрепить кадр (не двигать при авто-порядке)"
          checked={form.isPinned}
          onChange={(e) => set({ isPinned: e.currentTarget.checked })}
        />
        <TextInput
          label="Фикс. время начала (ЧЧ:ММ)"
          placeholder="08:30"
          value={form.fixedStart}
          onChange={(e) => set({ fixedStart: e.currentTarget.value })}
        />

        {shot && (
          <div>
            <div className={s.deptTitle}>Раскадровка</div>
            <div className={s.uploaderRow}>
              {shot.storyboardUrl ? (
                <AppImage
                  src={shot.storyboardUrl}
                  className={s.uploaderPreview}
                />
              ) : (
                <div className={s.uploaderEmpty} />
              )}
              <FileButton
                accept="image/png,image/jpeg,image/webp"
                onChange={(file) => {
                  if (file) store.uploadStoryboard(shot.id, file);
                }}
              >
                {(btnProps) => (
                  <Button variant="light" {...btnProps}>
                    {shot.storyboardUrl ? 'Заменить фото' : 'Загрузить фото'}
                  </Button>
                )}
              </FileButton>
            </div>
            {store.storageDisabled && (
              <div className={s.warn}>
                Загрузка фото недоступна: хранилище не настроено. Превью
                сохранится только на время сессии.
              </div>
            )}
          </div>
        )}

        <div className={s.sheetActions}>
          <Button fullWidth onClick={onSave}>
            Сохранить
          </Button>
          {shot && (
            <Button color="red" variant="light" onClick={onDelete}>
              Удалить
            </Button>
          )}
        </div>
      </Stack>
    </Drawer>
  );
});
