// 顔の図形の下ごしらえ（face-shapes.js・face-features.js・face-extras.js が使う）。座標は「顔の半径 = 1」の単位。
// 返すのは図形のリスト（Prim）。画面の座標への変換と DrawItem 化は face-parts.js が行う。
// ui-draw.js の図形（四角・丸・線）だけで描くため、曲線は折れ線に、太い線は丸い筆（丸を並べる）に、塗りは走査線に直す。

/** @typedef {[number, number]} Pt */
/** @typedef {import('../ui/ui-draw.js').ColorName} ColorName */
/** 図形：poly＝折れ線の輪郭（stroke）と塗り（fill）、brush＝太さ w の丸い筆の線、dot＝丸
 * @typedef {{ k: 'poly', pts: Pt[], fill?: ColorName, stroke?: ColorName, open?: boolean }
 *  | { k: 'brush', pts: Pt[], w: number, color: ColorName }
 *  | { k: 'dot', x: number, y: number, r: number, fill?: ColorName, stroke?: ColorName }} Prim
 */

const TAU = Math.PI * 2;
const ELL_N = 28; // 楕円の折れ線の点の数
const CURVE_N = 8; // 曲線 1 本の折れ線の点の数

/**
 * 2 次の曲線の折れ線（p0 から p2、制御点 p1）
 * @param {Pt} p0 @param {Pt} p1 @param {Pt} p2
 * @returns {Pt[]}
 */
export function quad(p0, p1, p2) {
  const pts = /** @type {Pt[]} */ ([]);
  for (let i = 0; i <= CURVE_N; i++) {
    const t = i / CURVE_N;
    const u = 1 - t;
    pts.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return pts;
}

/**
 * 3 次の曲線の折れ線
 * @param {Pt} p0 @param {Pt} p1 @param {Pt} p2 @param {Pt} p3
 * @returns {Pt[]}
 */
export function cubic(p0, p1, p2, p3) {
  const pts = /** @type {Pt[]} */ ([]);
  for (let i = 0; i <= CURVE_N; i++) {
    const t = i / CURVE_N;
    const u = 1 - t;
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    pts.push([
      w[0] * p0[0] + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3[0],
      w[0] * p0[1] + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3[1],
    ]);
  }
  return pts;
}

/**
 * 曲線をつなぐ（始点 (x, y) から、[制御点 x, y, 終点 x, y] を 4 つ組で続けて並べた数列）
 * @param {number} x @param {number} y @param {number[]} segs
 * @returns {Pt[]}
 */
export function qpath(x, y, segs) {
  const pts = /** @type {Pt[]} */ ([[x, y]]);
  for (let i = 0; i + 3 < segs.length; i += 4) {
    const cur = pts[pts.length - 1];
    pts.push(...quad(cur, [segs[i], segs[i + 1]], [segs[i + 2], segs[i + 3]]).slice(1));
  }
  return pts;
}

/** 楕円の折れ線 @param {number} cx @param {number} cy @param {number} rx @param {number} ry @returns {Pt[]} */
export function ellipse(cx, cy, rx, ry) {
  return Array.from({ length: ELL_N }, (_, i) => [
    cx + Math.cos((i / ELL_N) * TAU) * rx,
    cy + Math.sin((i / ELL_N) * TAU) * ry,
  ]);
}

/**
 * 点列を回して動かす
 * @param {Pt[]} pts @param {number} rot @param {number} dx @param {number} dy
 * @returns {Pt[]}
 */
export function moved(pts, rot, dx, dy) {
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  return pts.map(([x, y]) => [x * c - y * s + dx, x * s + y * c + dy]);
}
