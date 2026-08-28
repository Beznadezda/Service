// Доменные типы ШП (шот-план съёмочного дня). camelCase — как отдаёт Go API.

export const INT_EXT_VALUES = ['ИНТ', 'НАТ'] as const;
export const DAY_NIGHT_VALUES = ['ДЕНЬ', 'НОЧЬ'] as const;

/** Кадр (строка ШП). */
export interface Shot {
  id: number;
  shotPlanId: number;
  position: number;
  // 10 обязательных полей ШП
  sceneNo?: string | null;
  actors: string[];
  scriptText?: string | null;
  description?: string | null;
  storyboardUrl?: string | null;
  lightNote?: string | null;
  cameraNote?: string | null;
  artNote?: string | null;
  notes?: string | null;
  // Атрибуты оптимизатора
  location?: string | null;
  intExt?: string | null;
  dayNight?: string | null;
  estimatedDurationMin: number;
  // Время на перестановку ПЕРЕД этим кадром (мин). null = считать автоматически.
  setupDurationMin?: number | null;
  lightSetup?: string | null;
  cameraSetup?: string | null;
  artSetup?: string | null;
  // Якоря
  isPinned: boolean;
  fixedStartMin?: number | null;
}

/** Шот-план (заголовок дня). */
export interface ShotPlan {
  id: number;
  authorId: number;
  title: string;
  shootDate?: string | null;
  dayStartMin?: number | null;
  moveLocationMin: number;
  relightMin: number;
  recameraMin: number;
  reartMin: number;
  createdAt: string;
  shots?: Shot[];
}

/** Данные для создания/обновления заголовка плана. */
export interface ShotPlanInput {
  title: string;
  shootDate?: string | null;
  dayStartMin?: number | null;
  moveLocationMin?: number;
  relightMin?: number;
  recameraMin?: number;
  reartMin?: number;
}

/** Данные для создания/обновления кадра (без storyboardUrl). */
export interface ShotInput {
  sceneNo?: string | null;
  actors?: string[];
  scriptText?: string | null;
  description?: string | null;
  lightNote?: string | null;
  cameraNote?: string | null;
  artNote?: string | null;
  notes?: string | null;
  location?: string | null;
  intExt?: string | null;
  dayNight?: string | null;
  estimatedDurationMin?: number;
  setupDurationMin?: number | null;
  lightSetup?: string | null;
  cameraSetup?: string | null;
  artSetup?: string | null;
  isPinned?: boolean;
  fixedStartMin?: number | null;
}

// ─── Оптимизатор ────────────────────────────────────────────────────────────

/** Минимальный набор полей кадра, нужный оптимизатору (Shot структурно подходит). */
export interface OptimizerShot {
  id: number;
  position: number;
  actors: string[];
  location?: string | null;
  dayNight?: string | null;
  estimatedDurationMin: number;
  setupDurationMin?: number | null;
  lightSetup?: string | null;
  cameraSetup?: string | null;
  artSetup?: string | null;
  // Описания перестановки (для плашки) — опциональны для оптимизатора.
  lightNote?: string | null;
  cameraNote?: string | null;
  artNote?: string | null;
  isPinned: boolean;
  fixedStartMin?: number | null;
}

/** Константы длительностей (минуты) — задают и расписание, и веса оптимизатора. */
export interface TimingConfig {
  dayStartMin: number;
  moveLocationMin: number;
  relightMin: number;
  recameraMin: number;
  reartMin: number;
}

export type ConstraintType =
  | 'pinFirst'
  | 'pinLast'
  | 'adjacent'
  | 'actorAvailableUntil'
  | 'actorAvailableFrom';

/**
 * Ограничение из «изменений после встречи». Ограничения, меняющие поля кадра
 * (фикс. время, длительность), применяются как правки кадров ДО оптимизатора;
 * здесь — только подсказки по порядку.
 */
export interface Constraint {
  type: ConstraintType;
  shotId?: number;
  shotIdB?: number; // для adjacent
  actor?: string; // для availability
  minute?: number; // граница окна (минуты от полуночи)
}

/** Итоговое расписание одного кадра. */
export interface ScheduledShot {
  id: number;
  startMin: number;
  endMin: number;
}

/** Счётчики перестановок/простоя для сравнения «до/после». */
export interface SequenceMetrics {
  locationMoves: number;
  relights: number;
  cameraMoves: number;
  artMoves: number;
  modeFlips: number;
  actorIdleMinutes: number;
  wrapMinutes: number;
}

/** Конфликт расписания (например, зафиксированное время раньше текущего часа). */
export interface ScheduleConflict {
  shotId: number;
  reason: string;
}

/** Детали перестановки между двумя соседними кадрами (для плашки в интерфейсе). */
export interface TransitionDetail {
  minutes: number;
  manual: boolean; // время задано вручную (иначе — авто)
  move: boolean; // переезд (сменилась локация)
  light: boolean; // перестановка по свету
  camera: boolean; // перестановка по камере
  art: boolean; // перестановка по художке
  lightNote?: string | null; // что меняем по свету
  cameraNote?: string | null; // что меняем по камере
  artNote?: string | null; // что меняем по художке
}

/** Результат работы оптимизатора. */
export interface OptimizeResult {
  order: number[]; // id кадров в новом порядке
  scheduled: ScheduledShot[];
  costBefore: number;
  costAfter: number;
  before: SequenceMetrics;
  after: SequenceMetrics;
  savings: SequenceMetrics; // before - after (положительное = выигрыш)
  conflicts: ScheduleConflict[];
}
