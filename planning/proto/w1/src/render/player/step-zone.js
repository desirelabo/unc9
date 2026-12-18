// 踏む判定の矩形（FOOTPRINT：足の点を中心に、奥行き ±depthHalf・横 ±halfWidth）を、床の上の細い輪郭（透視の台形）で描く。
// 判定と同じ寸法・同じ位置を床の透視で写すので、輪郭の 4 隅は判定の 4 隅と一致する。scene.js で床の後・物の前に描く。
import { FOOTPRINT } from '../../core/constants.js';
import { footDepth } from '../../core/foot.js';
import { project } from '../../core/perspective.js';
import { GRAY } from '../shared/grays.js';

/** 輪郭の不透明度（薄く、床の物を隠さない） */
const ALPHA = 0.35;

/**
 * 判定の矩形の 4 隅を画面へ写す（奥の左・奥の右・手前の右・手前の左の順）。純粋関数。
 * 4 隅は判定の矩形（横 ±halfWidth・奥行き footDepth ± depthHalf）の床の透視と同じ位置。
 * @param {{ footOffset?: number }} player
 * @returns {{ x: number, y: number }[]}
 */
export function stepZoneCorners(player) {
  const d = footDepth(player);
  const far = d + FOOTPRINT.depthHalf;
  const near = d - FOOTPRINT.depthHalf;
  const w = FOOTPRINT.halfWidth;
  return [
    [-w, far],
    [w, far],
    [w, near],
    [-w, near],
  ].map(([x, dz]) => {
    const p = project(x, dz);
    return { x: p?.sx ?? 0, y: p?.sy ?? 0 };
  });
}

/**
 * 踏む範囲の輪郭を 1 つ描く（塗りはしない。細い線を 1 本の閉じた台形で）。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ footOffset?: number }} player
 */
export function drawStepZone(ctx, player) {
  const [a, b, c, e] = stepZoneCorners(player);
  ctx.save();
  ctx.globalAlpha = ALPHA;
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(e.x, e.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
