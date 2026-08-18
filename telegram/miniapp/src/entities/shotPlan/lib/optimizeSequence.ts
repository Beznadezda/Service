import {
  Constraint,
  OptimizeResult,
  OptimizerShot,
  ScheduleConflict,
  ScheduledShot,
  SequenceMetrics,
  TimingConfig,
  TransitionDetail,
} from '../model/types';
import { formatMinutes } from './time';

// Явные веса «слипания» одинаковых позиций (в дополнение к реальному времени в
// расписании). Локация — самый тяжёлый разрыв, затем свет, затем камера, затем
// художка. Заставляют оптимизатор ставить идентичные по свету/камере кадры подряд.
const W_MOVE = 30;
const W_LIGHT = 20;
const W_CAMERA = 12;
const W_ART = 6;
// Вес смены режима день/ночь — низший приоритет, только для тай-брейка.
const LAMBDA_MODE = 5;
// Штраф за нарушение окна доступности актёра (жёсткое ограничение из встречи).
const CONSTRAINT_PENALTY = 100000;

function norm(s?: string | null): string {
  return (s ?? '').trim().toLowerCase();
}

/** Ключ изменился, только если он задан с обеих сторон и различается. */
function keyChanged(a?: string | null, b?: string | null): boolean {
  const na = norm(a);
  const nb = norm(b);
  return na !== '' && nb !== '' && na !== nb;
}

/** Минуты перестановки при переходе a -> b (переезд поглощает пере-настройку цехов). */
function transitionMin(
  a: OptimizerShot,
  b: OptimizerShot,
  cfg: TimingConfig,
): number {
  // Ручное время перестановки (перед кадром b) имеет приоритет над авто-расчётом.
  if (b.setupDurationMin !== null && b.setupDurationMin !== undefined) {
    return Math.max(0, b.setupDurationMin);
  }
  if (keyChanged(a.location, b.location)) return cfg.moveLocationMin;
  let m = 0;
  if (keyChanged(a.lightSetup, b.lightSetup)) m = Math.max(m, cfg.relightMin);
  if (keyChanged(a.cameraSetup, b.cameraSetup))
    m = Math.max(m, cfg.recameraMin);
  if (keyChanged(a.artSetup, b.artSetup)) m = Math.max(m, cfg.reartMin);
  return m;
}

/**
 * Детали перестановки a -> b: сколько минут и какие цеха задействованы.
 * Используется для плашки перестановки в интерфейсе.
 */
export function transitionDetail(
  a: OptimizerShot,
  b: OptimizerShot,
  cfg: TimingConfig,
): TransitionDetail {
  return {
    minutes: transitionMin(a, b, cfg),
    manual: b.setupDurationMin !== null && b.setupDurationMin !== undefined,
    move: keyChanged(a.location, b.location),
    light: keyChanged(a.lightSetup, b.lightSetup) || Boolean(b.lightNote),
    camera: keyChanged(a.cameraSetup, b.cameraSetup) || Boolean(b.cameraNote),
    art: keyChanged(a.artSetup, b.artSetup) || Boolean(b.artNote),
    lightNote: b.lightNote,
    cameraNote: b.cameraNote,
    artNote: b.artNote,
  };
}

/**
 * Строит расписание кадров для заданного порядка: старт/конец каждого кадра
 * из day_start + длительности + минуты перестановок. Зафиксированное время —
 * жёсткий якорь; если оно раньше текущего часа смены — конфликт (без throw).
 */
export function computeSchedule(
  order: OptimizerShot[],
  cfg: TimingConfig,
): {
  scheduled: ScheduledShot[];
  conflicts: ScheduleConflict[];
  endClock: number;
} {
  const scheduled: ScheduledShot[] = [];
  const conflicts: ScheduleConflict[] = [];
  let clock = cfg.dayStartMin;
  for (let i = 0; i < order.length; i++) {
    const shot = order[i];
    let start = clock;
    // Фикс. время учитывается только у закреплённого кадра (снятие пина = сброс).
    const fixed =
      shot.isPinned && shot.fixedStartMin !== null ? shot.fixedStartMin : null;
    if (fixed !== null && fixed !== undefined) {
      if (fixed < clock) {
        conflicts.push({
          shotId: shot.id,
          reason: `Фикс. время ${formatMinutes(fixed)} раньше, чем освобождается смена (${formatMinutes(clock)})`,
        });
      } else {
        start = fixed;
      }
    }
    const end = start + Math.max(0, shot.estimatedDurationMin);
    scheduled.push({ id: shot.id, startMin: start, endMin: end });
    clock =
      i < order.length - 1 ? end + transitionMin(shot, order[i + 1], cfg) : end;
  }
  return { scheduled, conflicts, endClock: clock };
}

