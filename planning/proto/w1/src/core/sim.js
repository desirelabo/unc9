// 【T5 担当】群衆の移動・跡の生成・踏んだ判定。現在は時間を進めるだけの仮実装。

/**
 * @param {import('./types.js').WorldState} state
 * @param {number} dt
 * @param {import('./types.js').Tunables} _tunables
 * @returns {import('./types.js').WorldState}
 */
export function advance(state, dt, _tunables) {
  return { ...state, time: state.time + dt };
}
