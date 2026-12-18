// 立った壁（左右の壁）を、目の前の帯ごとに描く準備をする（描画だけ。状態は読むだけ）。
// 壁は床の線（下端）から WALL_HEIGHT_PX 上まで立つ四角形。帯は中心線に沿って s を 0.5m 刻みに分けたもの。
// 曲がりの近く（目の前 8m まで、曲がる区間にかかる帯）は 0.25m 刻みに細かくする。
// 描く順番（人と混ぜて奥から）は scene.js が行う（別タスク T44）。ここでは帯ごとの項目（dz と描き方）を返すだけ。
import { CAMERA, WALL_HEIGHT_PX } from '../../core/constants.js';
import { isStraightSpan, toCamera, wallsAt, zoneAt } from '../../core/course.js';
import { OPENING, openingCenters } from '../../core/crossers-sim.js';
import { project } from '../../core/perspective.js';
import { paintOpeningShapes, sideOpeningShapes } from './side-opening.js';
import { noiseTile, noiseVisibleAlpha, POINT_M } from './wall-noise.js';

/** 帯の幅 [m]、曲がりの近くの細かい帯の幅 [m]、細かくする範囲（目の前から）[m] */
const STEP = 0.5;
const FINE_STEP = 0.25;
const FINE_RANGE = 8;
/** 目の前から描く範囲 [m]（0.5〜40m） */
const RANGE_NEAR = 0.5;
const RANGE_FAR = 40;

/** 壁の色（グレースケール）。左壁と右壁で少しだけ明るさを変える */
const WALL_COLOR = Object.freeze({ left: '#9c9c9c', right: '#a8a8a8' });
/** 幅木（壁と床の境の暗い線）の色と太さ [m]（画面では横の縮尺で太さを決める） */
const BASEBOARD = Object.freeze({ color: '#5a5a5a', width: 0.05 });
/**
 * 各帯の奥端を、さらに奥へ OVERLAP [m] 延ばして隣の帯と重ねる。
 * 継ぎ目は 2 つの四角形の縁が画面上で接するところに出るので、重ねれば縁が隣の帯の内側に入って消える。
 * 同じ色で塗るので、重なっても見た目は変わらない。縁なぞりの stroke より描画の負担が軽い。
 */
const OVERLAP = 0.02;
/** 壁の模様（wall-noise.js）の 1m あたりの解像度 [px/m]、貼る四角形の余白 [px] */
const TILE_PX_PER_M = 260;
/** これより近い帯には模様を描かない [m]（画面の端で大きく引き伸ばされ、描画が重いため。fps の基準のため） */
const NEAR_CUT = 0.8;
const PATTERN_PAD = 4;

/**
 * 弧長 s から始まる帯の幅 [m]。曲がる区間にかかり、目の前 FINE_RANGE m までなら細かく、それ以外は STEP。
 * @param {import('../../core/types.js').Course} course
 * @param {number} eyeS  目の弧長 [m]
 * @param {number} s     帯の手前端の弧長 [m]
 * @returns {number}
 */
function stepAt(course, eyeS, s) {
  const curved = !isStraightSpan(course, s, s + STEP);
  return curved && s - eyeS < FINE_RANGE ? FINE_STEP : STEP;
}

/**
 * 目の前 from〜to [m] を区切る弧長の列。曲がりの近くは 0.25m、それ以外は 0.5m で区切る。
 * 床の端（course-floor.js）と壁の帯（ここ）が同じ区切りを使うので、曲がりで線と面がずれない。
 * @param {import('../../core/types.js').Course} course
 * @param {number} eyeS  目の弧長 [m]
 * @param {number} from  目の前からの始まり [m]
 * @param {number} to    目の前からの終わり [m]（末尾の区切りはこの位置）
 * @returns {number[]}  区切りの弧長の列（昇順。先頭は eyeS + from、末尾は eyeS + to）
 */
