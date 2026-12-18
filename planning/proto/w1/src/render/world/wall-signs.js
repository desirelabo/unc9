// 通路の右の壁に掛ける案内板（素数の紋章）。板の中に、素数 p の頂点を q 飛ばしで結んだ一筆書きの星形 {p/q} を描く。
// 約 15m おきに掛かり、seed で星形が変わる。文字は書かない（実在の駅名・鉄道会社の意匠を使わない）。
// 描画だけ。状態は読むだけ。板と星は白黒（暗い灰色の板に明るい灰色の線）。
// 描く順番は scene.js が決める（壁と人の列の後。壁の帯に隠れないように）。項目の形は walls.js の wallItems と同じ { dz, draw }。
import { PERSON_BODY } from '../../core/constants.js';
import { toCamera, wallsAt } from '../../core/course.js';
import { project } from '../../core/perspective.js';

/** 遊ぶたびに seed で選ぶ星形。p は素数、q は 1 < q < p/2 で p と互いに素 */
const STARS = Object.freeze([
  { p: 5, q: 2 },
  { p: 7, q: 3 },
  { p: 11, q: 4 },
  { p: 13, q: 5 },
]);

/** 板の間隔 [m]、板の位置の余り（s ≡ PHASE mod SPACING）、目の前から描く範囲 [m] */
const SPACING = 15;
const PHASE = 7;
const NEAR = 2;
const FAR = 30;

/** 板の大きさ [m]（正方形）と、床からの高さの範囲 [m] */
const BOARD = Object.freeze({ size: 1.2, low: 1.4, high: 2.6 });

/** 板の四隅（壁の中心線に沿う距離のずれ [m]、床からの高さ [m]）。左下・右下・右上・左上の順 */
const CORNERS = Object.freeze([
  [-BOARD.size / 2, BOARD.low],
  [BOARD.size / 2, BOARD.low],
  [BOARD.size / 2, BOARD.high],
  [-BOARD.size / 2, BOARD.high],
]);

/** 板の色（グレースケール）：本体は暗い灰色、縁は細い明るい灰色、星は明るい灰色 */
const COLOR = Object.freeze({ board: '#4a4a4a', edge: '#8a8a8a', star: '#e6e6e6' });

/** 星の外接円の半径（板の幅・高さに対する比）と、線の太さ（板の幅に対する比） */
const STAR_RADIUS = 0.36;
const STAR_STROKE = 0.04;

/** 人の背丈（PERSON_BODY.height px）が 1.7m に当たる縮尺。床からの高さ [m] を画面の px にするのに使う */
const PERSON_HEIGHT_M = 1.7;

/**
 * seed から星形を 1 つ選ぶ（純粋関数）。同じ seed なら同じ星形。
 * @param {number} seed
 * @returns {{ p: number, q: number }}
 */
export function starFor(seed) {
  const n = STARS.length;
  return STARS[((Math.floor(seed) % n) + n) % n];
}

/**
 * 星形 {p/q} の頂点の列（一筆書き）。p 個の頂点を、q 飛ばしで順に結んで p+1 点目で最初に戻る。
 * 最初の点は上向きの頂点（中心より上）。画面の y は下向きが正。
 * @param {number} p  頂点の数（素数）
 * @param {number} q  飛ばす数
 * @param {{ x: number, y: number }} c 中心
 * @param {number} r  外接円の半径
 * @returns {{ x: number, y: number }[]}  p+1 点（最初と最後は同じ点）
 */
export function starPoints(p, q, c, r) {
  const pts = [];
  for (let k = 0; k <= p; k++) {
    const i = (k * q) % p;
    const a = -Math.PI / 2 + (2 * Math.PI * i) / p;
    pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  }
  return pts;
}

/**
 * 壁の中心線からの距離 x・弧長 s・床からの高さ h [m] の点を、画面に投影する。
 * 高さは人の背丈の縮尺（PERSON_BODY.height px が 1.7m）で、床の点から上へずらす。手前すぎる点は null。
 * @param {{ course: import('../../core/types.js').Course, eye: { s: number, x: number } }} view  コースと目
 * @param {number} s
 * @param {number} x
 * @param {number} h
 * @returns {{ sx: number, sy: number, scale: number } | null}
 */
function pointAt(view, s, x, h) {
  const c = toCamera(view.course, view.eye, s, x);
  const p = project(c.x, c.dz);
  if (!p) return null;
  return { sx: p.sx, sy: p.sy - ((h * PERSON_BODY.height) / PERSON_HEIGHT_M) * p.scale, scale: p.scale };
}

