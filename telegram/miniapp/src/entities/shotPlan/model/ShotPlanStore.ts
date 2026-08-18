import { AxiosError } from 'axios';
import { makeAutoObservable, runInAction } from 'mobx';
import { fromPromise, IPromiseBasedObservable } from 'mobx-utils';
import { shotPlanApi } from '../api/shotPlanApi';
import { computeSchedule, optimizeSequence } from '../lib/optimizeSequence';
import {
  Constraint,
  OptimizeResult,
  ScheduleConflict,
  ScheduledShot,
  Shot,
  ShotInput,
  ShotPlan,
  ShotPlanInput,
  TimingConfig,
} from './types';

const DEFAULT_DAY_START_MIN = 8 * 60;

function isStorageNotConfigured(e: unknown): boolean {
  const err = e as AxiosError<{ error?: string }>;
  return err?.response?.data?.error === 'storage_not_configured';
}

function normalizePlan(p: ShotPlan): ShotPlan {
  return {
    ...p,
    shots: (p.shots ?? []).map((s) => ({ ...s, actors: s.actors ?? [] })),
  };
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  (Object.keys(obj) as (keyof T)[]).forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

export class ShotPlanStore {
  plansReq: IPromiseBasedObservable<ShotPlan[]> | null = null;
  planReq: IPromiseBasedObservable<ShotPlan> | null = null;
  plan: ShotPlan | null = null;

  optimizePreview: OptimizeResult | null = null;
  previewOrder: number[] | null = null;

  uploadingShotId: number | null = null;
  storageDisabled = false;

  constructor() {
    makeAutoObservable(this);
  }

  // ─── Загрузка ──────────────────────────────────────────────────────────

  loadPlans() {
    this.plansReq = fromPromise(shotPlanApi.listPlans());
  }

  loadPlan(id: number) {
    this.plan = null;
    this.optimizePreview = null;
    this.previewOrder = null;
    const promise = shotPlanApi.getPlan(id);
    this.planReq = fromPromise(promise);
    promise
      .then((p) => runInAction(() => (this.plan = normalizePlan(p))))
      .catch(() => {});
  }

  // ─── План ──────────────────────────────────────────────────────────────

  async createPlan(input: ShotPlanInput): Promise<number> {
    const id = await shotPlanApi.createPlan(input);
    this.loadPlans();
    return id;
  }

  async deletePlan(id: number): Promise<void> {
    await shotPlanApi.deletePlan(id);
    this.loadPlans();
  }

  // ─── Кадры ───────────────────────────────────────────────────────────────

  private findShot(shotId: number): Shot | undefined {
    return this.plan?.shots?.find((s) => s.id === shotId);
  }

  async addShot(input: ShotInput): Promise<number | undefined> {
    if (!this.plan) return undefined;
    const planId = this.plan.id;
    const id = await shotPlanApi.createShot(planId, input);
    runInAction(() => {
      if (!this.plan) return;
      const shots = this.plan.shots ?? [];
      const newShot: Shot = {
        id,
        shotPlanId: planId,
        position: shots.length,
        sceneNo: input.sceneNo ?? null,
        actors: input.actors ?? [],
        scriptText: input.scriptText ?? null,
        description: input.description ?? null,
        storyboardUrl: null,
        lightNote: input.lightNote ?? null,
        cameraNote: input.cameraNote ?? null,
        artNote: input.artNote ?? null,
        notes: input.notes ?? null,
        location: input.location ?? null,
        intExt: input.intExt ?? null,
        dayNight: input.dayNight ?? null,
        estimatedDurationMin: input.estimatedDurationMin ?? 30,
        lightSetup: input.lightSetup ?? null,
        cameraSetup: input.cameraSetup ?? null,
        artSetup: input.artSetup ?? null,
        isPinned: input.isPinned ?? false,
        fixedStartMin: input.fixedStartMin ?? null,
      };
      this.plan.shots = [...shots, newShot];
    });
    return id;
  }

  async patchShot(shotId: number, input: ShotInput): Promise<void> {
    if (!this.plan) return;
    const planId = this.plan.id;
    const shot = this.findShot(shotId);
    if (shot) Object.assign(shot, stripUndefined(input));
    try {
      await shotPlanApi.updateShot(planId, shotId, input);
    } catch {
      this.loadPlan(planId);
    }
  }

  async deleteShotById(shotId: number): Promise<void> {
    if (!this.plan) return;
    const planId = this.plan.id;
    this.plan.shots = (this.plan.shots ?? []).filter((s) => s.id !== shotId);
    try {
      await shotPlanApi.deleteShot(planId, shotId);
    } catch {
      this.loadPlan(planId);
    }
  }

  /** Локальная перестановка без запроса (для плавного drag; persist — отдельно). */
  setShotOrderLocal(orderIds: number[]): void {
    if (!this.plan) return;
    const byId = new Map(
      (this.plan.shots ?? []).map((s): [number, Shot] => [s.id, s]),
    );
    const next = orderIds
      .map((id) => byId.get(id))
      .filter((s): s is Shot => Boolean(s));
    next.forEach((s, i) => (s.position = i));
    this.plan.shots = next;
  }

  /** Сохранить текущий порядок кадров на сервере. */
  async persistOrder(): Promise<void> {
    if (!this.plan) return;
    const planId = this.plan.id;
    const ids = (this.plan.shots ?? []).map((s) => s.id);
    try {
      await shotPlanApi.reorderShots(planId, ids);
    } catch {
      this.loadPlan(planId);
    }
  }

  async reorder(orderIds: number[]): Promise<void> {
    this.setShotOrderLocal(orderIds);
    await this.persistOrder();
  }

  // ─── Раскадровка (фото) ───────────────────────────────────────────────────

  async uploadStoryboard(shotId: number, file: File): Promise<void> {
    if (!this.plan) return;
    const planId = this.plan.id;
    const objectUrl = URL.createObjectURL(file);
    const shot = this.findShot(shotId);
    if (shot) shot.storyboardUrl = objectUrl;
    this.uploadingShotId = shotId;
    try {
      const url = await shotPlanApi.uploadStoryboardFile(planId, shotId, file);
      runInAction(() => {
        const target = this.findShot(shotId);
        if (target) target.storyboardUrl = url;
        this.uploadingShotId = null;
      });
      URL.revokeObjectURL(objectUrl);
    } catch (e) {
      runInAction(() => {
        this.uploadingShotId = null;
        if (isStorageNotConfigured(e)) this.storageDisabled = true;
      });
      // Локальное превью (objectUrl) остаётся до конца сессии.
    }
  }

  // ─── Оптимизатор ───────────────────────────────────────────────────────────

  previewOptimize(constraints: Constraint[] = []): void {
    if (!this.plan?.shots?.length) return;
    const result = optimizeSequence(
      this.plan.shots,
      this.timingConfig,
      constraints,
    );
    this.optimizePreview = result;
    this.previewOrder = result.order;
  }

  async applyOptimize(): Promise<void> {
    if (!this.previewOrder) return;
    const order = this.previewOrder;
    this.optimizePreview = null;
    this.previewOrder = null;
    await this.reorder(order);
  }

  cancelOptimize(): void {
    this.optimizePreview = null;
    this.previewOrder = null;
  }

  // ─── Производные ────────────────────────────────────────────────────────────

  get timingConfig(): TimingConfig {
    const p = this.plan;
    return {
      dayStartMin: p?.dayStartMin ?? DEFAULT_DAY_START_MIN,
      moveLocationMin: p?.moveLocationMin ?? 30,
      relightMin: p?.relightMin ?? 20,
      recameraMin: p?.recameraMin ?? 10,
      reartMin: p?.reartMin ?? 10,
    };
  }

  get orderedShots(): Shot[] {
    const shots = this.plan?.shots ?? [];
    if (this.previewOrder) {
      const byId = new Map(shots.map((s): [number, Shot] => [s.id, s]));
      return this.previewOrder
        .map((id) => byId.get(id))
        .filter((s): s is Shot => Boolean(s));
    }
    return shots;
  }

  get schedule(): Map<number, ScheduledShot> {
    const { scheduled } = computeSchedule(this.orderedShots, this.timingConfig);
    return new Map(scheduled.map((s): [number, ScheduledShot] => [s.id, s]));
  }

  get conflicts(): ScheduleConflict[] {
    return computeSchedule(this.orderedShots, this.timingConfig).conflicts;
  }

  get locationOptions(): string[] {
    const set = new Set<string>();
    for (const s of this.plan?.shots ?? []) if (s.location) set.add(s.location);
    return [...set];
  }

  get actorOptions(): string[] {
    const set = new Set<string>();
    for (const s of this.plan?.shots ?? [])
      for (const a of s.actors ?? []) if (a) set.add(a);
    return [...set];
  }

  get setupOptions(): string[] {
    const set = new Set<string>();
    for (const s of this.plan?.shots ?? []) {
      if (s.lightSetup) set.add(s.lightSetup);
      if (s.cameraSetup) set.add(s.cameraSetup);
      if (s.artSetup) set.add(s.artSetup);
    }
    return [...set];
  }
}
