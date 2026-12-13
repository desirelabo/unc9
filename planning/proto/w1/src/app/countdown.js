// 開始前の 3 秒カウント。状態（core）には入れず、main.js が持つ。カウント中は update を呼ばない（時間・位相は動かない）。
export const COUNT_SECONDS = 3;
/** 0 になったあと「スタート」を出し続ける秒（この間は操作できる） */
export const GO_SECONDS = 0.6;

/**
 * 1 ステップぶん進める。
 * @param {number} left  いまの残り秒（0 以下＝始まっている）
 * @param {number} dt
 * @returns {number}
 */
export function tickCountdown(left, dt) {
  return left > -GO_SECONDS ? left - dt : left;
}

/**
 * update を止めるか（残りが正のあいだ）
 * @param {number} left
 */
export function holdsGame(left) {
  return left > 0;
}

/**
 * 描画に渡す値（出さない間は null）
 * @param {number} left
 * @returns {number | null}
 */
export function countdownShown(left) {
  return left > -GO_SECONDS ? left : null;
}
