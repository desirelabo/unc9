// 人体の陰影つきの画素を作る（純粋な計算。DOM に触れない）。高さの場（ドーム）から法線を作り、
// 半ランバート・縁の光・くぼみの暗がり・足元の接地・髪・輪郭線を重ねる。絵を作るときに一度だけ走り、毎フレームの負担にならない。
// 出力は RGBA（白黒、縁は透明へ）。
import { bodyDist, legsDist } from './person-sdf.js';

/** 基準の灰色（GRAY.crowd = #8c）と輪郭の灰色（GRAY.crowdLine = #6a）。floor.js と同じ値（描画層の内部で独立に持つ） */
const BASE = 140;
const LINE = 106;
/** 光の向き（左上手前）。正規化して使う */
const LIGHT = (() => {
  const v = [-0.45, -0.55, 0.7];
  const n = Math.hypot(...v);
  return v.map((c) => c / n);
})();

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * 距離場を格子に敷く。座標は基準点（足元）を原点とし、画素の中心で測る。
 * @param {import('./person-sdf.js').Parts} parts
 * @param {{ w: number, h: number, ax: number, ay: number }} grid
 */
export function distanceField(parts, grid) {
  const { w, h, ax, ay } = grid;
  const field = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) field[j * w + i] = bodyDist(i + 0.5 - ax, j + 0.5 - ay, parts);
  }
  return field;
}

/**
 * 高さの場（ドーム状の盛り上がり）。縁で 0、内側へ depth で最大。外（Infinity を含む）は 0。
 * @param {Float32Array} field @param {number} depth
 */
function heightOf(field, depth) {
  return field.map((d) => {
    const t = clamp(-d / depth, 0, 1);
    return depth * Math.sqrt(1 - (1 - t) * (1 - t));
  });
}

/**
 * 箱ぼかしを 1 方向に 1 回かける（窓の和をずらして更新するので、半径によらず画素数に比例する）。端は端の値で伸ばす。
 * @param {Float32Array} src @param {{ w: number, h: number }} dim @param {number} r 半径 [px] @param {boolean} horizontal
 */
function blurPass(src, dim, r, horizontal) {
  const { w, h } = dim;
  const out = new Float32Array(w * h);
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const norm = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const at = (/** @type {number} */ a) =>
      src[horizontal ? l * w + clamp(a, 0, len - 1) : clamp(a, 0, len - 1) * w + l];
    let sum = 0;
    for (let o = -r; o <= r; o++) sum += at(o);
    for (let a = 0; a < len; a++) {
      out[horizontal ? l * w + a : a * w + l] = sum * norm;
      sum += at(a + r + 1) - at(a - r);
    }
  }
  return out;
}

/**
 * 箱ぼかし（横→縦→横→縦の 4 回で、ほぼ釣り鐘形）
 * @param {Float32Array} src @param {{ w: number, h: number }} dim @param {number} r 半径 [px]
 */
export const boxBlur = (src, dim, r) =>
  [true, false, true, false].reduce((cur, horizontal) => blurPass(cur, dim, r, horizontal), src);

/**
 * 髪の度合い（0〜1）。頭の楕円の内側で、生え際（low：頭の中心からの縦の位置を半径で割った値）より上が髪。
 * @param {{ cx: number, cy: number, rx: number, ry: number, turn: number }} head（turn：顔が見える向きの度合い。左頬のほうの髪が薄れる）
 * @param {number} low 生え際（−1 頭頂〜1 あご）
 * @param {number} x @param {number} y
 */
function hairAt(head, low, x, y) {
  const nx = (x - head.cx) / head.rx;
  const ny = (y - head.cy) / head.ry;
  if (nx * nx + ny * ny > 1.1) return 0;
  const hair = clamp((low - ny) / 0.25 + 0.5, 0, 1);
  return hair * (1 - head.turn * 0.85 * clamp((-nx - 0.1) / 0.5, 0, 1)); // 振り返ると左の頬が見える
}

