// ピントリング（focus-ring.js）の溝の位置と、焦点の高さ（目盛り・▶ と同じ位置の決め方）を確かめる
import { describe, expect, it } from 'vitest';
import { RING, focusY, ringGrooves } from '../src/render/focus-ring.js';
import { FOCUS, SCREEN, THUMB_ZONE_TOP } from '../src/core/constants.js';

/** 焦点 e 分の 1 のとき、溝が下へずれる量 [px]（ringPxPerEfold を溝の間隔で割った余り） */
const SHIFT = FOCUS.ringPxPerEfold % RING.spacing;

describe('ringGrooves（溝の位置）', () => {
  it('焦点を e 分の 1 にすると、溝は SHIFT（ringPxPerEfold を間隔で割った余り）だけ下へずれる', () => {
    for (const focus of [2.5, 5, 9]) {
      const before = ringGrooves(focus);
      const after = ringGrooves(focus / Math.E);
      const moved = before.map((y) => y + SHIFT).filter((y) => y <= RING.bottom);
      expect(moved.length).toBeGreaterThan(10);
      for (const y of moved) {
        expect(after.some((a) => Math.abs(a - y) < 1e-6)).toBe(true);
      }
    }
  });

  it('溝はすべて帯の上下の範囲内にある', () => {
    for (let i = 0; i <= 60; i++) {
      const focus = FOCUS.min * (FOCUS.max / FOCUS.min) ** (i / 60);
      for (const y of ringGrooves(focus)) {
        expect(y).toBeGreaterThanOrEqual(RING.top);
        expect(y).toBeLessThanOrEqual(RING.bottom);
      }
    }
  });

  it('隣り合う溝の間隔は RING.spacing（6〜8px の範囲）', () => {
    const ys = ringGrooves(3);
    expect(RING.spacing).toBeGreaterThanOrEqual(6);
    expect(RING.spacing).toBeLessThanOrEqual(8);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i] - ys[i - 1]).toBeCloseTo(RING.spacing);
    }
  });
});

describe('focusY（今の焦点・目盛りの高さ）', () => {
  it('FOCUS.min は操作域の下端、FOCUS.max は上端（今の位置と同じ）', () => {
    expect(focusY(FOCUS.min)).toBeCloseTo(SCREEN.height - 24);
    expect(focusY(FOCUS.max)).toBeCloseTo(THUMB_ZONE_TOP + 24);
  });

  it('焦点が大きいほど上（小さい y）になる', () => {
    expect(focusY(8)).toBeLessThan(focusY(1));
  });
});
