// 追い越された犯人の歩き方（純粋関数）。画面から消えたら横を歩いて抜き返し、そのあとは少し前を歩く。
// 前へ置き直す（瞬間移動させる）ことはしない。群衆にも後ろから追い越す人がいるので、抜いた人＝犯人とは限らない。

/** @typedef {'passing' | 'ahead'} Chase passing：抜き返している最中、ahead：抜き返したあと少し前を歩いている */

/** 犯人がこれより手前（後ろを含む）なら画面に映らない前後の距離 [m]（CAMERA.near と同じ） */
const LOST = 0.5;
/** 抜き返しをやめる距離 [m]：全身が見えて、タップしやすい所まで前へ出る */
const CLEAR = 3;
/** 抜き返す間、プレイヤーより速い分 [m/s] と、横にずれて歩く幅 [m]（プレイヤーの足元から湧いて見えないように） */
const PASS_SPEED = 0.9;
const PASS_SIDE = 0.9;
/** 抜き返したあと：プレイヤーの速さに対する割合、歩く速さの下限 [m/s]、これより離れたら下限の速さにする距離 [m] */
const AHEAD = Object.freeze({ ratio: 0.85, min: 0.4, far: 6 });

/**
 * 次の段階。一度も追い越されていなければ undefined（計画どおりに歩く）。
 * @param {Chase | undefined} chase
 * @param {number} gap 犯人 − プレイヤー の前後の距離 [m]
 * @returns {Chase | undefined}
 */
export function nextChase(chase, gap) {
  if (gap < LOST) return 'passing';
  return chase === 'passing' && gap >= CLEAR ? 'ahead' : chase;
}

/**
 * 犯人の速さ [m/s]。プレイヤーの今の速さを基準にする。
 * @param {Chase} chase
 * @param {number} gap
 * @param {number} playerSpeed [m/s]
 * @returns {number}
 */
export function chasePace(chase, gap, playerSpeed) {
  if (chase === 'passing') return playerSpeed + PASS_SPEED;
  return gap > AHEAD.far ? AHEAD.min : Math.max(AHEAD.min, playerSpeed * AHEAD.ratio);
}

/**
 * 抜き返す間に目指す横のずれ [m]（今いる側へよける）。それ以外は 0。
 * @param {Chase | undefined} chase
 * @param {number} dx 犯人 − プレイヤー の横の距離 [m]
 * @returns {number}
 */
export function passSide(chase, dx) {
  if (chase !== 'passing') return 0;
  return dx < 0 ? -PASS_SIDE : PASS_SIDE;
}
