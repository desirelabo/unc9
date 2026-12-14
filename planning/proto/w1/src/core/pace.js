// 足の前後位置（footOffset）から歩く速さを決める純粋関数。
// 足を前へ出すほど速く進むが、床の物が速く迫る。引くと遅くなる（リスクと見返りの引き換え）。

/** 歩速の基準値（base: 基準速さ [m/s]、gain: 加減速幅） */
export const PACE = Object.freeze({
  base: 1.0,
  gain: 0.4,
});

/**
 * NaN や ±Infinity を 0 として扱う
 * @param {number} value
 * @returns {number}
 */
const finiteOrZero = (value) => (Number.isFinite(value) ? value : 0);

/**
 * footOffset を -range〜+range に丸め、-1〜+1 の正規化位置を返す。range が 0 以下なら 0。
 * @param {number} footOffset 足の前後位置 [m]
 * @param {number} range 足の可動幅 [m]
 * @returns {number}
 */
function normalizedOffset(footOffset, range) {
  const r = finiteOrZero(range);
  if (r <= 0) return 0;
  const ratio = finiteOrZero(footOffset) / r;
  return Math.max(-1, Math.min(1, ratio));
}

/**
 * 足の前後位置に応じた速さの倍率（0.6〜1.4）を返す。range が 0 以下なら 1。
 * @param {number} footOffset 足の前後位置 [m]
 * @param {number} range 足の可動幅 [m]
 * @returns {number}
 */
export function speedFactor(footOffset, range) {
  return 1 + PACE.gain * normalizedOffset(footOffset, range);
}

/**
 * 足の前後位置に応じた歩行速度 [m/s] を返す
 * @param {number} footOffset 足の前後位置 [m]
 * @param {number} range 足の可動幅 [m]
 * @returns {number}
 */
export function paceSpeed(footOffset, range) {
  return PACE.base * speedFactor(footOffset, range);
}
