// 1フレーム分の状態更新を組み立てる（core 層の入口）。指揮役だけが変更する。
// 流れ：入力の Action を反映 → 世界を進める（sim）→ 勝敗を判定（rules）
import { FOCUS } from './constants.js';
import { advance } from './sim.js';
import { applyRuleAction, evaluateRound } from './rules.js';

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
  if (s.phase !== 'playing') return s;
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
  return applyRuleAction(s, a, t);
}

/** @param {import('./types.js').WorldState} s @param {number} f */
function withFocus(s, f) {
  const focus = Math.min(FOCUS.max, Math.max(FOCUS.min, f));
  return { ...s, player: { ...s.player, focus } };
}
