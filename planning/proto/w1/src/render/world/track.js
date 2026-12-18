// 線路側の溝を描く（描画だけ。状態は読むだけ）。
// 溝の底は床より TRACK_DEPTH m 低い面。床と同じ投影 project の結果を lowered で下へずらして描く。
// 描く順（course-floor.js が行う）：溝の底・段差の側面・枕木・レール → ホームの床（上から覆う）→ 床の縁の明るい線。
import { CAMERA, PLATFORM } from '../../core/constants.js';
import { toCamera, zoneAt } from '../../core/course.js';
import { project } from '../../core/perspective.js';
import { GRAY } from '../shared/grays.js';

/** 投影した点（手前すぎると null）。目の位置は弧長と横位置 */
/** @typedef {ReturnType<typeof project>} Pt */
/** @typedef {{ s: number, x: number }} Eye */
/** @typedef {import('../../core/types.js').Course} Course */

/** 目の高さ [m]（lowered の割り算に使う。床の面を見下ろす高さの目安） */
const EYE_H = 1.6;
/** 溝の底の深さ [m]（床より低い量）。国内の駅のホームの高さ（レール面からおよそ 1.1m）に合わせた値 */
export const TRACK_DEPTH = 1.1;
/** 線路側の奥の端の横位置 [m]（grays.js の床の左端 -8 と同じ。画面の左へ伸ばす） */
const TRACK_FAR_X = -8;
/** 段差の側面の色 */
const SIDE_COLOR = '#555555';
/** ホーム端の縁の明るい線（色と太さ [px]） */
const EDGE = Object.freeze({ color: '#c8c8c8', width: 2 });
/** 床と線路の描き始め [m]（目の前）。画面の下端 y=633 の奥行き（約 0.91m）より少し手前。CAMERA.near（0.5m）より手前は描かない */
export const NEAR_M = 0.85;
/** 枕木：間隔・奥行き・レールの外側へのはみ出し [m]、色、描く範囲（目の前の NEAR_M〜far [m]） */
const SLEEPER = Object.freeze({ pitch: 0.6, depth: 0.2, overhang: 0.3, color: '#5e5e5e', far: 25 });
/** レール：軌間 [m]。レールの幅 [m]、1px 未満にしない下限 [px]、色、上面の光の色 */
const GAUGE = 1.067;
export const RAIL_X = Object.freeze([PLATFORM.trackEdgeX - 1.2, PLATFORM.trackEdgeX - 1.2 - GAUGE]);
const RAIL = Object.freeze({ width: 0.07, minPx: 0.5, color: '#9a9a9a', light: '#d0d0d0' });

/**
 * 床より h m 低い面の点。目の高さ EYE_H の床より h m 低い点は sy' = horizonY + (sy − horizonY) × (1 + h / EYE_H)（sx と scale はそのまま）。
 * @param {Pt} p
 * @param {number} h  床からの低さ [m]
 * @returns {Pt}
 */
export function lowered(p, h) {
  if (!p) return null;
  return { sx: p.sx, sy: CAMERA.horizonY + (p.sy - CAMERA.horizonY) * (1 + h / EYE_H), scale: p.scale };
}

/**
 * 床の高さの線（横位置 x・区切りの弧長 cuts ごと）の画面上の点。
 * @param {Course} course
 * @param {Eye} eye
 * @param {number} x
 * @param {number[]} cuts
 * @returns {Pt[]}
 */
export function edgeLine(course, eye, x, cuts) {
  return cuts.map((s) => {
    const c = toCamera(course, eye, s, x);
    return project(c.x, c.dz);
  });
}

/** 溝の底（床より TRACK_DEPTH 低い）の点。 @param {Course} course @param {Eye} eye @param {number} s @param {number} x @returns {Pt} */
function lowPoint(course, eye, s, x) {
  const c = toCamera(course, eye, s, x);
  return lowered(project(c.x, c.dz), TRACK_DEPTH);
}

/** 溝の底の線（横位置 x・区切り cuts ごと）。 @param {Course} course @param {Eye} eye @param {number} x @param {number[]} cuts @returns {Pt[]} */
function lowLine(course, eye, x, cuts) {
  return cuts.map((s) => lowPoint(course, eye, s, x));
}

/**
 * 2 本の線のあいだを塗る。両方の点がそろう区間だけを使う。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Pt[]} near
 * @param {Pt[]} far
 * @param {string} color
 */
