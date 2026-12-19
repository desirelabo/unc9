// 人体の符号付き距離場（SDF、純粋な計算。DOM に触れない）。球・カプセル・楕円を滑らかな最小値で結ぶ（H1）。
// 距離は外が正・内が負で、単位は px（絵の座標）。

/** @typedef {{ t: 'c', ax: number, ay: number, bx: number, by: number, ra: number, rb: number }} Capsule */
/** @typedef {{ t: 'e', cx: number, cy: number, rx: number, ry: number }} Ellipse */
/** @typedef {Capsule | Ellipse} Prim */
/** @typedef {{ trunk: Prim[], legs: Prim[], arms: Prim[], k: { trunk: number, legs: number, arms: number, join: number } }} Parts */

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 太さが変わる線分（カプセル）までの距離 @param {number} x @param {number} y @param {Capsule} c */
function capsuleDist(x, y, c) {
  const dx = c.bx - c.ax;
  const dy = c.by - c.ay;
  const t = clamp(((x - c.ax) * dx + (y - c.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(c.ax + dx * t - x, c.ay + dy * t - y) - (c.ra + (c.rb - c.ra) * t);
}

/**
 * 楕円までの近似距離（縁で 0、縁の近くでほぼ正確な距離）。k0(k0-1)/k1 の近似で、短い半径を単位にした近似より勾配がなめらか。
 * @param {number} x @param {number} y @param {Ellipse} e
 */
function ellipseDist(x, y, e) {
  const px = (x - e.cx) / e.rx;
  const py = (y - e.cy) / e.ry;
  const k0 = Math.hypot(px, py);
  const k1 = Math.hypot(px / e.rx, py / e.ry);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(e.rx, e.ry);
}

/** @param {number} x @param {number} y @param {Prim} pr */
const primDist = (x, y, pr) => (pr.t === 'c' ? capsuleDist(x, y, pr) : ellipseDist(x, y, pr));

/**
 * 2 つの距離を滑らかに結ぶ（多項式の滑らかな最小値）。k が大きいほど付け根がなだらか。
 * @param {number} a @param {number} b @param {number} k
 */
export function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

/** 部品の列を滑らかに結んだ距離 @param {number} x @param {number} y @param {Prim[]} list @param {number} k */
function fold(x, y, list, k) {
  let d = Infinity;
  for (const pr of list) d = smin(d, primDist(x, y, pr), k);
  return d;
}

/**
 * 人体全体の距離。胴（頭・首・肩・胸・腰・骨盤）と脚は付け根をなだらかに、腕は胴と細い隙間を残して結ぶ。
 * @param {number} x @param {number} y @param {Parts} parts
 */
export function bodyDist(x, y, parts) {
  const { k } = parts;
  const trunk = fold(x, y, parts.trunk, k.trunk);
  const legs = fold(x, y, parts.legs, k.legs);
  const arms = fold(x, y, parts.arms, k.arms);
  return smin(smin(trunk, legs, k.join), arms, k.arms);
}