export function cutsFrom(course, eyeS, from, to) {
  const cuts = [];
  for (let d = from; d < to - 1e-9; d += stepAt(course, eyeS, eyeS + d)) cuts.push(eyeS + d);
  cuts.push(eyeS + to);
  return cuts;
}

/**
 * 壁の口（横道）を描く。奥行きは弧長で、壁の x 位置に合わせてカメラ座標へ直し、透視投影で画面へ出す。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {{ wallX: number, z0: number }} at  壁の x と、口の手前端の弧長
 */
function paintOpening(ctx, course, eye, at) {
  const project3D = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    const c = toCamera(course, eye, z, x);
    const q = project(c.x, Math.max(c.dz, CAMERA.near)) ?? { sx: 195, sy: CAMERA.horizonY, scale: 0 };
    return { x: q.sx, y: q.sy - y * CAMERA.lateralScale * q.scale };
  };
  const opening = { ...at, z1: at.z0 + OPENING.width, height: OPENING.height };
  paintOpeningShapes(ctx, sideOpeningShapes(opening, project3D));
}

/**
 * 壁の 1 区画（床の線の s0〜s1 のあいだ）の下端の 2 点。手前すぎる点があれば null。
 * @param {import('../../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {{ s0: number, s1: number }} span  区画の手前端と奥端の弧長 [m]
 * @param {number} x   壁の中心線からの横ずれ [m]
 * @returns {{ dz: number, m: number, p0: { sx: number, sy: number, scale: number }, p1: { sx: number, sy: number, scale: number } } | null}
 */
function wallQuad(course, eye, span, x) {
  const c0 = toCamera(course, eye, span.s0, x);
  const c1 = toCamera(course, eye, span.s1 + OVERLAP, x);
  const p0 = project(c0.x, c0.dz);
  const p1 = project(c1.x, c1.dz);
  if (!p0 || !p1) return null;
  return { dz: c0.dz, p0, p1, m: span.s1 + OVERLAP - span.s0 };
}

/**
 * 壁の 1 区画を塗る。下端の 2 点から WALL_HEIGHT_PX × scale 上の 2 点までの四角形と、下端の幅木の線。
 * 四角形は奥へ OVERLAP だけ延ばして隣の区画と重ねる（継ぎ目を消す）。幅木は端が丸く、隣とつながって見える。
 * @param {CanvasRenderingContext2D} ctx
 * @param {NonNullable<ReturnType<typeof wallQuad>>} q
 * @param {string} color
 */
