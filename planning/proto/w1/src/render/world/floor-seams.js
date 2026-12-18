// ホームの床の目地（横の線）。歩いた分だけ手前へ流れ、速さの変化が分かる目印になる。
// 通路は左右の壁が目印になるが、ホームの床は無地に近く、減速しても見た目で分かりにくかった。
import { PLATFORM } from '../../core/constants.js';
import { toCamera, zoneAt } from '../../core/course.js';
import { project } from '../../core/perspective.js';
import { GRAY } from '../shared/grays.js';

/** 目地の間隔・太さ（奥行き）[m]、描く範囲 [m]、いちばん手前の濃さ（奥へ向かって 0 まで薄くする） */
const SEAM = Object.freeze({ every: 1, depth: 0.025, near: 0.7, far: 14, alpha: 0.75 });
/** 目地の左右の端 [m]（点字ブロックの外側からホームの右端まで） */
const ENDS = [PLATFORM.trackEdgeX + PLATFORM.tactileWidth, PLATFORM.rightX];

/**
 * 今の位置から見える目地の弧長と濃さ。位置はコースに固定なので、止まれば止まり、速く歩けば速く流れる。純粋関数。
 * @param {import('../../core/types.js').Course} course
 * @param {number} eyeS 目の位置の弧長 [m]
 * @returns {{ s: number, alpha: number }[]}
 */
export function seamsFrom(course, eyeS) {
  const seams = [];
  for (let k = Math.ceil((eyeS + SEAM.near) / SEAM.every); k * SEAM.every <= eyeS + SEAM.far; k++) {
    const s = k * SEAM.every;
    if (zoneAt(course, s) !== 'platform') continue;
    seams.push({ s, alpha: SEAM.alpha * (1 - (s - eyeS) / SEAM.far) });
  }
  return seams;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 */
export function drawFloorSeams(ctx, course, eye) {
  ctx.save();
  ctx.fillStyle = GRAY.line;
  for (const { s, alpha } of seamsFrom(course, eye.s)) {
    const corners = [
      [s, ENDS[0]],
      [s, ENDS[1]],
      [s + SEAM.depth, ENDS[1]],
      [s + SEAM.depth, ENDS[0]],
    ].map(([z, x]) => {
      const c = toCamera(course, eye, z, x);
      return project(c.x, c.dz);
    });
    if (corners.some((p) => !p)) continue;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (const p of corners) if (p) ctx.lineTo(p.sx, p.sy);
    ctx.fill();
  }
  ctx.restore();
}
