// 【T3 担当】焦点からの距離に応じたぼかし量。純粋関数（DOM・状態に触れない）。

/** ぼかし量の上限 [px] */
const MAX_BLUR_PX = 12;

/**
 * 焦点から離れるほどぼける量を返す。焦点上では 0、近い側ほど強くぼける（1/距離 で効く写真の性質）。
 * 式：strength × |1/depth − 1/focus|（カメラのぼけと同じく、ディオプターの差に比例）を 0〜12px に収める。
 * 以前は × focus を掛けていたが、遠くに合わせるほど全体が強くぼける不自然さがあったため外した。
 * @param {number} depth    目からの距離 [m]
 * @param {number} focus    焦点距離 [m]
 * @param {number} strength 強さ [px/ディオプター]（1/距離 の差が 1 のときのぼかし量）
 * @returns {number} ぼかし量 [px]（0 以上 12 以下）
 */
export function blurForDepth(depth, focus, strength) {
  if (depth <= 0 || focus <= 0) return 0;
  const raw = strength * Math.abs(1 / depth - 1 / focus);
  return Math.min(MAX_BLUR_PX, Math.max(0, raw));
}
