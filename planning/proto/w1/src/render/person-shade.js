// 人体の陰影つきの画素を作る（純粋な計算。DOM に触れない）。SDF の勾配から法線を作り、半ランバート・縁の光・足元の暗がり・輪郭線を重ねる。
// 絵を作るときに一度だけ走り、毎フレームの負担にならない。出力は RGBA（透過あり、白黒）。
import { bodyDist } from './person-sdf.js';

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
function distanceField(parts, grid) {
  const { w, h, ax, ay } = grid;
  const field = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) field[j * w + i] = bodyDist(i + 0.5 - ax, j + 0.5 - ay, parts);
  }
  return field;
}

/**
 * 高さの場（ドーム状の盛り上がり）。縁で 0、内側へ depth で最大。
 * 管の中心（距離場の稜線）で法線が不連続にならないよう、あとでぼかして使う。
 * @param {Float32Array} field @param {number} depth
 */
function heightOf(field, depth) {
  return field.map((d) => {
    const t = clamp(-d / depth, 0, 1);
    return depth * Math.sqrt(1 - (1 - t) * (1 - t));
  });
}

/**
 * 1 本の線上の窓平均（端は端の値で伸ばす）。idx(a) は線上の位置 a の配列の添字。
 * @param {Float32Array} src @param {(a: number) => number} idx @param {{ a: number, len: number, r: number }} win
 */
function windowMean(src, idx, win) {
  let sum = 0;
  for (let o = -win.r; o <= win.r; o++) sum += src[idx(clamp(win.a + o, 0, win.len - 1))];
  return sum / (2 * win.r + 1);
}

/**
 * 箱ぼかしを 1 方向に 1 回かける。
 * @param {Float32Array} src @param {{ w: number, h: number }} dim @param {number} r 半径 [px] @param {boolean} horizontal
 */
function blurPass(src, dim, r, horizontal) {
  const { w, h } = dim;
  const out = new Float32Array(w * h);
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  for (let l = 0; l < lines; l++) {
    const idx = (/** @type {number} */ a) => (horizontal ? l * w + a : a * w + l);
    for (let a = 0; a < len; a++) out[idx(a)] = windowMean(src, idx, { a, len, r });
  }
  return out;
}

/**
 * 箱ぼかし（横→縦→横→縦の 4 回）
 * @param {Float32Array} src @param {{ w: number, h: number }} dim @param {number} r 半径 [px]
 */
const boxBlur = (src, dim, r) =>
  [true, false, true, false].reduce((cur, horizontal) => blurPass(cur, dim, r, horizontal), src);

/**
 * 画素の灰色（0〜255）。n は表面の法線（長さ 1、z が手前）、d は縁からの距離（内が負）。
 * @param {{ d: number, nx: number, ny: number, nz: number }} px
 * @param {{ H: number, y: number, lw: number }} ctx H：総身長 [px]、y：足元からの縦位置（上が負）、lw：輪郭の太さ [px]
 */
function grayAt(px, ctx) {
  const half = 0.5 + 0.5 * (px.nx * LIGHT[0] + px.ny * LIGHT[1] + px.nz * LIGHT[2]);
  const up = clamp((-ctx.y / ctx.H - 0.05) / 0.9, 0, 1); // 上ほど明るい（天井光）
  const rim = clamp(-px.ny, 0, 1) * (1 - px.nz) ** 1.5 * 70;
  const ao = 0.78 + 0.22 * clamp(-ctx.y / ctx.H / 0.1, 0, 1); // 足元の接地の暗がり
  const lit = BASE * (0.3 + 1.15 * half) * (0.8 + 0.34 * up) * ao + rim;
  const line = clamp((px.d + ctx.lw * 0.7) / (ctx.lw * 0.4), 0, 1);
  return clamp(lit + (LINE - lit) * line * 0.9, 0, 255);
}

/**
 * 陰影つきの RGBA 画素列。縁は 1px の範囲で滑らかに透明へ。
 * @param {import('./person-sdf.js').Parts} parts
 * @param {{ w: number, h: number, ax: number, ay: number }} grid
 * @param {{ H: number, lw: number }} look
 */
export function shadePerson(parts, grid, look) {
  const { w, h, ay } = grid;
  const field = distanceField(parts, grid);
  const z = boxBlur(heightOf(field, 0.09 * look.H), grid, Math.max(1, Math.round(0.012 * look.H)));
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
      const v = grayAt(
        { d, nx: -zx / nl, ny: -zy / nl, nz: 1 / nl },
        { H: look.H, y: j + 0.5 - ay, lw: look.lw },
      );
      out.set([v, v, v, a * 255], (j * w + i) * 4);
    }
  }
  return out;
}