function paintWall(ctx, q, color) {
  const { p0, p1 } = q;
  ctx.fillStyle = color;
  tracePath(ctx, p0, p1);
  ctx.fill();
  paintNoise(ctx, q);
  ctx.strokeStyle = BASEBOARD.color;
  ctx.lineWidth = Math.max(1, BASEBOARD.width * CAMERA.lateralScale * p0.scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.stroke();
  // 他の絵に丸い端が残らないよう、既定の端と角に戻す
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}

/**
 * 壁の帯の四角形（下端の 2 点から、壁の高さ WALL_HEIGHT_PX × scale 上の 2 点まで）の道筋を作る。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ sx: number, sy: number, scale: number }} p0  手前の下端
 * @param {{ sx: number, sy: number, scale: number }} p1  奥の下端
 */
function tracePath(ctx, p0, p1) {
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.lineTo(p1.sx, p1.sy - WALL_HEIGHT_PX * p1.scale);
  ctx.lineTo(p0.sx, p0.sy - WALL_HEIGHT_PX * p0.scale);
  ctx.closePath();
}

/**
 * 壁の帯に素数の模様を重ねる。帯の四角形で clip し、模様の 1 枚（1.05m 四方）を、帯の手前の下端を原点とするアフィンで貼る。
 * 横は下端の 2 隅の画面の向き（1m あたりの長さ L）、縦は同じ L（模様が画面で正方形に見えるよう。推測）。
 * 点 1 つの画面の幅が 4px 未満、または 30m より遠い帯は何もしない（wall-noise.js の係数が 0）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {NonNullable<ReturnType<typeof wallQuad>>} q
 */
function paintNoise(ctx, q) {
  if (q.dz < NEAR_CUT) return;
  const { p0, p1, m } = q;
  const ux = (p1.sx - p0.sx) / m;
  const uy = (p1.sy - p0.sy) / m;
  const L = Math.hypot(ux, uy);
  const alpha = noiseVisibleAlpha(q.dz, POINT_M * L);
  if (alpha <= 0) return;
  const k = TILE_PX_PER_M;
  const up = (WALL_HEIGHT_PX * p0.scale * k) / L;
  ctx.save();
  tracePath(ctx, p0, p1);
  ctx.clip();
  // 模様の px → 画面：横は (ux, uy) / k、縦は (0, L) / k。原点は帯の下端の手前
  ctx.setTransform(ux / k, uy / k, 0, L / k, p0.sx, p0.sy);
  ctx.fillStyle = /** @type {CanvasPattern} */ (ctx.createPattern(noiseTile(k), 'repeat'));
  ctx.globalAlpha = alpha;
  ctx.fillRect(-PATTERN_PAD, -up - PATTERN_PAD, m * k + 2 * PATTERN_PAD, up + 2 * PATTERN_PAD);
  ctx.restore();
}

/**
 * 1 つの帯にある壁（左は通路のときだけ、右は常に）の項目。帯の中心の位置で区間の種類を決める。
 * @param {import('../../core/types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {{ s0: number, s1: number }} span  帯の手前端・奥端の弧長 [m]
 * @param {{ left: number[], right: number[] }} openings  口の手前端の弧長（左右の壁ごと）
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
function bandWalls(course, eye, span, openings) {
  const { s0, s1 } = span;
  const walls = wallsAt(course, (s0 + s1) / 2);
  /** @type {{ x: number, color: string, z0s: number[] }[]} */
  const sides = [{ x: walls.right, color: WALL_COLOR.right, z0s: openings.right }];
  if (walls.left !== null) sides.unshift({ x: walls.left, color: WALL_COLOR.left, z0s: openings.left });
  const inCorridor = zoneAt(course, (s0 + s1) / 2) === 'corridor';
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const items = [];
  for (const side of sides) {
    const q = wallQuad(course, eye, { s0, s1 }, side.x);
    if (!q) continue;
    // 口は手前端がこの帯にあるときに重ねる（手前の帯は口の外なので塗りつぶさない）
    const here = inCorridor ? side.z0s.filter((z0) => z0 >= s0 && z0 < s1) : [];
    const draw = (/** @type {CanvasRenderingContext2D} */ ctx) => {
      paintWall(ctx, q, side.color);
      for (const z0 of here) paintOpening(ctx, course, eye, { wallX: side.x, z0 });
    };
    items.push({ dz: q.dz, draw });
  }
  return items;
}

/**
 * 目の前 0.5〜40m の壁の帯を、奥から手前の順に返す。
 * 直線のホームは右の壁だけ（帯ごとに 1 つ）、通路は左右とも（帯ごとに 2 つ）。
 * 曲がりの近くの帯は細かく（0.25m）、直線と遠くは 0.5m。
 * 各項目の dz は帯の手前側の値。draw(ctx) で描く（描く順番は呼び出し側が決める）。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function wallItems(state) {
  const eye = { s: state.player.z, x: state.player.x };
  const cuts = cutsFrom(state.course, eye.s, RANGE_NEAR, RANGE_FAR);
  const far = cuts[cuts.length - 1];
  const z0sOf = (/** @type {-1 | 1} */ side) =>
    openingCenters(state.seed, side, far + OPENING.width).map((z) => z - OPENING.width / 2);
  const openings = { left: z0sOf(-1), right: z0sOf(1) };
  const items = [];
  for (let i = cuts.length - 2; i >= 0; i--) {
    items.push(...bandWalls(state.course, eye, { s0: cuts[i], s1: cuts[i + 1] }, openings));
  }
  return items;
}
