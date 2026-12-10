// 焦点からの距離に応じたぼかし量（blurForDepth）の性質を確認する
import { describe, expect, it } from 'vitest';
import { blurForDepth } from '../src/core/focus.js';

const MAX_BLUR = 12;

describe('blurForDepth（ピント）', () => {
  it('焦点の上にあるものはぼけない（0）', () => {
    expect(blurForDepth(3, 3, 2.5)).toBe(0);
    expect(blurForDepth(0.8, 0.8, 2.5)).toBe(0);
  });

  it('焦点から離れるほど、手前側・奥側とも単調に大きくぼける', () => {
    const focus = 3;
    const strength = 0.5;
    const nearSide = [2.8, 2.5, 2, 1.5, 1].map((d) => blurForDepth(d, focus, strength));
    const farSide = [3.2, 3.5, 4, 5, 6].map((d) => blurForDepth(d, focus, strength));
    for (let i = 1; i < nearSide.length; i++) {
      expect(nearSide[i]).toBeGreaterThan(nearSide[i - 1]);
    }
    for (let i = 1; i < farSide.length; i++) {
      expect(farSide[i]).toBeGreaterThan(farSide[i - 1]);
    }
  });

  it('どの距離でも 0 以上 12px 以下に収まる（上限を超えない）', () => {
    const depths = [0.01, 0.1, 0.5, 1, 2, 3, 6, 12, 50, 1000];
    const focuses = [0.8, 3, 12];
    const strengths = [0, 1, 2.5, 10, 100];
    for (const d of depths) {
      for (const f of focuses) {
        for (const s of strengths) {
          const b = blurForDepth(d, f, s);
          expect(b).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThanOrEqual(MAX_BLUR);
        }
      }
    }
  });

  it('ごく近い点は上限 12px にちょうど収まる', () => {
    expect(blurForDepth(0.01, 3, 2.5)).toBe(MAX_BLUR);
  });

  it('depth か focus が 0 以下なら 0 を返す', () => {
    expect(blurForDepth(0, 3, 2.5)).toBe(0);
    expect(blurForDepth(-2, 3, 2.5)).toBe(0);
    expect(blurForDepth(3, 0, 2.5)).toBe(0);
    expect(blurForDepth(3, -1, 2.5)).toBe(0);
  });

  it('強さが 0 なら、どの距離でもぼけない', () => {
    expect(blurForDepth(1, 6, 0)).toBe(0);
    expect(blurForDepth(10, 2, 0)).toBe(0);
  });
});
