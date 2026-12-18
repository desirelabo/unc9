// やり直し・勝敗の判定（純粋関数。引数の状態は書き換えず、新しい状態を返す）。
// 時間が 0 になった時点で指名した人が犯人ならクリア。ウンコを stepLimit 回踏めば失敗。時間切れで見抜けなければ失敗（救済はない）。判定は progress.js。
import { placeBeyondCulprit } from './crowd-layout.js';
import { generateCourse } from './course-gen.js';
import { EARLY_BONUS } from './constants.js';
import { isJudgeTime, isSpotted } from './designate.js';
import { carryOver, decideRound } from './progress.js';
import { createInitialState } from './state.js';

/** 種明かし（render/result/reveal-camera.js の T.end）の長さ [s]。結果が出てから結果カードが出るまで。core は render を読めないので値を写し、test/rules.test.js が一致を確かめる */
export const REVEAL_SECONDS = 7.4;
/** 結果カードが出てから、やり直しを受け付けるまでの時間 [s]（結果画面の誤タップ防止） */
const CARD_LOCK = 0.5;
/** 結果が出てから、やり直しを受け付けるまでの時間 [s]。種明かしを見ずに飛ばさない（動きを減らす設定でも同じ長さ） */
const RESTART_LOCK = REVEAL_SECONDS + CARD_LOCK;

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
  return restartWait(state) <= 0;
}

/**
 * やり直しを受け付けるまでの残り秒（受け付けてよいときとプレイ中は 0）。結果カードのボタンの「あと N 秒」に使う。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @returns {number}
 */
export function restartWait(state) {
  const { endedAt } = state.score;
  if (endedAt < 0) return 0;
  // 踏みすぎで終わったときは種明かしが無いので、結果カードの誤タップ防止の分だけ待つ
  const lock = state.score.reason === 'stepped' ? CARD_LOCK : RESTART_LOCK;
  const left = lock - (state.time - endedAt);
  return left > 1e-9 ? left : 0;
}

/**
 * 見抜けば次のラウンドへ（すぐ終わる）。ウンコを踏みすぎたら失敗。時間切れで見抜けていなければ失敗（本物の数では救済しない）。
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function evaluateRound(state, tunables) {
  if (state.phase !== 'playing') return state;
  const decision = decideRound({
    spotted: isSpotted(state, tunables),
    stepped: state.player.stepped,
    stepLimit: tunables.stepLimit,
    timeUp: isJudgeTime(state, tunables),
  });
  return decision.result === 'playing' ? state : finish(state, decision, tunables);
}

/**
 * 早押しボーナス：当たりを確定していたら、確定した時点の残り秒数 × EARLY_BONUS.perSecond（整数）。それ以外は 0。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds'>} tunables
 * @param {boolean} caught
 * @returns {number}
 */
function earlyBonus(state, tunables, caught) {
  const { locked, lockedAt } = state.player;
  if (!caught || !locked) return 0;
  return Math.floor(Math.max(0, tunables.roundSeconds - lockedAt) * EARLY_BONUS.perSecond);
}

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./progress.js').RoundDecision} decision
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
function finish(state, decision, tunables) {
  const spotted = isSpotted(state, tunables);
  const caught = decision.result === 'next';
  const bonus = earlyBonus(state, tunables, caught);
  // 結果が出た時刻を記録する（結果画面の誤タップ防止に使う）
  const score = {
    ...state.score,
    points: state.score.points + bonus,
    bonus,
    caught,
    spotted,
    reason: decision.reason,
    endedAt: state.time,
  };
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
  return placeBeyondCulprit(createInitialState(seed, tunables, generateCourse(seed, tunables.curviness)));
}
