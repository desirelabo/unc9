// 調整値の範囲と文字列変換（?t= と自動調整の出力の共通形式）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import {
  TUNABLE_KEYS,
  TUNABLE_RANGES,
  clampTunable,
  formatTunables,
  parseTunables,
} from '../src/core/tunables.js';

describe('調整値', () => {
  it('既定値はすべて範囲内', () => {
    for (const k of TUNABLE_KEYS) {
      const { min, max } = TUNABLE_RANGES[k];
      expect(DEFAULT_TUNABLES[k]).toBeGreaterThanOrEqual(min);
      expect(DEFAULT_TUNABLES[k]).toBeLessThanOrEqual(max);
    }
  });
  it('文字列にして戻すと同じ値', () => {
    expect(parseTunables(formatTunables(DEFAULT_TUNABLES))).toEqual(DEFAULT_TUNABLES);
  });
  it('不正な項目は無視し、範囲外は収める', () => {
    const t = parseTunables('crowdCount:99,foo:1,culpritSpeed:abc,blurStrength:1.13');
    expect(t.crowdCount).toBe(20);
    expect(t.culpritSpeed).toBe(DEFAULT_TUNABLES.culpritSpeed);
    expect(t.blurStrength).toBe(1.25);
  });
  it('空や null なら既定値', () => {
    expect(parseTunables(null)).toEqual(DEFAULT_TUNABLES);
    expect(clampTunable('roundSeconds', 7)).toBe(20);
  });
});
