// 指名・やり直し・制限時間の判定（純粋関数。引数の状態は書き換えず、新しい状態を返す）。
import { createInitialState } from './state.js';

/** 誤答がこの回数に達すると、その時点で終わる */
const MAX_WRONG_ACCUSATIONS = 3;

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Action} action
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function applyRuleAction(state, action, tunables) {
  if (action.type === 'accuse') return accuse(state, action.personId);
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
  if (state.time <= tunables.roundSeconds) return state;
  return { ...state, phase: 'result' };
}

/**
 * 指名の判定。結果が出たあと・存在しない人への指名は無視する。
 * @param {import('./types.js').WorldState} state
 * @param {number} personId
 * @returns {import('./types.js').WorldState}
 */
function accuse(state, personId) {
  if (state.phase !== 'playing') return state;
  const target = state.people.find((p) => p.id === personId);
  if (!target) return state;
  if (target.kind === 'culprit') {
    return finish(state, { accused: true, wrongAccusations: state.score.wrongAccusations });
  }
  const wrongAccusations = state.score.wrongAccusations + 1;
  if (wrongAccusations >= MAX_WRONG_ACCUSATIONS) {
    return finish(state, { accused: false, wrongAccusations });
  }
  return { ...state, score: { accused: null, wrongAccusations } };
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Score} score
 * @returns {import('./types.js').WorldState}
 */
function finish(state, score) {
  return { ...state, phase: 'result', score };
}
