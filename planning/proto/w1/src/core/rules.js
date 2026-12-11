// やり直し・勝敗の判定（純粋関数。引数の状態は書き換えず、新しい状態を返す）。
// 指名の操作はない。制限時間までよけ続ければ犯人に追いつき（成功）、stepLimit 回踏めば失敗。
import { createInitialState } from './state.js';

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Action} action
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function applyRuleAction(state, action, tunables) {
  if (action.type === 'restart') return createInitialState(state.seed + 1, tunables);
  return state;
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function evaluateRound(state, tunables) {
  if (state.phase !== 'playing') return state;
  if (state.player.stepped >= tunables.stepLimit) return finish(state, false);
  if (state.time >= tunables.roundSeconds) return finish(state, true);
  return state;
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {boolean} caught
 * @returns {import('./types.js').WorldState}
 */
function finish(state, caught) {
  return { ...state, phase: 'result', score: { caught } };
}
