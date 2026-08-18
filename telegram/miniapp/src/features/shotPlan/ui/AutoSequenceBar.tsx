import { Button } from '@mantine/core';
import { formatMinutes, ShotPlanStore } from 'entities/shotPlan';
import { observer } from 'mobx-react-lite';
import s from './shotPlan.module.scss';

interface AutoSequenceBarProps {
  store: ShotPlanStore;
}

export const AutoSequenceBar = observer((props: AutoSequenceBarProps) => {
  const { store } = props;
  const preview = store.optimizePreview;
  if (!preview) return null;

  const sv = preview.savings;
  const parts: string[] = [];
  if (sv.locationMoves > 0) parts.push(`−${sv.locationMoves} переезд.`);
  if (sv.relights > 0) parts.push(`−${sv.relights} света`);
  if (sv.cameraMoves > 0) parts.push(`−${sv.cameraMoves} камеры`);
  if (sv.artMoves > 0) parts.push(`−${sv.artMoves} художки`);
  if (sv.actorIdleMinutes > 0)
    parts.push(`−${sv.actorIdleMinutes} мин простоя`);

  const dayStart = store.timingConfig.dayStartMin;
  const before = formatMinutes(dayStart + preview.before.wrapMinutes);
  const after = formatMinutes(dayStart + preview.after.wrapMinutes);

  return (
    <div className={s.bar}>
      <div className={s.barTitle}>Предложенный порядок</div>
      <div className={s.barSavings}>
        {parts.length > 0 ? (
          parts.map((p) => <span key={p}>{p}</span>)
        ) : (
          <span>Порядок уже близок к оптимальному</span>
        )}
        <span>
          смена {before} → {after}
        </span>
      </div>
      <div className={s.barActions}>
        <Button
          style={{ background: 'var(--green)', color: '#010101' }}
          onClick={() => store.applyOptimize()}
        >
          Применить
        </Button>
        <Button variant="default" onClick={() => store.cancelOptimize()}>
          Отменить
        </Button>
      </div>
    </div>
  );
});
