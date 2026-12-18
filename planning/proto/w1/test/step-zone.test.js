// 踏む範囲の輪郭（step-zone.js）の性質を確認する：4 隅は踏む判定の矩形（STEP_ZONE）を床の透視で写したもの（e）、輪郭は閉じた 1 本の線（塗らない）
import { describe, expect, it } from 'vitest';
import { STEP_ZONE } from '../src/core/constants.js';
import { footDepth } from '../src/core/foot.js';
import { project } from '../src/core/perspective.js';
import { drawStepZone, stepZoneCorners } from '../src/render/player/step-zone.js';
import { proxyRecorder } from './helpers/fake-ctx.js';

describe('step-zone.js（踏む範囲の輪郭）', () => {
  it('(e) 4 隅は、判定の矩形の 4 隅（横 ±halfWidth・奥行き footDepth ± depthHalf）の床の透視と一致する', () => {
    const player = { footOffset: 0.1 };
    const d = footDepth(player);
    const far = d + STEP_ZONE.depthHalf;
    const near = d - STEP_ZONE.depthHalf;
    const w = STEP_ZONE.halfWidth;
    const want = [project(-w, far), project(w, far), project(w, near), project(-w, near)].map((p) => ({
      x: p?.sx,
      y: p?.sy,
    }));
    const got = stepZoneCorners(player);
    expect(got).toHaveLength(4);
    got.forEach((c, i) => {
      expect(c.x).toBeCloseTo(want[i].x, 6);
      expect(c.y).toBeCloseTo(want[i].y, 6);
    });
  });

  it('奥の 2 隅は手前の 2 隅より上（画面の y が小さい）にある', () => {
    const [farL, farR, nearR, nearL] = stepZoneCorners({ footOffset: 0 });
    expect(farL.y).toBeLessThan(nearL.y);
    expect(farR.y).toBeLessThan(nearR.y);
  });

  it('描くと閉じた輪郭を 1 本だけ描く（塗りはしない）', () => {
    const rec = proxyRecorder();
    drawStepZone(rec.ctx, { footOffset: 0 });
    const names = rec.calls.map(([name]) => name);
    expect(names.filter((n) => n === 'moveTo')).toHaveLength(1);
    expect(names.filter((n) => n === 'lineTo')).toHaveLength(3);
    expect(names).toContain('closePath');
    expect(names.filter((n) => n === 'stroke')).toHaveLength(1);
    expect(names.includes('fill')).toBe(false);
    expect(names.includes('ellipse')).toBe(false);
  });
});