/**
 * 板の描く順番に使う dz：板の位置 s より 1.1m 手前（板の左端 s − 0.6 から、壁の帯の最大幅 0.5m 手前）の壁の点の dz に、+0.01。
 * 理由：壁の帯は手前端の dz で並ぶ。板と重なる帯の手前端は s − 1.1 より後（s − 0.6 までに始まるもの）なので、
 * どの帯も板より先に描かれ、板を覆わない。板の後に描かれるのは、板より奥（dz が大きい）の物だけになる。
 * 代償：板より 0.5m 手前の人の dz は、この値より大きい（奥にいる）ので、人が先に描かれ、板に覆われる。
 *   人と板の描き順を両立させることはできない（帯の条件と人の条件が逆向きになるため）。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {number} s  板の中心の弧長 [m]
 * @returns {number}
 */
function drawOrderDz(state, s) {
  const eye = { s: state.player.z, x: state.player.x };
  const x = wallsAt(state.course, s).right;
  return toCamera(state.course, eye, s - 1.1, x).dz + 0.01;
}

/**
 * 弧長 s の位置の板（右の壁に貼る）。奥行きが範囲外、または四隅のどれかが手前すぎるなら null。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {number} s
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void } | null}
 */
function boardAt(state, s) {
  const eye = { s: state.player.z, x: state.player.x };
  const x = wallsAt(state.course, s).right;
  const center = toCamera(state.course, eye, s, x);
  if (center.dz < NEAR || center.dz > FAR) return null;
  const view = { course: state.course, eye };
  const pts = CORNERS.map(([ds, h]) => pointAt(view, s + ds, x, h));
  if (pts.some((p) => p === null)) return null;
  const corners = /** @type {{ sx: number, sy: number, scale: number }[]} */ (pts);
  const star = starFor(state.seed);
  return { dz: drawOrderDz(state, s), draw: (ctx) => paintBoard(ctx, corners, star) };
}

/**
 * 板と星を描く。板は四隅の台形（横の縮みは四隅の幅の平均で近似）、星はその中心と大きさに合わせて描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ sx: number, sy: number }[]} corners  左下・右下・右上・左上
 * @param {{ p: number, q: number }} star
 */
function paintBoard(ctx, corners, star) {
  const [bl, br, tr, tl] = corners;
  const w = (br.sx - bl.sx + (tr.sx - tl.sx)) / 2;
  const h = (bl.sy - tl.sy + (br.sy - tr.sy)) / 2;
  const cx = (bl.sx + br.sx + tr.sx + tl.sx) / 4;
  const cy = (bl.sy + br.sy + tr.sy + tl.sy) / 4;
  ctx.beginPath();
  ctx.moveTo(bl.sx, bl.sy);
  ctx.lineTo(br.sx, br.sy);
  ctx.lineTo(tr.sx, tr.sy);
  ctx.lineTo(tl.sx, tl.sy);
  ctx.closePath();
  ctx.fillStyle = COLOR.board;
  ctx.fill();
  ctx.strokeStyle = COLOR.edge;
  ctx.lineWidth = Math.max(1, 0.02 * w);
  ctx.stroke();
  paintStar(ctx, { cx, cy, w, h }, star);
}

/**
 * 星形を一筆書きの線で描く。板の中心（cx, cy）と大きさ（w, h）に合わせ、縦横の比は板の比に従う。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ cx: number, cy: number, w: number, h: number }} box
 * @param {{ p: number, q: number }} star
 */
function paintStar(ctx, box, star) {
  const pts = starPoints(star.p, star.q, { x: 0, y: 0 }, 1);
  ctx.beginPath();
  pts.forEach((pt, i) => {
    const sx = box.cx + pt.x * STAR_RADIUS * box.w;
    const sy = box.cy + pt.y * STAR_RADIUS * box.h;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.strokeStyle = COLOR.star;
  ctx.lineWidth = Math.max(0.5, STAR_STROKE * box.w);
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 他の絵に丸い角が残らないよう、既定の角に戻す
  ctx.lineJoin = 'miter';
}

/**
 * 目の前 2〜30m の、15m おき（s ≡ 7 mod 15）の右の壁の板の項目。
 * 各項目の dz は板の中心の奥行き。draw(ctx) で描く（描く順番は scene.js が決める）。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function signItems(state) {
  const eye = state.player.z;
  const first = PHASE + SPACING * Math.ceil((eye + NEAR - PHASE) / SPACING);
  const items = [];
  for (let s = first; s <= eye + FAR + 1e-9; s += SPACING) {
    const board = boardAt(state, s);
    if (board) items.push(board);
  }
  return items;
}
