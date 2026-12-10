// 【T3 担当】焦点からの距離に応じたぼかし量。現在は常に 0 の仮実装。

/**
 * @param {number} _depth   目からの距離 [m]
 * @param {number} _focus   焦点距離 [m]
 * @param {number} _strength 1m 離れるごとのぼかし量 [px]
 * @returns {number} ぼかし量 [px]（0 以上）
 */
export function blurForDepth(_depth, _focus, _strength) {
  return 0;
}
