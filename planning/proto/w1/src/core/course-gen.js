// 緩いカーブのコース（中心線）をシードから作る（純粋関数）。
// 直線（12〜20m）から始め、「円弧 → 直線」を合計 250m 以上になるまで繰り返す。
// 円弧は半径 10〜15m、角度 30〜45° に curviness を掛けたもの。累積の向きは ±60° 以内に収める。
// 出典：planning/course-variation-w1.md（タスク T31）
import { createRng } from './state.js';

/** 乱数の流れを他の乱数（群衆など）と分けるための混ぜ物 */
const SEED_MIX = 0x2c1b3c6d;
/** 最初の直線の長さの範囲 [m] */
const FIRST_STRAIGHT = Object.freeze({ min: 12, max: 20 });
/** 円弧の後の直線の長さの範囲 [m] */
const STRAIGHT = Object.freeze({ min: 8, max: 20 });
/** 円弧の半径の範囲 [m] */
const RADIUS = Object.freeze({ min: 10, max: 15 });
/** 円弧の角度の範囲 [rad]（30〜45°。curviness を掛ける前の値） */
const ANGLE = Object.freeze({ min: (30 * Math.PI) / 180, max: (45 * Math.PI) / 180 });
/** 累積の向きの上限 [rad]（±60°） */
const MAX_HEADING = (60 * Math.PI) / 180;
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
 * 円弧を1つ作る。向きは、累積の向きが ±60° を超えないよう選ぶ（超えそうなら逆向き）。
 * どちらの向きでも |heading| ≤ 60° を満たせるよう、逆向きは必ず安全になる。
 * @param {() => number} rnd
 * @param {number} curviness  0〜1。角度に掛ける
 * @param {number} heading   いまの累積の向き [rad]
 * @returns {import('./types.js').CourseSegment}
 */
function makeArc(rnd, curviness, heading) {
  const radius = between(rnd, RADIUS);
  const angle = between(rnd, ANGLE) * curviness;
  let sign = rnd() < 0.5 ? -1 : 1;
  if (Math.abs(heading + sign * angle) > MAX_HEADING) sign = -sign;
  const turn = sign * angle;
  return { kind: 'arc', length: radius * angle, turn };
}

/**
 * 直線を1つ作る。
 * @param {() => number} rnd
 * @param {{ min: number, max: number }} range  長さの範囲 [m]
 * @returns {import('./types.js').CourseSegment}
 */
function makeStraight(rnd, range) {
  return { kind: 'straight', length: between(rnd, range) };
}

/**
 * シードから緩いカーブのコースを作る。同じシードと curviness なら同じ結果になる。
 * @param {number} seed
 * @param {number} curviness  0〜1。0 なら直線（segments が空）。1 を超える値は 1 とみなす
 * @returns {import('./types.js').Course}
 */
export function generateCourse(seed, curviness) {
  if (!(curviness > 0)) return { segments: [] };
  const rnd = createRng(seed ^ SEED_MIX);
  const c = Math.min(curviness, 1);
  /** @type {import('./types.js').CourseSegment[]} */
  const segments = [makeStraight(rnd, FIRST_STRAIGHT)];
  let total = segments[0].length;
  let heading = 0;
  while (total < MIN_TOTAL) {
    const arc = makeArc(rnd, c, heading);
    const straight = makeStraight(rnd, STRAIGHT);
    heading += arc.turn ?? 0;
    segments.push(arc, straight);
    total += arc.length + straight.length;
  }
  return { segments };
}
