/**
 * Тесты эвристического оптимизатора порядка кадров.
 *
 * Файл лежит ВНЕ src, поэтому не попадает в `tsc -b` (include: ["src"]) и не
 * влияет на сборку. Чтобы запустить:
 *   npm i -D vitest@^3.2
 *   npm test
 * (vitest подхватывает алиасы из vite.config.ts автоматически.)
 */
import { describe, expect, it } from 'vitest';
// Импортируем из leaf-модуля напрямую (не через barrel), чтобы не тянуть store и
// @twa-dev/sdk, которому нужен window. Оптимизатор чист: зависит только от types+time.
import { optimizeSequence } from 'entities/shotPlan/lib/optimizeSequence';
import type {
  OptimizerShot,
  TimingConfig,
} from 'entities/shotPlan/model/types';

const cfg: TimingConfig = {
  dayStartMin: 8 * 60,
  moveLocationMin: 30,
  relightMin: 20,
  recameraMin: 10,
  reartMin: 10,
};

function shot(id: number, over: Partial<OptimizerShot> = {}): OptimizerShot {
  return {
    id,
    position: id,
    actors: [],
    estimatedDurationMin: 30,
    isPinned: false,
    ...over,
  };
}

describe('optimizeSequence', () => {
  it('детерминирован: один вход -> один выход', () => {
    const shots = [
      shot(1, { location: 'Кухня', lightSetup: 'A' }),
      shot(2, { location: 'Двор', lightSetup: 'B' }),
      shot(3, { location: 'Кухня', lightSetup: 'A' }),
      shot(4, { location: 'Двор', lightSetup: 'B' }),
    ];
    const a = optimizeSequence(shots, cfg);
    const b = optimizeSequence(shots, cfg);
    expect(a.order).toEqual(b.order);
  });

  it('группирует по локации: меньше переездов, чем в исходном порядке', () => {
    const shots = [
      shot(1, { location: 'Кухня' }),
      shot(2, { location: 'Двор' }),
      shot(3, { location: 'Кухня' }),
      shot(4, { location: 'Двор' }),
      shot(5, { location: 'Кухня' }),
    ];
    const res = optimizeSequence(shots, cfg);
    expect(res.after.locationMoves).toBeLessThan(res.before.locationMoves);
    expect(res.savings.locationMoves).toBeGreaterThan(0);
  });

  it('не даёт регресса: экономия по времени смены >= 0', () => {
    const shots = [
      shot(1, { location: 'A', lightSetup: 'x' }),
      shot(2, { location: 'B', lightSetup: 'y' }),
      shot(3, { location: 'A', lightSetup: 'x' }),
      shot(4, { location: 'B', lightSetup: 'y' }),
      shot(5, { location: 'A', lightSetup: 'x' }),
      shot(6, { location: 'B', lightSetup: 'y' }),
    ];
    const res = optimizeSequence(shots, cfg);
    expect(res.costAfter).toBeLessThanOrEqual(res.costBefore);
    expect(res.savings.wrapMinutes).toBeGreaterThanOrEqual(0);
  });

  it('закреплённые кадры остаются на своём абсолютном месте', () => {
    const shots = [
      shot(1, { location: 'Двор' }),
      shot(2, { location: 'Кухня', isPinned: true }), // якорь на index 1
      shot(3, { location: 'Двор' }),
      shot(4, { location: 'Кухня' }),
    ];
    const res = optimizeSequence(shots, cfg);
    expect(res.order[1]).toBe(2);
  });

  it('сближает кадры одного актёра (меньше простоя)', () => {
    const shots = [
      shot(1, { actors: ['Иван'], location: 'A' }),
      shot(2, { actors: ['Пётр'], location: 'A' }),
      shot(3, { actors: ['Иван'], location: 'A' }),
    ];
    const res = optimizeSequence(shots, cfg);
    expect(res.after.actorIdleMinutes).toBeLessThanOrEqual(
      res.before.actorIdleMinutes,
    );
  });

  it('расписание уважает фикс. время и помечает конфликт при невозможности', () => {
    const shots = [
      shot(1, { estimatedDurationMin: 120 }), // 08:00 - 10:00
      shot(2, { fixedStartMin: 8 * 60 + 30, isPinned: true }), // якорь 08:30 < 10:00 -> конфликт
    ];
    const res = optimizeSequence(shots, cfg);
    expect(res.conflicts.some((c) => c.shotId === 2)).toBe(true);
  });

  it('краевые случаи: 0 и 1 кадр', () => {
    expect(optimizeSequence([], cfg).order).toEqual([]);
    expect(optimizeSequence([shot(7)], cfg).order).toEqual([7]);
  });

  it('ограничение pinFirst выносит кадр в начало', () => {
    const shots = [shot(1), shot(2), shot(3)];
    const res = optimizeSequence(shots, cfg, [{ type: 'pinFirst', shotId: 3 }]);
    expect(res.order[0]).toBe(3);
  });
});
