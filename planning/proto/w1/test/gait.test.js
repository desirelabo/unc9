// 歩きの位相（src/render/gait.js）：決定的・周期・左右対称・止まったら止まる・kind を見ない
import { describe, expect, it } from 'vitest';
import { GAIT_LEVELS, STRIDE, gaitFrame, isWalking } from '../src/render/gait.js';

describe('gaitFrame', () => {
  it('同じ人・同じ距離なら同じコマ（決定的）で、kind は見ない', () => {
    expect(gaitFrame({ id: 3 }, 1, 5.5)).toEqual(gaitFrame({ id: 3, kind: 'culprit' }, 1, 5.5));
  });

  it('一歩ぶん（STRIDE）進むと元のコマに戻る（周期）', () => {
    for (const d of [0.3, 2.2, 7.9]) {
      const a = gaitFrame({ id: 4 }, 2, d);
      const b = gaitFrame({ id: 4 }, 2, d + STRIDE);
      expect(b).toEqual(a);
    }
  });

  it('1 周期のあいだに、左右どちらの向きも、すべての段も現れる', () => {
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const f = gaitFrame({ id: 9 }, 1, (i / 200) * STRIDE);
      seen.add(`${f.sign}:${f.level}`);
    }
    for (let level = 1; level <= GAIT_LEVELS; level++) {
      expect(seen.has(`1:${level}`)).toBe(true);
      expect(seen.has(`-1:${level}`)).toBe(true);
    }
    expect(seen.has('1:0')).toBe(true);
  });

  it('半周期ずれると左右が入れ替わる（同じ段で向きが逆）', () => {
    const a = gaitFrame({ id: 1 }, 1, 0.2);
    const b = gaitFrame({ id: 1 }, 1, 0.2 + STRIDE / 2);
    expect(b.level).toBe(a.level);
    if (a.level > 0) expect(b.sign).toBe(-a.sign);
  });

  it('人ごとに位相がずれる（全員の足が揃わない）', () => {
    const frames = new Set(Array.from({ length: 30 }, (_, id) => JSON.stringify(gaitFrame({ id }, 1, 3))));
    expect(frames.size).toBeGreaterThan(3);
  });

  it('段は 0〜GAIT_LEVELS で、level 0 の向きは +1', () => {
    for (let i = 0; i < 100; i++) {
      const f = gaitFrame({ id: 2 }, 1, i * 0.037);
      expect(f.level).toBeGreaterThanOrEqual(0);
      expect(f.level).toBeLessThanOrEqual(GAIT_LEVELS);
      if (f.level === 0) expect(f.sign).toBe(1);
    }
  });
});

describe('isWalking', () => {
  it('立ち姿で、止まる割合が小さく、進んでいるときだけ歩きの絵', () => {
    expect(isWalking({ stage: 0, stop: 0 }, 1)).toBe(true);
    expect(isWalking({ stage: 0, stop: 0.5 }, 1)).toBe(false);
    expect(isWalking({ stage: 2, stop: 0 }, 1)).toBe(false);
    expect(isWalking({ stage: 0, stop: 0 }, 0.05)).toBe(false);
    expect(isWalking({ stage: 0, stop: 0 }, -1)).toBe(true);
  });
});
