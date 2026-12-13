// crossersBetween・crosserStart・stepCrosser・crosserDone のテスト（AIS-7）
import { describe, expect, it } from 'vitest';
import { CORRIDOR } from '../src/core/constants.js';
import { CROSSERS, crosserDone, crossersBetween, crosserStart, stepCrosser } from '../src/core/crossers.js';

describe('crossersBetween', () => {
  it('(a) 同じ入力は同じ結果になり、seed が違えば結果が違う', () => {
    const a1 = crossersBetween(0, 30, 7);
    const a2 = crossersBetween(0, 30, 7);
    const b = crossersBetween(0, 30, 99);
    expect(a1).toEqual(a2);
    expect(a1).not.toEqual(b);
  });

  it('(b) 区間 (0, 30] を 1 回で呼んだ結果と (0, 7.3]・(7.3, 30] の連結が完全に一致する', () => {
    const whole = crossersBetween(0, 30, 42);
    const part1 = crossersBetween(0, 7.3, 42);
    const part2 = crossersBetween(7.3, 30, 42);
    expect([...part1, ...part2]).toEqual(whole);
  });

  it('(c) 時刻は昇順で、すべて prevTime < time <= nextTime を満たす', () => {
    const events = crossersBetween(5, 55, 13);
    expect(events.length).toBeGreaterThan(0);
    for (let i = 0; i < events.length; i++) {
      expect(events[i].time).toBeGreaterThan(5);
      expect(events[i].time).toBeLessThanOrEqual(55);
      if (i > 0) expect(events[i].time).toBeGreaterThan(events[i - 1].time);
    }
  });

  it('(d) 1000 秒の区間の出現数の平均が rate × 1000 の ±5% 以内（3 seed）', () => {
    // 実測値（seed = 1, 42, 999、rate = 0.2）：それぞれ 200, 200, 200 件、平均 200.0 件
    const seeds = [1, 42, 999];
    const counts = seeds.map((s) => crossersBetween(0, 1000, s).length);
    const avg = counts.reduce((sum, n) => sum + n, 0) / counts.length;
    const expected = CROSSERS.rate * 1000;
    expect(avg).toBeGreaterThanOrEqual(expected * 0.95);
    expect(avg).toBeLessThanOrEqual(expected * 1.05);
  });

  it('(e) side が -1・+1 ともに 30% 以上出て、speed・vz・ahead が範囲内', () => {
    const events = crossersBetween(0, 1000, 1);
    const leftCount = events.filter((e) => e.side === -1).length;
    const rightCount = events.filter((e) => e.side === 1).length;
    expect(leftCount / events.length).toBeGreaterThanOrEqual(0.3);
    expect(rightCount / events.length).toBeGreaterThanOrEqual(0.3);
    for (const e of events) {
      expect([-1, 1]).toContain(e.side);
      expect(e.speed).toBeGreaterThanOrEqual(CROSSERS.speedMin);
      expect(e.speed).toBeLessThanOrEqual(CROSSERS.speedMax);
      expect(e.vz).toBeGreaterThanOrEqual(0);
      expect(e.vz).toBeLessThanOrEqual(CROSSERS.vzMax);
      expect(e.ahead).toBeGreaterThanOrEqual(CROSSERS.aheadMin);
      expect(e.ahead).toBeLessThanOrEqual(CROSSERS.aheadMax);
    }
  });

  it('(f) rate 0 以下や nextTime <= prevTime で空配列を返し、options を部分指定できる', () => {
    expect(crossersBetween(0, 30, 1, { rate: 0 })).toEqual([]);
    expect(crossersBetween(0, 30, 1, { rate: -0.5 })).toEqual([]);
    expect(crossersBetween(10, 10, 1)).toEqual([]);
    expect(crossersBetween(20, 10, 1)).toEqual([]);
    const fast = crossersBetween(0, 20, 1, { rate: 0.5 });
    expect(fast.length).toBeGreaterThan(crossersBetween(0, 20, 1).length);
  });
});

describe('crosserStart・stepCrosser・crosserDone', () => {
  it('(g) stepCrosser は dt を 2 回に分けた結果と 1 回の結果が一致し、入力を書き換えない', () => {
    const initial = { x: CORRIDOR.leftX, z: 8, vx: 1.25, vz: 0.3, side: /** @type {-1} */ (-1) };
    const snap = structuredClone(initial);
    const once = stepCrosser(initial, 1.7);
    const twice = stepCrosser(stepCrosser(initial, 0.6), 1.1);
    expect(initial).toEqual(snap);
    expect(twice.x).toBeCloseTo(once.x, 9);
    expect(twice.z).toBeCloseTo(once.z, 9);
    expect(twice.vx).toBe(once.vx);
    expect(twice.vz).toBe(once.vz);
    expect(twice.side).toBe(once.side);
  });

  it('(h) crosserStart の vx は side と逆符号、crosserDone は反対壁 + 0.5m で true', () => {
    const evLeft = { k: 0, time: 1, side: /** @type {-1} */ (-1), speed: 1.2, vz: 0.2, ahead: 7 };
    const evRight = { k: 1, time: 3, side: /** @type {1} */ (1), speed: 1.1, vz: 0.1, ahead: 8 };
    const fromLeft = crosserStart(evLeft, CORRIDOR.leftX);
    const fromRight = crosserStart(evRight, CORRIDOR.rightX);
    expect(fromLeft).toEqual({ x: CORRIDOR.leftX, z: 0, vx: 1.2, vz: 0.2, side: -1 });
    expect(fromRight).toEqual({ x: CORRIDOR.rightX, z: 0, vx: -1.1, vz: 0.1, side: 1 });

    // 左壁から出た歩行者（vx > 0）：rightX + 0.5 を越えると true、その手前は false
    expect(crosserDone({ ...fromLeft, x: CORRIDOR.rightX + 0.49 }, CORRIDOR)).toBe(false);
    expect(crosserDone({ ...fromLeft, x: CORRIDOR.rightX + 0.5 }, CORRIDOR)).toBe(true);
    // 右壁から出た歩行者（vx < 0）：leftX - 0.5 を越えると true、その手前は false
    expect(crosserDone({ ...fromRight, x: CORRIDOR.leftX - 0.49 }, CORRIDOR)).toBe(false);
    expect(crosserDone({ ...fromRight, x: CORRIDOR.leftX - 0.5 }, CORRIDOR)).toBe(true);
    // vx === 0 は false
    expect(crosserDone({ ...fromLeft, vx: 0, x: 100 }, CORRIDOR)).toBe(false);
  });
});
