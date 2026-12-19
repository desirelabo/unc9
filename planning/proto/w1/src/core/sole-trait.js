// 靴底の圧力の分布と、そのラウンドの靴の手がかり（かたより・キズ）。純粋関数。自分の靴も犯人の足跡も、同じ手がかりを持つ。
// 靴底の座標：幅 約 0.65・長さ 約 1.7、原点は中心、右足の外側が +x、つま先が -y。値は試作 docs/sole-mock-w1 で決めたもの。
import { hash01 } from './rand.js';

/** キズ（かかと・前足部の斜めの線）の候補 [x1, y1, x2, y2]。幅は SCRATCH_W。圧が強い所を通るので、丸の小さい筋として読める */
const SCRATCHES = Object.freeze([
  [-0.14, 0.5, 0.16, 0.8],
  [0.16, 0.5, -0.14, 0.8],
  [-0.22, -0.28, 0.22, -0.5],
  [0.2, -0.3, -0.2, -0.55],
]);
const SCRATCH_W = 0.045;

/**
 * 圧力の山：[x, y, 横の広がり, 縦の広がり, 強さ, 外側に体重が乗るときの倍率, 内側のときの倍率]。
 * 並びは 親指・指 4 本・第 1〜5 中足骨頭・外側の帯・かかと・かかとの内側。土踏まず（内側の中ほど）は無圧。
 */
const SPOTS = [
  [-0.17, -0.74, 0.06, 0.07, 0.3, 0.5, 1.3],
  [-0.05, -0.77, 0.038, 0.04, 0.15, 1, 1],
  [0.04, -0.74, 0.036, 0.038, 0.12, 1, 1],
  [0.12, -0.69, 0.034, 0.036, 0.1, 1.4, 0.6],
  [0.2, -0.6, 0.032, 0.034, 0.08, 1.8, 0.4],
  [-0.2, -0.4, 0.06, 0.07, 0.7, 0.55, 1.35],
  [-0.1, -0.45, 0.05, 0.06, 0.85, 0.8, 1.1],
  [0.0, -0.44, 0.05, 0.06, 0.8, 1, 1],
  [0.09, -0.4, 0.05, 0.06, 0.65, 1.2, 0.8],
  [0.19, -0.33, 0.05, 0.06, 0.5, 1.6, 0.5],
  [0.2, 0.08, 0.05, 0.17, 0.45, 1.8, 0.4],
  [0.04, 0.62, 0.12, 0.14, 0.75, 1.3, 0.9],
  [-0.06, 0.56, 0.07, 0.09, 0.4, 0.5, 1.5],
];
/** かかとのすり減り [x, y, 横, 縦, 強さ]（x は外側に体重が乗るときの位置。内側なら反転） */
const WEAR = [0.13, 0.66, 0.09, 0.1, 1];

/**
 * そのラウンドの靴の手がかり
 * @typedef {object} SoleTrait
 * @property {1 | -1} bias  体重の乗る側（1＝外側、-1＝内側）
 * @property {number} scratch  キズの種類（SCRATCHES の添字）
 */

/**
 * ラウンドの種から手がかりを決める（同じ種なら同じ。自分の靴と犯人の足跡で共通）
 * @param {number} seed
 * @returns {SoleTrait}
 */
export function traitOf(seed) {
  return {
    bias: hash01(3, seed, 1) < 0.5 ? 1 : -1,
    scratch: Math.floor(hash01(5, seed, 2) * SCRATCHES.length),
  };
}

/** 山（[cx, cy, sx, sy, …]）の (x, y) での高さ 0〜1 @param {number} x @param {number} y @param {readonly number[]} g */
const gauss = (x, y, [cx, cy, sx, sy]) =>
  Math.exp(-((x - cx) ** 2 / (2 * sx * sx) + (y - cy) ** 2 / (2 * sy * sy)));

/** 点から線分までの距離 @param {number} x @param {number} y @param {readonly number[]} s */
function distToSegment(x, y, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

/**
 * キズの上は 0（接地しない）、離れるほど 1 に戻る
 * @param {number} x @param {number} y @param {SoleTrait} trait
 */
export function scratchFactor(x, y, trait) {
  return Math.min(1, Math.max(0, (distToSegment(x, y, SCRATCHES[trait.scratch]) - SCRATCH_W) / SCRATCH_W));
}

/**
 * (x, y) の圧力（0〜1、接地中の姿勢）。山の和に、かたより（足全体の傾きとかかとのすり減り）、キズ、細かいむらを掛ける
 * @param {number} x @param {number} y @param {SoleTrait} trait
 */
export function pressureAt(x, y, trait) {
  const out = trait.bias > 0;
  let p = 0;
  for (const spot of SPOTS) p += Math.min(1.1, spot[4] * spot[out ? 5 : 6]) * gauss(x, y, spot);
  p *= 1 + WEAR[4] * gauss(x, y, [trait.bias * WEAR[0], ...WEAR.slice(1)]);
  p *= 1 + 0.75 * Math.tanh((trait.bias * (x - 0.02)) / 0.1);
  p *= scratchFactor(x, y, trait);
  return Math.min(1, p * (0.93 + 0.14 * hash01(x * 9.1, y * 7.7, 1)));
}