export function fillStrip(ctx, near, far, color) {
  const idx = near.map((_, i) => i).filter((i) => near[i] && far[i]);
  if (idx.length < 2) return;
  ctx.beginPath();
  idx.forEach((i, k) => {
    const p = near[i];
    if (!p) return;
    if (k === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  for (let k = idx.length - 1; k >= 0; k--) {
    const p = far[idx[k]];
    if (p) ctx.lineTo(p.sx, p.sy);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * 線（点列）を太さ width [px] で引く。手前すぎる点（null）のところは線を切る。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Pt[]} line
 * @param {string} color
 * @param {number} width
 */
function strokeLine(ctx, line, color, width) {
  ctx.beginPath();
  let open = false;
  for (const p of line) {
    if (!p) open = false;
    else if (open) ctx.lineTo(p.sx, p.sy);
    else {
      ctx.moveTo(p.sx, p.sy);
      open = true;
    }
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * ホーム端の縁（床の高さの線）に明るい線を引く。床を塗った後に呼ぶ（床の上に残すため）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Pt[]} line
 */
export function drawTrackEdge(ctx, line) {
  strokeLine(ctx, line, EDGE.color, EDGE.width);
}

/**
 * 枕木を置く弧長（絶対の弧長で 0.6m おき）。目の前 near〜far m の範囲で、弧長 s0〜s1 にかかるもの。昇順。
 * @param {number} eyeS  目の弧長 [m]
 * @param {number} s0    描く範囲の手前端 [m]
 * @param {number} s1    描く範囲の奥端 [m]
 * @returns {number[]}
 */
export function sleeperZs(eyeS, s0, s1) {
  const lo = Math.max(s0, eyeS + NEAR_M);
  const hi = Math.min(s1, eyeS + SLEEPER.far);
  const zs = [];
  for (let k = Math.ceil(lo / SLEEPER.pitch - 1e-9); k * SLEEPER.pitch <= hi + 1e-9; k++) {
    zs.push(k * SLEEPER.pitch);
  }
  return zs;
}

/**
 * 枕木を奥から手前へ描く（溝の底の面に、レールの外側へ少しはみ出す横長の四角）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Course} course
 * @param {Eye} eye
 * @param {number[]} cuts
 */
function drawSleepers(ctx, course, eye, cuts) {
  const xa = RAIL_X[1] - SLEEPER.overhang;
  const xb = RAIL_X[0] + SLEEPER.overhang;
  for (const z of sleeperZs(eye.s, cuts[0], cuts[cuts.length - 1]).reverse()) {
    const z1 = z + SLEEPER.depth;
    const a = [lowPoint(course, eye, z, xa), lowPoint(course, eye, z1, xa)];
    const b = [lowPoint(course, eye, z, xb), lowPoint(course, eye, z1, xb)];
    fillStrip(ctx, a, b, SLEEPER.color);
  }
}

/**
 * レールの半分の幅 [m]。0.07m × lateralScale × scale の太さになり、1px を下回らないよう下限を置く。
 * @param {Course} course
 * @param {Eye} eye
 * @param {number} s
 * @param {number} x
 * @returns {number}
 */
function railHalfWidth(course, eye, s, x) {
  const c = toCamera(course, eye, s, x);
  const p = project(c.x, c.dz);
  const minHalf = p ? RAIL.minPx / (2 * CAMERA.lateralScale * p.scale) : 0;
  return Math.max(RAIL.width / 2, minHalf);
}

/**
 * レールを奥へ続く 2 本の線として描く（色の帯と、上面の細い光）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Course} course
 * @param {Eye} eye
 * @param {number[]} cuts
 */
function drawRails(ctx, course, eye, cuts) {
  for (const x of RAIL_X) {
    const left = [];
    const right = [];
    for (const s of cuts) {
      const hw = railHalfWidth(course, eye, s, x);
      left.push(lowPoint(course, eye, s, x - hw));
      right.push(lowPoint(course, eye, s, x + hw));
    }
    fillStrip(ctx, left, right, RAIL.color);
    strokeLine(ctx, lowLine(course, eye, x, cuts), RAIL.light, 1);
  }
}

/**
 * 1 つの区間（platform の連なり）の溝の底・段差の側面・枕木・レールを描く。corridor のときは何も描かない。
 * 溝は床より先に描き、ホームの床が上から覆う（呼び出し側が順番を守る）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Course} course
 * @param {Eye} eye
 * @param {number[]} cuts  区切りの弧長（昇順。2 つ以上）
 */
export function drawTrackBed(ctx, course, eye, cuts) {
  if (cuts.length < 2 || zoneAt(course, (cuts[0] + cuts[cuts.length - 1]) / 2) !== 'platform') return;
  const edge = PLATFORM.trackEdgeX;
  fillStrip(ctx, lowLine(course, eye, TRACK_FAR_X, cuts), lowLine(course, eye, edge, cuts), GRAY.track);
  fillStrip(ctx, edgeLine(course, eye, edge, cuts), lowLine(course, eye, edge, cuts), SIDE_COLOR);
  drawSleepers(ctx, course, eye, cuts);
  drawRails(ctx, course, eye, cuts);
}
