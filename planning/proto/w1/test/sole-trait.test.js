// 靴底の手がかり：ラウンドの種で決まり、圧力にかたより・キズが出る
import { describe, expect, it } from 'vitest';
import { pressureAt, scratchFactor, traitOf } from '../src/core/sole-trait.js';

describe('靴底の手がかり', () => {
  it('同じ種なら同じ。種が変わると、かたよりの向きとキズの種類が変わる', () => {
    expect(traitOf(7)).toEqual(traitOf(7));
    const all = Array.from({ length: 200 }, (_, i) => traitOf(i + 1));
    expect(new Set(all.map((t) => t.bias))).toEqual(new Set([1, -1]));
    expect(new Set(all.map((t) => t.scratch)).size).toBe(4);
  });

  it('圧力は 0〜1。かたよりの向きの側のほうが強い', () => {
    const out = { bias: 1, scratch: 0 };
    const inner = { bias: -1, scratch: 0 };
    for (const [x, y] of [
      [0.2, 0.08],
      [0, -0.44],
      [0.04, 0.62],
    ]) {
      expect(pressureAt(x, y, out)).toBeGreaterThanOrEqual(0);
      expect(pressureAt(x, y, out)).toBeLessThanOrEqual(1);
    }
    expect(pressureAt(0.2, 0.08, out)).toBeGreaterThan(pressureAt(-0.2, 0.08, out));
    expect(pressureAt(-0.2, -0.4, inner)).toBeGreaterThan(pressureAt(0.19, -0.33, inner));
  });

  it('キズの上は接地せず、離れると戻る', () => {
    const t = { bias: 1, scratch: 0 };
    expect(scratchFactor(0.01, 0.65, t)).toBe(0);
    expect(scratchFactor(0.2, 0.3, t)).toBe(1);
    expect(pressureAt(0.01, 0.65, t)).toBe(0);
  });
});
