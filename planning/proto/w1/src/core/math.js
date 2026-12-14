// 数の小さな部品（純粋関数）。範囲に収める式。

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