/**
 * 画素の灰色（0〜255）。n は表面の法線（長さ 1、z が手前）、d は縁からの距離（内が負）、cavity はくぼみの深さ（0〜1）、hair は髪の度合い。
 * @param {{ d: number, nx: number, ny: number, nz: number, cavity: number, hair: number }} px
 * @param {{ H: number, y: number, lw: number, hem: number, leg: boolean, tone: number }} ctx H：総身長 [px]、y：足元からの縦位置（上が負）、lw：輪郭の太さ [px]、hem：上着の裾の y、leg：脚（ズボン）の画素か、tone：服の明るさの倍率
 */
function grayAt(px, ctx) {
  const half = 0.5 + 0.5 * (px.nx * LIGHT[0] + px.ny * LIGHT[1] + px.nz * LIGHT[2]);
  const up = clamp((-ctx.y / ctx.H - 0.05) / 0.9, 0, 1); // 上ほど明るい（天井光）
  const rim = clamp(-px.ny, 0, 1) * (1 - px.nz) ** 1.5 * 70;
  const ao = (0.78 + 0.22 * clamp(-ctx.y / ctx.H / 0.1, 0, 1)) * (1 - 0.45 * px.cavity); // 足元の接地とくぼみの暗がり
  const trousers = ctx.leg ? clamp((ctx.y - ctx.hem + 1.5) / 3, 0, 1) : 0; // 裾より下はズボン（上着より暗い）
  const hemShade =
    1 - (ctx.leg ? 0.18 : 0) * Math.exp(-(((ctx.y - ctx.hem - 0.01 * ctx.H) / (0.02 * ctx.H)) ** 2)); // 裾のすぐ下の影
  const lit =
    (BASE * (0.3 + 1.15 * half) * (0.8 + 0.34 * up) * ao + rim) *
    (1 - 0.3 * px.hair) *
    (1 - 0.22 * trousers) *
    hemShade *
    (1 + (ctx.tone - 1) * (1 - px.hair)); // 服の明るさ（髪には掛けない）
  const line = clamp((px.d + ctx.lw * 0.7) / (ctx.lw * 0.4), 0, 1);
  return clamp(lit + (LINE - lit) * line * 0.9, 0, 255);
}

/**
 * 陰影つきの RGBA 画素列。縁は 1px の範囲で滑らかに透明へ。
 * @param {import('./person-sdf.js').Parts} parts
 * @param {{ w: number, h: number, ax: number, ay: number }} grid
 * @param {{ H: number, lw: number, hairLow: number, tone: { coat: number, trousers: number } }} look hairLow：髪の生え際（hairAt の low）、tone：服の明るさの倍率
 */
export function shadePerson(parts, grid, look) {
  const { w, h, ax, ay } = grid;
  const field = distanceField(parts, grid);
  const dome = heightOf(field, 0.09 * look.H);
  const z = boxBlur(dome, grid, Math.max(1, Math.round(0.012 * look.H)));
  const zWide = boxBlur(dome, grid, Math.max(2, Math.round(0.045 * look.H)));
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (/** @type {number} */ i, /** @type {number} */ j) =>
    z[clamp(j, 0, h - 1) * w + clamp(i, 0, w - 1)];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = field[j * w + i];
      const a = clamp(0.5 - d, 0, 1);
      if (a <= 0) continue;
      const zx = (at(i + 1, j) - at(i - 1, j)) / 2;
      const zy = (at(i, j + 1) - at(i, j - 1)) / 2;
      const nl = Math.hypot(zx, zy, 1);
      const cavity = clamp((zWide[j * w + i] - z[j * w + i]) / (0.03 * look.H), 0, 1);
      const hair = hairAt(parts.head, look.hairLow, i + 0.5 - ax, j + 0.5 - ay);
      const px = { d, nx: -zx / nl, ny: -zy / nl, nz: 1 / nl, cavity, hair };
      const leg = legsDist(i + 0.5 - ax, j + 0.5 - ay, parts) < 1;
      const v = grayAt(px, {
        H: look.H,
        y: j + 0.5 - ay,
        lw: look.lw,
        hem: parts.hemY,
        leg,
        tone: leg && j + 0.5 - ay > parts.hemY - 1.5 ? look.tone.trousers : look.tone.coat,
      });
      out.set([v, v, v, a * 255], (j * w + i) * 4);
    }
  }
  return out;
}
