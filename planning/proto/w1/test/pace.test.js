// 足の前後位置と歩く速さ（pace.js）の性質：境界値・丸め・不正な入力。
import { describe, expect, it } from 'vitest';
import { FOOT } from '../src/core/constants.js';
import { PACE, paceSpeed, speedFactor } from '../src/core/pace.js';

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
