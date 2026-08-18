import { Button } from '@mantine/core';
import { useStore } from 'app/StoreProvider';
import { formatMinutes, Shot, transitionDetail } from 'entities/shotPlan';
import {
  AutoSequenceBar,
  MeetingChangesSheet,
  ShotCard,
  ShotEditSheet,
  TransitionEditSheet,
} from 'features/shotPlan';
import { observer } from 'mobx-react-lite';
import { Reorder } from 'motion/react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useBackButton } from 'shared/hooks/useBackButton';
import { DataErrorDisplay } from 'shared/ui/DataErrorDisplay';
import { LoaderPage } from 'widgets/LoaderPage';
import { Page } from 'widgets/Page/ui/Page';
import { useDebouncedCallback } from 'use-debounce';
import s from './ShotPlanPage.module.scss';

export const ShotPlanPage = observer(() => {
  const { id } = useParams();
  const planId = Number(id);
  const { shotPlanStore: store } = useStore();
  useBackButton('/shot-plans');

  const [editingShot, setEditingShot] = useState<Shot | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [transitionEdit, setTransitionEdit] = useState<{
    shot: Shot;
    auto: number;
  } | null>(null);

  useEffect(() => {
    if (!Number.isNaN(planId)) store.loadPlan(planId);
  }, [planId, store]);

  const persist = useDebouncedCallback(() => store.persistOrder(), 600);

  const openEdit = (shot: Shot | null) => {
    setEditingShot(shot);
    setEditOpen(true);
  };

  const req = store.planReq;
  const plan = store.plan;

  const renderEditor = () => {
    if (!plan) return <LoaderPage />;

    const previewing = Boolean(store.optimizePreview);
    const shots = store.orderedShots;
    const schedule = store.schedule;
    const conflicts = store.conflicts;
    const conflictIds = new Set(conflicts.map((c) => c.shotId));
    const count = plan.shots?.length ?? 0;

    const openTransition = (shot: Shot) => {
      const idx = shots.findIndex((x) => x.id === shot.id);
      const prev = idx > 0 ? shots[idx - 1] : undefined;
      const auto = prev
        ? transitionDetail(
            prev,
            { ...shot, setupDurationMin: null },
            store.timingConfig,
          ).minutes
        : 0;
      setTransitionEdit({ shot, auto });
    };

    const card = (shot: Shot, i: number) => {
      const prev = i > 0 ? shots[i - 1] : undefined;
      return (
        <ShotCard
          key={shot.id}
          shot={shot}
          prevShot={prev}
          transition={
            prev ? transitionDetail(prev, shot, store.timingConfig) : undefined
          }
          scheduled={schedule.get(shot.id)}
          conflict={conflictIds.has(shot.id)}
          draggable={!previewing}
          uploading={store.uploadingShotId === shot.id}
          onEdit={openEdit}
          onEditTransition={openTransition}
          onPickPhoto={(sh, file) => store.uploadStoryboard(sh.id, file)}
        />
      );
    };

    return (
      <>
        <div className={s.header}>
          <div className={s.title}>{plan.title}</div>
          <div className={s.meta}>
            {plan.shootDate ? `${plan.shootDate} · ` : ''}
            начало {formatMinutes(store.timingConfig.dayStartMin)} · кадров:{' '}
            {count}
          </div>
        </div>

        <div className={s.toolbar}>
          <Button
            style={{ background: 'var(--accent-color)', color: '#010101' }}
            disabled={previewing || count < 2}
            onClick={() => store.previewOptimize()}
          >
            Авто-последовательность
          </Button>
          <Button variant="default" onClick={() => setMeetingOpen(true)}>
            Изменения после встречи
          </Button>
        </div>

        {conflicts.length > 0 && (
          <div className={s.conflictBanner}>
            ⚠ Конфликты расписания: {conflicts.length}. Проверьте фикс. время
            закреплённых кадров.
          </div>
        )}

        {count === 0 && (
          <div className={s.empty}>
            Пока нет кадров. Добавьте первый кадр съёмочного дня.
          </div>
        )}

        {previewing ? (
          <ul className={s.listReset}>{shots.map(card)}</ul>
        ) : (
          <Reorder.Group
            axis="y"
            values={shots}
            onReorder={(vals: Shot[]) => {
              store.setShotOrderLocal(vals.map((sh) => sh.id));
              persist();
            }}
            className={s.listReset}
          >
            {shots.map(card)}
          </Reorder.Group>
        )}

        {!previewing && (
          <Button
            className={s.addBtn}
            variant="light"
            onClick={() => openEdit(null)}
          >
            + Добавить кадр
          </Button>
        )}

        <AutoSequenceBar store={store} />
        <ShotEditSheet
          store={store}
          shot={editingShot}
          open={editOpen}
          onClose={() => setEditOpen(false)}
        />
        <MeetingChangesSheet
          store={store}
          open={meetingOpen}
          onClose={() => setMeetingOpen(false)}
        />
        <TransitionEditSheet
          store={store}
          shot={transitionEdit?.shot ?? null}
          autoMinutes={transitionEdit?.auto ?? 0}
          open={Boolean(transitionEdit)}
          onClose={() => setTransitionEdit(null)}
        />
      </>
    );
  };

  return (
    <Page>
      {req && req.state === 'rejected' ? (
        <DataErrorDisplay
          error={req.value as unknown as Error}
          onRetry={() => store.loadPlan(planId)}
        />
      ) : !req || req.state === 'pending' || !plan ? (
        <LoaderPage />
      ) : (
        renderEditor()
      )}
    </Page>
  );
});

export default ShotPlanPage;
