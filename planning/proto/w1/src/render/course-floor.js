// 曲がるコースの床・ホーム端・壁・天井照明を描く（描画だけ。状態は読むだけ）。
// 見た目（色・帯の位置・照明の間隔と形）は floor.js の drawFloor と同じ。違うのは、
// 床の線を中心線に沿って s を刻んでたどり、toCamera で目の向きに直してから投影する点だけ。
import { CAMERA, PLATFORM, SCREEN } from '../core/constants.js';
import { toCamera } from '../core/course.js';
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';

/** 床の線を取る間隔 [m] と、目の前から描き始める距離 [m]（floor.js の dz = 1 と同じ） */
const STEP = 0.5;
const NEAR_S = 1;
/** 前方の描く範囲 [m]（floor.js の dz = 40 と同じ） */
const FAR_S = 40;
/** 線路側の床の左端 [m]（floor.js の -8 と同じ。画面の左へ伸ばす） */
const TRACK_FAR_X = -8;

/** 天井の照明（floor.js の LIGHT と同じ形。3m おきに、手前から奥へ並ぶ） */
const LIGHT = Object.freeze({ every: 3, length: 0.6, halfWidth: 0.5, far: 30 });

/**
 * 目の位置（プレイヤーの足元）。toCamera の基準になる。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ s: number, x: number }}
 */
function eyeOf(state) {
  return { s: state.player.z, x: state.player.x };
}

/**
 * 横位置 x の線を、目の前 1m から前方 40m まで 0.5m 刻みでたどった画面上の点列。
 * 手前すぎる点（dz が CAMERA.near 未満）は null になる（project が返す）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {{ s: number, x: number }} eye
 * @param {number} x  中心線からの横位置 [m]（右が正）
 * @returns {(ReturnType<typeof project>)[]}
 */
function edgeLine(state, eye, x) {
  const pts = [];
  for (let s = eye.s + NEAR_S; s <= eye.s + FAR_S + 1e-9; s += STEP) {
    const c = toCamera(state.course, eye, s, x);
    pts.push(project(c.x, c.dz));
  }
  return pts;
}

/**
 * 2 本の線のあいだを塗る。両方の点がそろう区間だけを使う。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof edgeLine>} near  一方の線（奥へ向かう順）
 * @param {ReturnType<typeof edgeLine>} far   もう一方の線（同じ s の刻み）
 * @param {string} color
 */
function fillStrip(ctx, near, far, color) {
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
 * 天井の照明の 1 つ（s0 から length m の細長い光）の四隅を画面に置く。
 * 手前 1m より近い隅があれば null（floor.js と同じく、その照明は描かない）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {{ s: number, x: number }} eye
 * @param {number} s0
 * @returns {{ sx: number, sy: number }[] | null}
 */
function lightQuad(state, eye, s0) {
  const h = LIGHT.halfWidth;
  const corners = [
    [s0, -h],
    [s0, h],
    [s0 + LIGHT.length, h],
    [s0 + LIGHT.length, -h],
  ];
  const quad = [];
  for (const [s, x] of corners) {
    const c = toCamera(state.course, eye, s, x);
    if (c.dz < 1) return null;
    quad.push({
      sx: SCREEN.width / 2 + (c.x * CAMERA.lateralScale) / c.dz,
      sy: CAMERA.horizonY - CAMERA.horizonY / c.dz,
    });
  }
  return quad;
}

/**
 * 天井の照明を奥から手前へ描く（天井は床を地平線で折り返した面として投影する）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {{ s: number, x: number }} eye
 */
function drawCeilingLights(ctx, state, eye) {
  const first = Math.ceil(eye.s / LIGHT.every) * LIGHT.every;
  ctx.fillStyle = GRAY.light;
  for (let s0 = first; s0 <= first + LIGHT.far; s0 += LIGHT.every) {
    const quad = lightQuad(state, eye, s0);
    if (!quad) continue;
    ctx.beginPath();
    quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * 曲がるコースの床・ホーム端・壁・天井照明を描く。
 * 壁は背景の色（floor.js と同じ）。右端の床の線が曲がることで、壁との境目が道に沿って見える。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawCourseFloor(ctx, state) {
  const eye = eyeOf(state);
  ctx.fillStyle = GRAY.wall;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = GRAY.ceil;
  ctx.fillRect(0, 0, SCREEN.width, CAMERA.horizonY);
  drawCeilingLights(ctx, state, eye);

  const e0 = TRACK_FAR_X;
  const e1 = PLATFORM.trackEdgeX;
  const e2 = e1 + PLATFORM.tactileWidth;
  const e3 = PLATFORM.rightX;
  const lines = [e0, e1, e2, e3].map((x) => edgeLine(state, eye, x));
  fillStrip(ctx, lines[0], lines[1], GRAY.track);
  fillStrip(ctx, lines[1], lines[2], GRAY.edge);
  fillStrip(ctx, lines[2], lines[3], GRAY.floor);
}
