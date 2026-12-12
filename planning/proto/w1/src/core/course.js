// コース（中心線）の座標変換（純粋関数）。
// 世界座標 (X, Y)：X が横（右が正）、Y が前。進行方向の角度 φ は 0 が前、右（時計回り）が正。
// 進行方向 T(φ) = (sin φ, cos φ)、右法線 N(φ) = (cos φ, −sin φ)。
// 区間は s=0 から順につなぐ。区間の外（s < 0、または合計より先）は、その端の向きの直線が続くとみなす。
// 出典：planning/course-variation-w1.md 3.1

import { CORRIDOR, PLATFORM } from './constants.js';

/**
 * 区間の始点（世界座標と向き）と曲がり方。
 * @typedef {object} Piece
 * @property {number} s0      区間の始まりの弧長 [m]
 * @property {number} length  区間の長さ [m]（末尾の延長は Infinity）
 * @property {number} X0      始点の横位置 [m]
 * @property {number} Y0      始点の前方位置 [m]
 * @property {number} phi0    始点の向き [rad]
 * @property {number} k       曲率（向きの変化 ÷ 長さ）[1/m]。直線と延長は 0
 */

/** コースごとの区間表。コースは不変なので一度だけ計算して覚える（WeakMap は引数を書き換えない） */
const pieceCache = new WeakMap();

/**
 * sin(x) / x。x = 0 のときは 1 とし、小さい x で数値の打ち消しを避ける。
 * @param {number} x
 * @returns {number}
 */
function sinc(x) {
  if (Math.abs(x) < 1e-6) return 1 - (x * x) / 6;
  return Math.sin(x) / x;
}

/**
 * 区間の始点から弧長 u 進んだときの位置の変化（閉じた式）。
 * 向きが φ0 から一定の割合（曲率 k）で変わるとき、変化は u · sinc(k·u/2) · T(φ0 + k·u/2)。
 * @param {number} u     始点からの弧長 [m]
 * @param {number} k     曲率 [1/m]
 * @param {number} phi0  始点の向き [rad]
 * @returns {{ dX: number, dY: number }}
 */
function displacement(u, k, phi0) {
  const phiMid = phi0 + (k * u) / 2;
  const g = u * sinc((k * u) / 2);
  return { dX: g * Math.sin(phiMid), dY: g * Math.cos(phiMid) };
}

/**
 * コースを区間ごとの始点に分ける。末尾には長さ無限の直線（延長）を1つ足す。
 * @param {import('./types.js').Course} course
 * @returns {Piece[]}
 */
function buildPieces(course) {
  const pieces = [];
  let X = 0;
  let Y = 0;
  let phi = 0;
  let s0 = 0;
  for (const seg of course.segments) {
    const turn = seg.kind === 'arc' ? (seg.turn ?? 0) : 0;
    const k = seg.length > 0 ? turn / seg.length : 0;
    pieces.push({ s0, length: seg.length, X0: X, Y0: Y, phi0: phi, k });
    const d = displacement(seg.length, k, phi);
    X += d.dX;
    Y += d.dY;
    phi += turn;
    s0 += seg.length;
  }
  pieces.push({ s0, length: Infinity, X0: X, Y0: Y, phi0: phi, k: 0 });
  return pieces;
}

/**
 * 区間表を返す（初回だけ計算し、以後は覚えたものを返す）。
 * @param {import('./types.js').Course} course
 * @returns {Piece[]}
 */
function piecesOf(course) {
  let pieces = pieceCache.get(course);
  if (pieces === undefined) {
    pieces = buildPieces(course);
    pieceCache.set(course, pieces);
  }
  return pieces;
}

/**
 * 弧長 s を含む区間を探す。s < 0 は先頭区間の向きの直線（曲率 0）として扱う。
 * @param {import('./types.js').Course} course
 * @param {number} s
 * @returns {{ piece: Piece, u: number, k: number }}  u は区間の始点からの弧長
 */
function locate(course, s) {
  const pieces = piecesOf(course);
  if (s < 0) return { piece: pieces[0], u: s, k: 0 };
  const piece = pieces.find((p) => s < p.s0 + p.length) ?? pieces[pieces.length - 1];
  return { piece, u: s - piece.s0, k: piece.k };
}

/**
 * 弧長 s の中心線上の点と向き。
 * @param {import('./types.js').Course} course
 * @param {number} s
 * @returns {{ X: number, Y: number, phi: number }}
 */
function poseAt(course, s) {
  const { piece, u, k } = locate(course, s);
  const d = displacement(u, k, piece.phi0);
  return { X: piece.X0 + d.dX, Y: piece.Y0 + d.dY, phi: piece.phi0 + k * u };
}