interface Evaluation {
  scheduled: ScheduledShot[];
  conflicts: ScheduleConflict[];
  metrics: SequenceMetrics;
  cost: number;
}

/** Строит расписание, считает метрики и итоговую стоимость порядка (в минутах). */
function evaluate(
  order: OptimizerShot[],
  cfg: TimingConfig,
  constraints: Constraint[],
): Evaluation {
  const { scheduled, conflicts, endClock } = computeSchedule(order, cfg);
  const wrapMinutes = order.length ? endClock - cfg.dayStartMin : 0;

  // Диапазоны присутствия актёров на площадке.
  const spans = new Map<string, { min: number; max: number; dur: number }>();
  for (let i = 0; i < order.length; i++) {
    const sc = scheduled[i];
    for (const raw of order[i].actors ?? []) {
      const actor = raw.trim();
      if (!actor) continue;
      const cur = spans.get(actor);
      if (!cur) {
        spans.set(actor, {
          min: sc.startMin,
          max: sc.endMin,
          dur: order[i].estimatedDurationMin,
        });
      } else {
        cur.min = Math.min(cur.min, sc.startMin);
        cur.max = Math.max(cur.max, sc.endMin);
        cur.dur += order[i].estimatedDurationMin;
      }
    }
  }
  let actorIdleMinutes = 0;
  for (const s of spans.values()) {
    actorIdleMinutes += Math.max(0, s.max - s.min - s.dur);
  }

  // Счётчики перестановок между соседними кадрами.
  let locationMoves = 0;
  let relights = 0;
  let cameraMoves = 0;
  let artMoves = 0;
  let modeFlips = 0;
  for (let i = 0; i < order.length - 1; i++) {
    const a = order[i];
    const b = order[i + 1];
    if (keyChanged(a.location, b.location)) {
      locationMoves++;
    } else {
      if (keyChanged(a.lightSetup, b.lightSetup)) relights++;
      if (keyChanged(a.cameraSetup, b.cameraSetup)) cameraMoves++;
      if (keyChanged(a.artSetup, b.artSetup)) artMoves++;
    }
    if (keyChanged(a.dayNight, b.dayNight)) modeFlips++;
  }

  const metrics: SequenceMetrics = {
    locationMoves,
    relights,
    cameraMoves,
    artMoves,
    modeFlips,
    actorIdleMinutes,
    wrapMinutes,
  };

  // Штраф за нарушение окон доступности актёров.
  let penalty = 0;
  for (const c of constraints) {
    if (c.minute === undefined || !c.actor) continue;
    const s = spans.get(c.actor.trim());
    if (!s) continue;
    if (c.type === 'actorAvailableUntil' && s.max > c.minute) {
      penalty += CONSTRAINT_PENALTY + (s.max - c.minute);
    } else if (c.type === 'actorAvailableFrom' && s.min < c.minute) {
      penalty += CONSTRAINT_PENALTY + (c.minute - s.min);
    }
  }

  // Реальное время (wrap) + простой актёров + явные веса за разрывы одинаковых
  // позиций (свет/камера/художка/локация) — чтобы идентичные по свету и камере
  // кадры вставали подряд, а актёры меньше простаивали.
  const cost =
    wrapMinutes +
    actorIdleMinutes +
    W_MOVE * locationMoves +
    W_LIGHT * relights +
    W_CAMERA * cameraMoves +
    W_ART * artMoves +
    LAMBDA_MODE * modeFlips +
    penalty;
  return { scheduled, conflicts, metrics, cost };
}

function dayNightRank(s?: string | null): number {
  const n = norm(s);
  if (n === norm('ДЕНЬ')) return 0;
  if (n === '') return 1;
  return 2; // ночь и прочее — позже
}

/** Стартовый (детерминированный) порядок: кластеризует по режиму/локации/сетапам. */
function compareSeed(a: OptimizerShot, b: OptimizerShot): number {
  return (
    dayNightRank(a.dayNight) - dayNightRank(b.dayNight) ||
    norm(a.location).localeCompare(norm(b.location)) ||
    norm(a.lightSetup).localeCompare(norm(b.lightSetup)) ||
    norm(a.cameraSetup).localeCompare(norm(b.cameraSetup)) ||
    norm(a.artSetup).localeCompare(norm(b.artSetup)) ||
    a.position - b.position ||
    a.id - b.id
  );
}

type Assemble = (movable: OptimizerShot[]) => OptimizerShot[];

/** Детерминированный 2-opt по подвижным кадрам. */
function twoOpt(
  start: OptimizerShot[],
  assemble: Assemble,
  cfg: TimingConfig,
  constraints: Constraint[],
): { movable: OptimizerShot[]; cost: number } {
  let best = start;
  let bestCost = evaluate(assemble(best), cfg, constraints).cost;
  let improved = true;
  let guard = 0;
  const maxGuard = start.length * start.length + 10;

  while (improved && guard < maxGuard) {
    improved = false;
    guard++;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = best
          .slice(0, i)
          .concat(best.slice(i, j + 1).reverse(), best.slice(j + 1));
        const cost = evaluate(assemble(candidate), cfg, constraints).cost;
        if (cost < bestCost - 1e-9) {
          best = candidate;
          bestCost = cost;
          improved = true;
        }
      }
    }
  }
  return { movable: best, cost: bestCost };
}

