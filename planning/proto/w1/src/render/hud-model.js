// 状態（WorldState）と調整値（Tunables）から、プレイ中 HUD の入力（HudModel）を作る純粋関数。
// 描画の層（ui-layout-hud.js の hudLayout）へ渡す値だけを決める。状態は読むだけで、書き換えない。
import { FOOT } from '../core/constants.js';
import { focusHint } from '../core/focus-hint.js';
import { visibleCulpritDz } from '../core/visibility.js';

/** 点数の数え上がり：拾ってから、表示の数字が前の値から今の値へ数え上がる時間 [s] */
const COUNT_SECONDS = 0.4;

/**
 * 表示する点数。拾ってから COUNT_SECONDS の間は、前の値（点数 − 拾った点数）から今の値へ数え上げる。
 * 状態は書き換えない（描画だけで決める）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ value: number, counting: boolean }}
 */
export function countUp(state) {
  const { time, player, score } = state;
  const age = time - player.pickedAt;
  const counting = player.pickedAt >= 0 && age >= 0 && age < COUNT_SECONDS;
  if (!counting) return { value: score.points, counting: false };
  const before = score.points - player.pickedPoints;
  const value = Math.round(before + (player.pickedPoints * age) / COUNT_SECONDS);
  return { value, counting: true };
}

/**
 * 見抜きの割合（0〜1）。clue が clueSeconds に達したら 1。clueSeconds が 0 以下なら 1。
 * @param {number} clue 犯人にピントを合わせ続けた累計 [s]
 * @param {number} clueSeconds 見抜くのに必要な累計 [s]
 * @returns {number}
 */
export function clueRatio(clue, clueSeconds) {
  if (clueSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, clue / clueSeconds));
}

/**
 * 足の前後のずれを −1〜+1 に丸めた値（足の可動域 FOOT.range を 1 とする）
 * @param {number} footOffset [m]
 * @returns {number}
 */
function footRatio(footOffset) {
  return Math.max(-1, Math.min(1, footOffset / FOOT.range));
}

/**
 * ピントの合い具合ヒント（band・direction）。見えている犯人の距離（core/visibility.js の visibleCulpritDz）だけを focusHint に渡し、
 * 見えない・遠いときは dz を null にして none にする。状態は読むだけで書き換えない。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ band: import('../core/focus-hint.js').FocusBand, direction: import('../core/focus-hint.js').FocusDirection }}
 */
function hintOf(state) {
  const { band, direction } = focusHint({ dz: visibleCulpritDz(state), focus: state.player.focus });
  return { band, direction };
}

/**
 * プレイ中 HUD の入力を作る。hudLayout の m に渡す値（残り秒は小数のまま。切り上げは配置の層）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {import('./ui-layout-hud.js').HudModel}
 */
export function buildHudModel(state, tunables) {
  const { player, score } = state;
  return {
    round: score.round,
    secondsLeft: Math.max(0, tunables.roundSeconds - state.time),
    stepsLeft: Math.max(0, tunables.stepLimit - player.stepped),
    stepLimit: tunables.stepLimit,
    points: countUp(state).value,
    items: score.items,
    itemGoal: tunables.itemGoal,
    boosted: score.items >= tunables.itemGoal,
    clue: clueRatio(player.clue, tunables.clueSeconds),
    footOffset: footRatio(player.footOffset),
    focus: player.focus,
    hint: hintOf(state),
  };
}
