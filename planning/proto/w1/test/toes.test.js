// 自分の靴（toes.js）の寸法と位置の約束を確認する。靴は踏む判定の矩形（FOOTPRINT）と同じ寸法で、つま先＝奥の縁、かかと＝手前の縁に合う。
// 歩きの前後の出入りは ±0.04m 程度（交互の動きは左右反対）。
import { describe, expect, it } from 'vitest';
import { CAMERA, FOOT, FOOTPRINT, SCREEN } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { footSpot, shoePoses, stepSwing } from '../src/render/player/toes.js';

/** 足の点の位置の確認用（歩いていない状態の既定値） */
const player = (footOffset = 0, z = 0) => ({ footOffset, z });
/** 足の点の奥行き（基準 FOOT.ahead） */
const D = FOOT.ahead;

describe('toes.js（自分の靴の位置と寸法）', () => {
  it('足の点の高さは、目の前 footDepth の床（基準 1.25m は約 543px、前後のずれ 0.25m で 1.5m）', () => {
    expect(footSpot(player(0)).y).toBeCloseTo(project(0, D).sy, 6);
    expect(footSpot(player(0)).y).toBeCloseTo(543, 0);
    expect(footSpot(player(0.25)).y).toBeCloseTo(project(0, 1.5).sy, 6);
  });

  it('(d) 靴のつま先の画面 y は判定の奥の縁（footDepth + depthHalf）と ±2px で一致し、かかとは手前の縁と一致', () => {
    for (const [offset, z] of [
      [0, 0],
      [0.25, 0],
      [-0.25, 0],
    ]) {
      const [left, right] = shoePoses(player(offset, z));
      const far = project(0, footSpot(player(offset)).depth + FOOTPRINT.depthHalf).sy;
      const near = project(0, footSpot(player(offset)).depth - FOOTPRINT.depthHalf).sy;
      for (const shoe of [left, right]) {
        expect(Math.abs(shoe.toe.y - far)).toBeLessThanOrEqual(2);
        expect(Math.abs(shoe.heel.y - near)).toBeLessThanOrEqual(2);
      }
    }
  });

  it('左右の靴は足の点から横に ±shoeGap（画面中央を挟んで対称）、幅は shoeWidth の実寸（床の透視で）', () => {
    const [left, right] = shoePoses(player(0, 0));
    const mid = SCREEN.width / 2;
    const scale = CAMERA.lateralScale / D;
    expect(left.center.x).toBeCloseTo(mid - FOOTPRINT.shoeGap * scale, 6);
    expect(right.center.x).toBeCloseTo(mid + FOOTPRINT.shoeGap * scale, 6);
    expect(left.center.x + right.center.x).toBeCloseTo(2 * mid, 6);
    expect(left.width).toBeCloseTo(FOOTPRINT.shoeWidth * scale, 6);
    expect(right.width).toBeCloseTo(left.width, 6);
  });

  it('靴の長さ（つま先からかかと）は 2 × depthHalf の床の長さに合う（実寸を透視で写した値）', () => {
    const [left] = shoePoses(player(0, 0));
    const want = project(0, D - FOOTPRINT.depthHalf).sy - project(0, D + FOOTPRINT.depthHalf).sy;
    expect(left.heel.y - left.toe.y).toBeCloseTo(want, 6);
  });

  it('歩いていない間は左右の靴が同じ高さ・同じ濃さ', () => {
    const [left, right] = shoePoses(player(0, 0));
    expect(left.toe.y).toBeCloseTo(right.toe.y, 6);
    expect(left.alpha).toBeCloseTo(1, 6);
    expect(right.alpha).toBeCloseTo(1, 6);
  });

  it('交互の動きで左右は反対向きに動き、前後の出入りは ±0.04m 以内（画面では約 10px）', () => {
    for (let i = 0; i < 50; i++) {
      const swing = stepSwing(i * 0.01);
      expect(swing.left + swing.right).toBeCloseTo(0, 9);
    }
    const base = shoePoses(player(0, 0));
    for (let i = 0; i < 50; i++) {
      const [l, r] = shoePoses(player(0, i * 0.01));
      // 出入りの範囲：つま先の y は、奥行き 1.25±0.04 の床の範囲に入る
      const lo = project(0, D + FOOTPRINT.depthHalf + 0.04).sy;
      const hi = project(0, D + FOOTPRINT.depthHalf - 0.04).sy;
      for (const shoe of [l, r]) {
        expect(shoe.toe.y).toBeGreaterThanOrEqual(lo - 1e-9);
        expect(shoe.toe.y).toBeLessThanOrEqual(hi + 1e-9);
      }
      expect((l.toe.y - base[0].toe.y) * (r.toe.y - base[1].toe.y)).toBeLessThanOrEqual(1e-9);
    }
  });
});

describe('靴の縁取りと細部（(c)）', () => {
  it('(c) 靴底の縁の太さ（靴底の外形と甲の外形の差）は前（靴幅の半分の 20%）の半分以下', () => {
    const [left] = shoePoses(player(0, 0));
    const rim = Math.max(...left.sole.map((p) => p.x)) - Math.max(...left.upper.map((p) => p.x));
    // 前の縁は靴幅の半分の 20%（甲が 0.8 倍）。今回は半分の 10% 以下
    expect(rim).toBeLessThanOrEqual(0.5 * 0.2 * (left.width / 2));
    expect(rim).toBeGreaterThan(0);
  });

  it('甲の細部：つま先の丸いゴムの段差 1 本と、靴ひもの短い線 3 本', () => {
    const [left] = shoePoses(player(0, 0));
    expect(left.rubber.length).toBeGreaterThanOrEqual(3);
    expect(left.laces.length).toBe(3);
  });
});
