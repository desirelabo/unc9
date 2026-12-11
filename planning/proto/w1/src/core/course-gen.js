// ホームと連絡通路のコース（中心線）をシードから作る（純粋関数）。
// 並び：ホームの直線（20〜35m）→ 通路の「直線 → 角」を 2〜4 回 → 通路の直線（5〜10m）→ ホームの直線 …… を
// 合計 250m 以上になるまで繰り返す。通路は両側が壁で、角は直角（90°）か 45° に折れる小さな半径の円弧。
// 累積の向きは ±90° を超えない。角の先は手前の壁に隠れて見えない（描画側）。
// 出典：planning/course-variation-w1.md（タスク T31）、タスク T42
import { CORRIDOR } from './constants.js';
import { createRng } from './state.js';

/** 乱数の流れを他の乱数（群衆など）と分けるための混ぜ物 */
const SEED_MIX = 0x2c1b3c6d;
/** ホームの直線の長さの範囲 [m] */
const PLATFORM_LEN = Object.freeze({ min: 20, max: 35 });
/** 通路で角の手前の直線の長さの範囲 [m] */
const LEAD_LEN = Object.freeze({ min: 5, max: 12 });
/** 通路で最後の角の後の直線の長さの範囲 [m] */
const TAIL_LEN = Object.freeze({ min: 5, max: 10 });
/** 通路1本あたりの角の数の範囲（両端を含む） */
const CORNERS = Object.freeze({ min: 2, max: 4 });
/** 右折・左折の円弧の半径 [m]。内側の壁がほぼ角になるよう、壁の位置より 0.3m だけ外側 */
const RIGHT_RADIUS = CORRIDOR.rightX + 0.3;
const LEFT_RADIUS = Math.abs(CORRIDOR.leftX) + 0.3;
/** 角の角度の選び方：90° を 70%、45° を 30% */
const WIDE_ANGLE = Math.PI / 2;
const NARROW_ANGLE = Math.PI / 4;
const WIDE_RATE = 0.7;
/** 累積の向きの上限 [rad]（±90°） */
const MAX_HEADING = Math.PI / 2;
/** 向きの比較に使う誤差 [rad] */
const HEADING_EPS = 1e-9;
/** コースの合計の下限 [m] */
const MIN_TOTAL = 250;

/**
 * 範囲 [min, max) の一様乱数。
 * @param {() => number} rnd
 * @param {{ min: number, max: number }} range
 * @returns {number}
 */
function between(rnd, range) {
  return range.min + rnd() * (range.max - range.min);
}

/**
 * 直線を1つ作る。
 * @param {number} length  長さ [m]
 * @param {'platform' | 'corridor'} zone
 * @returns {import('./types.js').CourseSegment}
 */
function straight(length, zone) {
  return { kind: 'straight', length, zone };
}

/**
 * 角の角度 [rad]。90°（70%）か 45°（30%）に curviness を掛ける。
 * @param {() => number} rnd
 * @param {number} curviness
 * @returns {number}
 */
function cornerAngle(rnd, curviness) {
  const base = rnd() < WIDE_RATE ? WIDE_ANGLE : NARROW_ANGLE;
  return base * curviness;
}

/**
 * 曲がる向き（右が正）を選ぶ。累積の向きが ±90° を超えそうなら逆向きにする。
 * どの角度でも逆向きは必ず収まるので、結果は常に ±90° 以内になる。
 * @param {() => number} rnd
 * @param {number} heading  いまの累積の向き [rad]
 * @param {number} angle    角度 [rad]（正）
 * @returns {number}  1（右）または -1（左）
 */
function pickSign(rnd, heading, angle) {
  const sign = rnd() < 0.5 ? -1 : 1;
  return Math.abs(heading + sign * angle) > MAX_HEADING + HEADING_EPS ? -sign : sign;
}

/**
 * 角を1つ（円弧）作る。右折なら右の壁、左折なら左の壁に沿った小さな半径で曲がる。
 * @param {() => number} rnd
 * @param {number} curviness  0〜1（0 は呼ばれない想定）
 * @param {number} heading   いまの累積の向き [rad]
 * @returns {import('./types.js').CourseSegment}
 */
function makeCorner(rnd, curviness, heading) {
  const angle = cornerAngle(rnd, curviness);
  const sign = pickSign(rnd, heading, angle);
  const radius = sign > 0 ? RIGHT_RADIUS : LEFT_RADIUS;
  return { kind: 'arc', length: radius * angle, turn: sign * angle, zone: 'corridor' };
}

/**
 * 組み立て中のコース。segments と total（合計の長さ）と heading（累積の向き）を持つ作業用の入れ物。
 * @typedef {object} Build
 * @property {import('./types.js').CourseSegment[]} segments
 * @property {number} total
 * @property {number} heading
 */

/**
 * 区間を末尾に足し、合計の長さを更新する。
 * @param {Build} build
 * @param {import('./types.js').CourseSegment} seg
 */
function push(build, seg) {
  build.segments.push(seg);
  build.total += seg.length;
}

/**
 * 通路1本分を末尾に足す：「直線 → 角」を 2〜4 回、通路の直線、ホームの直線。
 * @param {() => number} rnd
 * @param {number} curviness
 * @param {Build} build
 */
function appendCorridor(rnd, curviness, build) {
  const corners = CORNERS.min + Math.floor(rnd() * (CORNERS.max - CORNERS.min + 1));
  for (let i = 0; i < corners; i++) {
    push(build, straight(between(rnd, LEAD_LEN), 'corridor'));
    const corner = makeCorner(rnd, curviness, build.heading);
    push(build, corner);
    build.heading += corner.turn ?? 0;
  }
  push(build, straight(between(rnd, TAIL_LEN), 'corridor'));
  push(build, straight(between(rnd, PLATFORM_LEN), 'platform'));
}

/**
 * シードからホームと連絡通路のコースを作る。同じシードと curviness なら同じ結果になる。
 * @param {number} seed
 * @param {number} curviness  0〜1。0 なら直線（segments が空）。1 を超える値は 1 とみなす
 * @returns {import('./types.js').Course}
 */
export function generateCourse(seed, curviness) {
  if (!(curviness > 0)) return { segments: [] };
  const rnd = createRng(seed ^ SEED_MIX);
  const c = Math.min(curviness, 1);
  const first = straight(between(rnd, PLATFORM_LEN), 'platform');
  /** @type {Build} */
  const build = { segments: [first], total: first.length, heading: 0 };
  while (build.total < MIN_TOTAL) appendCorridor(rnd, c, build);
  return { segments: build.segments };
}
