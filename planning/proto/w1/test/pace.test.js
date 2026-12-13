// 足の前後位置と速さ・ピントの届く距離（pace.js）の性質：境界値・丸め・単調増加・不正な入力。
import { describe, expect, it } from 'vitest';
import { FOCUS, FOOT } from '../src/core/constants.js';
import { PACE, clampFocus, focusReach, paceSpeed, speedFactor } from '../src/core/pace.js';

const R = FOOT.range;

describe('speedFactor / paceSpeed', () => {
  it('-range・0・+range で 0.6・1.0・1.4 倍', () => {
    expect(speedFactor(-R, R)).toBeCloseTo(0.6, 10);
    expect(speedFactor(0, R)).toBeCloseTo(1, 10);
    expect(speedFactor(R, R)).toBeCloseTo(1.4, 10);
    expect(paceSpeed(R, R)).toBeCloseTo(PACE.base * 1.4, 10);
  });

  it('範囲外は丸め、NaN・Infinity・range 0 以下は倍率 1', () => {
    expect(speedFactor(-10, R)).toBeCloseTo(0.6, 10);
    expect(speedFactor(10, R)).toBeCloseTo(1.4, 10);
    for (const bad of [Number.NaN, Infinity, -Infinity]) expect(speedFactor(bad, R)).toBe(1);
    for (const r of [0, -0.25, Number.NaN]) expect(speedFactor(0.1, r)).toBe(1);
  });
});

describe('focusReach / clampFocus', () => {
  it('-range・0・+range で 2.5・5・9m、範囲外は丸め、不正な入力は基準の 5m', () => {
    expect(focusReach(-R, R)).toBeCloseTo(PACE.reachSlow, 10);
    expect(focusReach(0, R)).toBeCloseTo(PACE.reachBase, 10);
    expect(focusReach(R, R)).toBeCloseTo(PACE.reachFast, 10);
    expect(focusReach(-9, R)).toBeCloseTo(PACE.reachSlow, 10);
    expect(focusReach(9, R)).toBeCloseTo(PACE.reachFast, 10);
    expect(focusReach(Number.NaN, R)).toBe(PACE.reachBase);
    expect(focusReach(0.2, 0)).toBe(PACE.reachBase);
  });

  it('-range〜+range の 50 点で単調増加', () => {
    let prev = -Infinity;
    for (let i = 0; i <= 50; i++) {
      const reach = focusReach(-R + (2 * R * i) / 50, R);
      expect(reach).toBeGreaterThan(prev);
      prev = reach;
    }
  });

  it('焦点は minFocus 以上・届く距離以下に丸める。minFocus が大きければ minFocus', () => {
    for (const off of [-R, 0, R]) {
      expect(clampFocus(0.1, off, R, FOCUS.min)).toBe(FOCUS.min);
      expect(clampFocus(99, off, R, FOCUS.min)).toBeCloseTo(focusReach(off, R), 10);
    }
    expect(clampFocus(10, -R, R, 6)).toBe(6);
    expect(clampFocus(Number.NaN, 0, R, FOCUS.min)).toBe(FOCUS.min);
  });
});
