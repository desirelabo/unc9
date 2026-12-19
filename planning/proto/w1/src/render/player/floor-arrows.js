// 進む向きの床の矢印。床に固定してあるので、歩けば流れ、止まれば止まる（速さが床で分かる）。奥ほど薄い。
import { projectOnCourse } from '../people/people.js';
import { UI_COLOR } from '../ui/ui-tokens.js';

/** 間隔・出す範囲（目からの奥行き）[m]・濃さ */
const ARROW = Object.freeze({ step: 0.8, near: 0.95, far: 4.2, fade: 4.6, alpha: 0.95 });
/** 山形の頂点（奥行き・横）[m] */
const SHAPE = [
  [0, -0.2],
  [0.2, 0],
  [0, 0.2],
  [0.09, 0.2],
  [0.29, 0],
  [0.09, -0.2],
];

/** 出す矢印の床の位置 [m] @param {number} z 自分の位置 @returns {number[]} */
export function arrowSpots(z) {
  const first = Math.ceil((z + ARROW.near) / ARROW.step);
  const last = Math.ceil((z + ARROW.far) / ARROW.step);
  return Array.from({ length: last - first }, (_, i) => (first + i) * ARROW.step);
}

/** @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
export function drawFloorArrows(ctx, state) {
  const { x, z } = state.player;
  ctx.save();
  ctx.fillStyle = UI_COLOR.paper;
  for (const at of arrowSpots(z)) {
    const pts = SHAPE.map(([dz, dx]) => projectOnCourse(state, at + dz, x + dx)?.s);
    if (pts.some((p) => !p)) continue;
    ctx.globalAlpha = ARROW.alpha * (1 - (at - z) / ARROW.fade);
    ctx.beginPath();
    for (const p of pts) if (p) ctx.lineTo(p.sx, p.sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
