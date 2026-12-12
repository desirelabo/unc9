// 自分の靴（toes.js）の位置の約束を確認する：足の点の高さ（目の前 footDepth の床）、左右の対称、交互の動き（向きと大きさ）
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { footSpot, shoePoses, stepSwing } from '../src/render/toes.js';

/** 足の点の位置の確認用（歩いていない状態の既定値） */
const player = (footOffset = 0, z = 0) => ({ footOffset, z });

describe('toes.js（自分の靴の位置）', () => {
  it('足の点の高さは、目の前 footDepth の床（基準 1.25m は約 543px、前後のずれ 0.25m で 1.5m）', () => {
    expect(footSpot(player(0)).y).toBeCloseTo(project(0, 1.25).sy, 6);
    expect(footSpot(player(0)).y).toBeCloseTo(543, 0);
    expect(footSpot(player(0.25)).y).toBeCloseTo(project(0, 1.5).sy, 6);
  });

  it('左右の靴は画面中央 195 を挟んで対称に並び、歩いていない間は同じ高さ', () => {
    const [left, right] = shoePoses(player(0, 0));
    const mid = SCREEN.width / 2;
    expect(left.x).toBeLessThan(mid);
    expect(right.x).toBeGreaterThan(mid);
    expect(left.x + right.x).toBeCloseTo(2 * mid, 6);
    expect(left.y).toBeCloseTo(right.y, 6);
    expect(left.size).toBeCloseTo(right.size, 6);
  });

  it('交互の動きで左右は反対向きに動き、高さのずれは 12px 以下', () => {
    const swings = Array.from({ length: 50 }, (_, i) => stepSwing(i * 0.01));
    for (const { left, right } of swings) {
      expect(left + right).toBeCloseTo(0, 9);
    }
    const base = shoePoses(player(0, 0));
    for (let i = 0; i < 50; i++) {
      const [l, r] = shoePoses(player(0, i * 0.01));
      expect(Math.abs(l.y - r.y)).toBeLessThanOrEqual(12 + 1e-9);
      expect((l.y - base[0].y) * (r.y - base[1].y)).toBeLessThanOrEqual(1e-9);
    }
  });
});