/**
 * 弧長 s での進行方向の角度 [rad]（0 が前、右が正）。
 * @param {import('./types.js').Course} course
 * @param {number} s  中心線に沿った弧長 [m]
 * @returns {number}
 */
export function headingAt(course, s) {
  return poseAt(course, s).phi;
}

/** 弧長 s の中心線の曲率 [1/m]（右折が正、直線と区間の外は 0）。 @param {import('./types.js').Course} course @param {number} s @returns {number} */
export function curvatureAt(course, s) {
  return locate(course, s).k;
}

/**
 * 横ずれ x の線の上を dist [m] 歩いたときの新しい弧長。内側では (1 − k·x) 倍に縮むので、割る数は 0.5 で下限を置く。
 * @param {import('./types.js').Course} course
 * @param {number} s     いまの中心線の弧長 [m]
 * @param {number} x     中心線からの横ずれ [m]（右が正）
 * @param {number} dist  歩く距離 [m]
 * @returns {number}  新しい弧長 [m]
 */
export function advanceAlong(course, s, x, dist) {
  return s + dist / Math.max(0.5, 1 - curvatureAt(course, s) * x);
}

/**
 * 中心線上の弧長 s の点から、右へ x [m] ずれた世界座標。
 * @param {import('./types.js').Course} course
 * @param {number} s  中心線に沿った弧長 [m]
 * @param {number} x  中心線からの横ずれ [m]（右が正）
 * @returns {{ X: number, Y: number }}
 */
export function toWorld(course, s, x) {
  const { X, Y, phi } = poseAt(course, s);
  return { X: X + x * Math.cos(phi), Y: Y - x * Math.sin(phi) };
}

/**
 * 世界の点 (s, x) を、目の位置 eye（{ s, x }）の向きを基準にしたカメラ座標へ直す。
 * dz は目の前方向の距離、x は目の右方向の距離。直線コースでは (x − eye.x, s − eye.s) に一致する。
 * @param {import('./types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {number} s
 * @param {number} x
 * @returns {{ x: number, dz: number }}
 */
export function toCamera(course, eye, s, x) {
  const origin = toWorld(course, eye.s, eye.x);
  const phiEye = headingAt(course, eye.s);
  const p = toWorld(course, s, x);
  const dX = p.X - origin.X;
  const dY = p.Y - origin.Y;
  return {
    x: dX * Math.cos(phiEye) - dY * Math.sin(phiEye),
    dz: dX * Math.sin(phiEye) + dY * Math.cos(phiEye),
  };
}

/**
 * 弧長 lo〜hi が、まっすぐな 1 つの区間（または末尾の延長）の中に収まっているか。
 * 収まっていれば壁の位置も一定なので、見通しの判定を端点だけで済ませられる（sight.js が使う）。
 * s < 0 を含む範囲は、コースが空でなければ false（遅い判定に回す）。
 * @param {import('./types.js').Course} course
 * @param {number} lo
 * @param {number} hi
 * @returns {boolean}
 */
export function isStraightSpan(course, lo, hi) {
  if (course.segments.length === 0) return true;
  if (lo < 0) return false;
  const { piece, k } = locate(course, lo);
  return k === 0 && hi <= piece.s0 + piece.length;
}

/**
 * 弧長 s を含む区間の種類（zone）を返す。区間の外は端の区間の種類、区間が無ければ platform。
 * 区間の境目（s が区間の終わりちょうど）は後ろの区間に属する。
 * @param {import('./types.js').Course} course
 * @param {number} s  中心線に沿った弧長 [m]
 * @returns {'platform' | 'corridor'}
 */
export function zoneAt(course, s) {
  const segs = course.segments;
  if (segs.length === 0) return 'platform';
  let s0 = 0;
  for (const seg of segs) {
    if (s < s0 + seg.length) return seg.zone ?? 'platform';
    s0 += seg.length;
  }
  return segs[segs.length - 1].zone ?? 'platform';
}

/**
 * 弧長 s の位置の両側の壁（中心線からの横ずれ）。
 * ホームは線路側に壁が無く（left: null）、右は PLATFORM.rightX。連絡通路は両側が壁。
 * @param {import('./types.js').Course} course
 * @param {number} s  中心線に沿った弧長 [m]
 * @returns {{ left: number | null, right: number }}
 */
export function wallsAt(course, s) {
  if (zoneAt(course, s) === 'corridor') {
    return { left: CORRIDOR.leftX, right: CORRIDOR.rightX };
  }
  return { left: null, right: PLATFORM.rightX };
}
