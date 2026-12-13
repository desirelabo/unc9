// 動きを減らす設定（render 側の小さな状態）。main.js が setReduceMotion で入れる。true のとき、顔の組み立ては最初から完成した形で出す。
// 閃光・画面の揺れ・点滅は、この設定に関わらず無い。

let reduce = false;

/** 動きを減らすか入れる @param {boolean} on */
export function setReduceMotion(on) {
  reduce = Boolean(on);
}

/** 今の設定（true＝動きを減らす） @returns {boolean} */
export const reduceMotion = () => reduce;

/**
 * 組み立ての進み具合（0〜1）。動きを減らす設定なら即 1。範囲外・NaN は 0〜1 に丸める（NaN は 0）
 * @param {number} raw
 * @returns {number}
 */
export function motionProgress(raw) {
  if (reduce) return 1;
  return Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
}
