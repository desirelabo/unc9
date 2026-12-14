// 数の小さな部品（純粋関数）。範囲に収める式と、見抜きの割合。

/**
 * v を lo〜hi に収める（lo ≤ hi の前提）
 * @param {number} v @param {number} lo @param {number} hi
 * @returns {number}
 */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * v を 0〜1 に収める
 * @param {number} v
 * @returns {number}
 */
export const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * 見抜きの割合（0〜1）。clue が clueSeconds に達したら 1。clueSeconds が 0 以下なら 1。
 * @param {number} clue 犯人にピントを合わせ続けた累計 [s]
 * @param {number} clueSeconds 見抜くのに必要な累計 [s]
 * @returns {number}
 */
export function clueRatio(clue, clueSeconds) {
  if (clueSeconds <= 0) return 1;
  return clamp01(clue / clueSeconds);
}
