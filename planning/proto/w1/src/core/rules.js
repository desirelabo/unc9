// やり直し・勝敗の判定（純粋関数。引数の状態は書き換えず、新しい状態を返す）。
// 指名の操作はない。犯人を見抜けば次のラウンドへ。stepLimit 回踏めば失敗。時間切れで見抜けなくても、本物を itemGoal 個以上拾っていれば次へ進める（判定は progress.js）。
import { generateCourse } from './course-gen.js';
import { carryOver, decideRound } from './progress.js';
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
  if (action.type === 'restart') return canRestart(state) ? nextRound(state, tunables) : state;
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
 * 見抜けば次のラウンドへ（すぐ終わる）。踏みすぎはゲームオーバー。時間切れで見抜けていなければ、本物が itemGoal 個以上なら次へ、足りなければゲームオーバー。
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function evaluateRound(state, tunables) {
  if (state.phase !== 'playing') return state;
  const decision = decideRound({
    spotted: state.player.clue >= tunables.clueSeconds,
    stepped: state.player.stepped,
    stepLimit: tunables.stepLimit,
    timeUp: state.time >= tunables.roundSeconds,
    items: state.score.items,
    itemGoal: tunables.itemGoal,
  });
  return decision.result === 'playing' ? state : finish(state, decision, tunables);
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./progress.js').RoundDecision} decision
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
function finish(state, decision, tunables) {
  const spotted = state.player.clue >= tunables.clueSeconds;
  const caught = decision.result === 'next';
  // 結果が出た時刻を記録する（結果画面の誤タップ防止に使う）
  const score = { ...state.score, caught, spotted, reason: decision.reason, endedAt: state.time };
  return { ...state, phase: 'result', score };
}

/**
 * 結果画面からの次の周回。次へ進むなら点数を持ち越してラウンドを 1 つ進め、ゲームオーバーなら点数 0・ラウンド 1 から。
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
function nextRound(state, tunables) {
  const next = state.score.caught === true;
  const fresh = startRound(state.seed + 1, tunables);
  const points = carryOver(state.score.points, next ? 'next' : 'gameover');
  const round = next ? state.score.round + 1 : 1;
  return { ...fresh, score: { ...fresh.score, points, round } };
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
