// 立った壁（左右の壁）を、目の前の帯ごとに描く準備をする（描画だけ。状態は読むだけ）。
// 壁は床の線（下端）から WALL_HEIGHT_PX 上まで立つ四角形。帯は中心線に沿って s を 0.5m 刻みに分けたもの。
// 描く順番（人と混ぜて奥から）は scene.js が行う（別タスク T44）。ここでは帯ごとの項目（dz と描き方）を返すだけ。
import { CAMERA, WALL_HEIGHT_PX } from '../core/constants.js';
import { toCamera, wallsAt } from '../core/course.js';
import { project } from '../core/perspective.js';

/** 帯の幅 [m] と、目の前から描く範囲 [m]（0.5〜40m） */
const STEP = 0.5;
const RANGE_NEAR = 0.5;
const RANGE_FAR = 40;
/** 帯の数（0.5m 刻みで 0.5〜40m を覆う） */
const BAND_COUNT = Math.round((RANGE_FAR - RANGE_NEAR) / STEP);

/** 壁の色（グレースケール）。左壁と右壁で少しだけ明るさを変える */
const WALL_COLOR = Object.freeze({ left: '#9c9c9c', right: '#a8a8a8' });
/** 幅木（壁と床の境の暗い線）の色と太さ [m]（画面では横の縮尺で太さを決める） */
const BASEBOARD = Object.freeze({ color: '#5a5a5a', width: 0.05 });

/**
 * 壁の 1 区画（床の線の s0〜s1 のあいだ）の下端の 2 点。手前すぎる点があれば null。
 * @param {import('../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {number} s0  区画の手前端の弧長 [m]（奥端は s0 + STEP）
 * @param {number} x   壁の中心線からの横ずれ [m]
 * @returns {{ dz: number, p0: { sx: number, sy: number, scale: number }, p1: { sx: number, sy: number, scale: number } } | null}
 */
function wallQuad(course, eye, s0, x) {
  const c0 = toCamera(course, eye, s0, x);
  const c1 = toCamera(course, eye, s0 + STEP, x);
  const p0 = project(c0.x, c0.dz);
  const p1 = project(c1.x, c1.dz);
  if (!p0 || !p1) return null;
  return { dz: c0.dz, p0, p1 };
}

/**
 * 壁の 1 区画を塗る。下端の 2 点から WALL_HEIGHT_PX × scale 上の 2 点までの四角形と、下端の幅木の線。
 * @param {CanvasRenderingContext2D} ctx
 * @param {NonNullable<ReturnType<typeof wallQuad>>} q
 * @param {string} color
 */
function paintWall(ctx, q, color) {
  const { p0, p1 } = q;
  const top0 = p0.sy - WALL_HEIGHT_PX * p0.scale;
  const top1 = p1.sy - WALL_HEIGHT_PX * p1.scale;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.lineTo(p1.sx, top1);
  ctx.lineTo(p0.sx, top0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BASEBOARD.color;
  ctx.lineWidth = Math.max(1, BASEBOARD.width * CAMERA.lateralScale * p0.scale);
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.stroke();
}

/**
 * 1 つの帯にある壁（左は通路のときだけ、右は常に）の項目。帯の中心の位置で区間の種類を決める。
 * @param {import('../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {number} s0  帯の手前端の弧長 [m]
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
function bandWalls(course, eye, s0) {
  const walls = wallsAt(course, s0 + STEP / 2);
  /** @type {{ x: number, color: string }[]} */
  const sides = [{ x: walls.right, color: WALL_COLOR.right }];
  if (walls.left !== null) sides.unshift({ x: walls.left, color: WALL_COLOR.left });
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const items = [];
  for (const side of sides) {
    const q = wallQuad(course, eye, s0, side.x);
    if (q) items.push({ dz: q.dz, draw: (ctx) => paintWall(ctx, q, side.color) });
  }
  return items;
}

/**
 * 目の前 0.5〜40m の壁の帯を、奥から手前の順に返す。
 * 直線のホームは右の壁だけ（帯ごとに 1 つ）、通路は左右とも（帯ごとに 2 つ）。
 * 各項目の dz は帯の手前側の値。draw(ctx) で描く（描く順番は呼び出し側が決める）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function wallItems(state) {
  const eye = { s: state.player.z, x: state.player.x };
  const items = [];
  for (let k = BAND_COUNT - 1; k >= 0; k--) {
    items.push(...bandWalls(state.course, eye, eye.s + RANGE_NEAR + k * STEP));
  }
  return items;
}
