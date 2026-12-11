// 見通し（目から点が壁に遮られず見えるか）の判定（純粋関数）。
// 目と点を結ぶ線分を世界座標で区切り、各点について中心線上で一番近い位置 s' を求めて横ずれ x' を出す。
// x' が s' の位置の壁の外に出た点が1つでもあれば、壁に遮られたとみなす。
import { headingAt, isStraightSpan, toWorld, wallsAt } from './course.js';

/** 目から点までの線分の上に取る点の数（終点を含む） */
const SAMPLE_COUNT = 12;
/** 中心線上の最も近い位置を探す粗い刻み [m] */
const COARSE_STEP = 0.25;
/** 粗く見つけた位置の周りを細かく刻み直す回数 */
const REFINE_ROUNDS = 4;
/** 細かく刻むときの1回あたりの点の数 */
const REFINE_POINTS = 10;

/**
 * 世界の点 Q から中心線上の弧長 s の点までの距離の2乗（平方根を取らずに比べるため）。
 * @param {import('./types.js').Course} course
 * @param {{ X: number, Y: number }} Q
 * @param {number} s
 * @returns {number}
 */
function distSqToCenter(course, Q, s) {
  const c = toWorld(course, s, 0);
  return (Q.X - c.X) ** 2 + (Q.Y - c.Y) ** 2;
}

/**
 * 区間 [lo, hi] を n 等分した点のうち、Q に最も近い中心線上の弧長を返す。
 * @param {import('./types.js').Course} course
 * @param {{ X: number, Y: number }} Q
 * @param {[number, number]} range  探す区間 [lo, hi] の弧長
 * @param {number} n
 * @returns {number}
 */
function bestOnRange(course, Q, range, n) {
  const [lo, hi] = range;
  let best = lo;
  let bestD = Infinity;
  for (let i = 0; i <= n; i++) {
    const s = lo + ((hi - lo) * i) / n;
    const d = distSqToCenter(course, Q, s);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/**
 * 世界の点 Q に最も近い中心線上の弧長 s'（lo〜hi の範囲で探す）。
 * まず粗く刻んで大まかな位置を取り、その周りを刻みを細かくしながら絞り込む。
 * @param {import('./types.js').Course} course
 * @param {{ X: number, Y: number }} Q
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 */
function nearestS(course, Q, lo, hi) {
  const n = Math.max(1, Math.ceil((hi - lo) / COARSE_STEP));
  let step = (hi - lo) / n;
  let best = bestOnRange(course, Q, [lo, hi], n);
  for (let r = 0; r < REFINE_ROUNDS; r++) {
    const a = Math.max(lo, best - step);
    const b = Math.min(hi, best + step);
    best = bestOnRange(course, Q, [a, b], REFINE_POINTS);
    step = (b - a) / REFINE_POINTS;
  }
  return best;
}

/**
 * 世界の点 Q の、中心線 s' からの横ずれ x'（右が正）。
 * 右法線 N(φ) = (cosφ, −sinφ) への射影。toWorld の逆変換にあたる。
 * @param {import('./types.js').Course} course
 * @param {{ X: number, Y: number }} Q
 * @param {number} s
 * @returns {number}
 */
function lateralAt(course, Q, s) {
  const c = toWorld(course, s, 0);
  const phi = headingAt(course, s);
  return (Q.X - c.X) * Math.cos(phi) - (Q.Y - c.Y) * Math.sin(phi);
}

/**
 * 世界の点 Q が壁の内側にあるか。Q に最も近い中心線上の位置 s' の壁で判定する。
 * @param {import('./types.js').Course} course
 * @param {{ X: number, Y: number }} Q
 * @param {number} lo  探索の下端の弧長
 * @param {number} hi  探索の上端の弧長
 * @returns {boolean}
 */
function withinWalls(course, Q, lo, hi) {
  const sp = nearestS(course, Q, lo, hi);
  return insideWalls(course, sp, lateralAt(course, Q, sp));
}

/**
 * 目 eye（{ s, x }）から点 (s, x) が、壁に遮られず見えるか。
 * 目と点を結ぶ線分の上の点（終点を含む）がすべて壁の内側にあれば true。
 * @param {import('./types.js').Course} course
 * @param {{ s: number, x: number }} eye
 * @param {number} s
 * @param {number} x
 * @returns {boolean}
 */
export function lineOfSight(course, eye, s, x) {
  const lo = Math.min(eye.s, s);
  const hi = Math.max(eye.s, s);
  // まっすぐな 1 区間の中なら、壁の内側は凸なので、両端が内側にあれば線分全体も内側
  if (isStraightSpan(course, lo, hi)) return insideWalls(course, eye.s, eye.x) && insideWalls(course, s, x);
  const E = toWorld(course, eye.s, eye.x);
  const P = toWorld(course, s, x);
  for (let i = 1; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const Q = { X: E.X + (P.X - E.X) * t, Y: E.Y + (P.Y - E.Y) * t };
    if (!withinWalls(course, Q, lo, hi)) return false;
  }
  return true;
}

/**
 * 中心線の座標 (s, x) の点が、その位置の壁の内側にあるか。
 * @param {import('./types.js').Course} course
 * @param {number} s
 * @param {number} x
 * @returns {boolean}
 */
function insideWalls(course, s, x) {
  const walls = wallsAt(course, s);
  if (walls.left !== null && x < walls.left) return false;
  return x <= walls.right;
}