/** Жёсткие подсказки порядка из встречи (применяются после 2-opt). */
function applyOrderingConstraints(
  movable: OptimizerShot[],
  constraints: Constraint[],
): OptimizerShot[] {
  const arr = [...movable];
  const indexOf = (id: number) => arr.findIndex((s) => s.id === id);

  for (const c of constraints) {
    if (c.type === 'pinFirst' && c.shotId !== undefined) {
      const i = indexOf(c.shotId);
      if (i > 0) {
        const [s] = arr.splice(i, 1);
        arr.unshift(s);
      }
    } else if (c.type === 'pinLast' && c.shotId !== undefined) {
      const i = indexOf(c.shotId);
      if (i >= 0 && i < arr.length - 1) {
        const [s] = arr.splice(i, 1);
        arr.push(s);
      }
    } else if (
      c.type === 'adjacent' &&
      c.shotId !== undefined &&
      c.shotIdB !== undefined
    ) {
      const ib = indexOf(c.shotIdB);
      if (ib >= 0 && indexOf(c.shotId) >= 0 && ib !== indexOf(c.shotId) + 1) {
        const [sb] = arr.splice(ib, 1);
        const ia = indexOf(c.shotId);
        arr.splice(ia + 1, 0, sb);
      }
    }
  }
  return arr;
}

function diffMetrics(
  before: SequenceMetrics,
  after: SequenceMetrics,
): SequenceMetrics {
  return {
    locationMoves: before.locationMoves - after.locationMoves,
    relights: before.relights - after.relights,
    cameraMoves: before.cameraMoves - after.cameraMoves,
    artMoves: before.artMoves - after.artMoves,
    modeFlips: before.modeFlips - after.modeFlips,
    actorIdleMinutes: before.actorIdleMinutes - after.actorIdleMinutes,
    wrapMinutes: before.wrapMinutes - after.wrapMinutes,
  };
}

/**
 * Детерминированный эвристический оптимизатор порядка кадров.
 * Минимизирует суммарное время перестановок + простоя актёров, уважая
 * закреплённые (pinned) кадры как якоря и окна доступности из ограничений.
 */
export function optimizeSequence(
  shots: OptimizerShot[],
  cfg: TimingConfig,
  constraints: Constraint[] = [],
): OptimizeResult {
  const original = [...shots].sort(
    (a, b) => a.position - b.position || a.id - b.id,
  );
  const n = original.length;
  const before = evaluate(original, cfg, constraints);

  if (n <= 1) {
    return {
      order: original.map((s) => s.id),
      scheduled: before.scheduled,
      costBefore: before.cost,
      costAfter: before.cost,
      before: before.metrics,
      after: before.metrics,
      savings: diffMetrics(before.metrics, before.metrics),
      conflicts: before.conflicts,
    };
  }

  // Закреплённые кадры остаются на своих абсолютных позициях, подвижные — заполняют пробелы.
  const pinnedByIndex = new Map<number, OptimizerShot>();
  const movable: OptimizerShot[] = [];
  original.forEach((s, i) => {
    if (s.isPinned) pinnedByIndex.set(i, s);
    else movable.push(s);
  });

  const assemble: Assemble = (mv) => {
    const out: OptimizerShot[] = new Array(n);
    let mi = 0;
    for (let i = 0; i < n; i++) {
      const pinned = pinnedByIndex.get(i);
      out[i] = pinned ?? mv[mi++];
    }
    return out;
  };

  // 2-opt из seed-порядка и из исходного — берём лучший (гарантирует отсутствие регресса).
  const fromSeed = twoOpt(
    [...movable].sort(compareSeed),
    assemble,
    cfg,
    constraints,
  );
  const fromOriginal = twoOpt(movable, assemble, cfg, constraints);
  let bestMovable =
    fromSeed.cost <= fromOriginal.cost
      ? fromSeed.movable
      : fromOriginal.movable;

  bestMovable = applyOrderingConstraints(bestMovable, constraints);

  const finalOrder = assemble(bestMovable);
  const after = evaluate(finalOrder, cfg, constraints);

  return {
    order: finalOrder.map((s) => s.id),
    scheduled: after.scheduled,
    costBefore: before.cost,
    costAfter: after.cost,
    before: before.metrics,
    after: after.metrics,
    savings: diffMetrics(before.metrics, after.metrics),
    conflicts: after.conflicts,
  };
}
