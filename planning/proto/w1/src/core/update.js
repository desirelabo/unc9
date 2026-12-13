// 1フレーム分の状態更新を組み立てる（core 層の入口）。指揮役だけが変更する。
// 流れ：入力の Action を反映 → 世界を進める（sim）→ 勝敗を判定（rules）
import { FOCUS, FOOT, SIDESTEP } from './constants.js';
import { clampFocus } from './pace.js';
import { advance } from './sim.js';
import { applyRuleAction, evaluateRound } from './rules.js';
import { tapDesignate } from './designate.js';

/**
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Action[]} actions
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function update(state, actions, dt, tunables) {
  let s = state;
  for (const a of actions) s = reduceAction(s, a, tunables);
  // 結果画面の間も時刻だけ進める（やり直しの受付を endedAt からの経過で決めるため。世界は止めたまま）
  if (s.phase !== 'playing') return { ...s, time: s.time + dt };
  return evaluateRound(advance(s, dt, tunables), tunables);
}

/**
 * @param {import('./types.js').WorldState} s
 * @param {import('./types.js').Action} a
 * @param {import('./types.js').Tunables} t
 */
function reduceAction(s, a, t) {
  if (a.type === 'setFocus') return withFocus(s, a.focus);
  if (a.type === 'nudgeFocus') return withFocus(s, s.player.focus + a.delta);
  if (a.type === 'sidestep') return withTarget(s, s.player.targetX + a.dir * SIDESTEP.step);
  if (a.type === 'moveTo') return withTarget(s, a.x);
  if (a.type === 'steer') return { ...s, player: { ...s.player, steer: a.dir } };
  if (a.type === 'footTo') return withFootTarget(s, a.offset);
  if (a.type === 'tapAt') return tapDesignate(s, a, t);
  return applyRuleAction(s, a, t);
}

/** よける先を決めるだけ。実際の横移動は sim.advance が一定速度で行う
 * @param {import('./types.js').WorldState} s @param {number} x */
function withTarget(s, x) {
  const targetX = Math.min(SIDESTEP.maxX, Math.max(SIDESTEP.minX, x));
  return { ...s, player: { ...s.player, targetX } };
}

/** @param {import('./types.js').WorldState} s @param {number} f */
function withFocus(s, f) {
  const focus = clampFocus(
    Math.min(FOCUS.max, Math.max(FOCUS.min, f)),
    s.player.footOffset,
    FOOT.range,
    FOCUS.min,
  );
  return { ...s, player: { ...s.player, focus } };
}

/** 足の前後の行き先を決めるだけ（±FOOT.range に収める）。実際の動きは sim.advance が foot.js の footStep で行う
 * @param {import('./types.js').WorldState} s @param {number} offset */
function withFootTarget(s, offset) {
  const footTarget = Math.min(FOOT.range, Math.max(-FOOT.range, offset));
  return { ...s, player: { ...s.player, footTarget } };
}
