// 足の前後位置（footOffset）から歩く速さとピントの届く最大距離を決める純粋関数。
// 足を前へ出すほど速く進み遠くへピントが届くが、床の物が速く迫る。引くと遅く近くにしか届かない。

/** 歩速とピント到達距離の基準値（base: 基準速さ [m/s]、gain: 加減速幅、reach*: 届く距離 [m]） */
export const PACE = Object.freeze({
  base: 1.0,
  gain: 0.4,
  reachSlow: 2.5,
  reachBase: 5,
  reachFast: 9,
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

/**
 * 足の前後位置に応じたピントの届く最大距離 [m] を返す（0 を挟んだ 2 区間の折れ線・単調増加）
 * @param {number} footOffset 足の前後位置 [m]
 * @param {number} range 足の可動幅 [m]
 * @returns {number}
 */
export function focusReach(footOffset, range) {
  const t = normalizedOffset(footOffset, range);
  if (t < 0) return PACE.reachBase + t * (PACE.reachBase - PACE.reachSlow);
  return PACE.reachBase + t * (PACE.reachFast - PACE.reachBase);
}

/**
 * 焦点距離 focus を minFocus〜focusReach の範囲に丸めて返す。
 * minFocus が focusReach より大きいときは minFocus、focus が NaN のときも minFocus を返す。
 * @param {number} focus 現在の焦点距離 [m]
 * @param {number} footOffset 足の前後位置 [m]
 * @param {number} range 足の可動幅 [m]
 * @param {number} minFocus 焦点距離の下限 [m]
 * @returns {number}
 */
export function clampFocus(focus, footOffset, range, minFocus) {
  const min = finiteOrZero(minFocus);
  if (Number.isNaN(focus)) return min;
  const max = Math.max(min, focusReach(footOffset, range));
  return Math.max(min, Math.min(max, finiteOrZero(focus)));
}
