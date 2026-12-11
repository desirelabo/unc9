// やり直し・勝敗の判定（純粋関数。引数の状態は書き換えず、新しい状態を返す）。
// 指名の操作はない。制限時間までよけ続ければ犯人に追いつき（成功）、stepLimit 回踏めば失敗。
import { generateCourse } from './course-gen.js';
import { createInitialState } from './state.js';

/** 結果が出てから、やり直しを受け付けるまでの時間 [s]（結果画面の誤タップ防止） */
const RESTART_LOCK = 0.8;

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Action} action
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function applyRuleAction(state, action, tunables) {
  if (action.type === 'restart') return canRestart(state) ? startRound(state.seed + 1, tunables) : state;
  return state;
}

/**
 * 今やり直しを受け付けてよいか。結果が出てから RESTART_LOCK 秒たつまでは受け付けない（プレイ中は常に受け付ける）。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @returns {boolean}
 */
export function canRestart(state) {
  const { endedAt } = state.score;
  return !(endedAt >= 0 && state.time - endedAt < RESTART_LOCK - 1e-9);
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function evaluateRound(state, tunables) {
  if (state.phase !== 'playing') return state;
  if (state.player.stepped >= tunables.stepLimit) return finish(state, false, tunables);
  if (state.time >= tunables.roundSeconds) return finish(state, true, tunables);
  return state;
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {boolean} caught
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
function finish(state, caught, tunables) {
  const spotted = state.player.clue >= tunables.clueSeconds;
  // 結果が出た時刻を記録する（結果画面の誤タップ防止に使う）
  return { ...state, phase: 'result', score: { ...state.score, caught, spotted, endedAt: state.time } };
}

/**
 * 新しい周回を始める。コースもシードから作り直す（curviness 0 ならまっすぐ）。
 * @param {number} seed
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function startRound(seed, tunables) {
  return createInitialState(seed, tunables, generateCourse(seed, tunables.curviness));
}
