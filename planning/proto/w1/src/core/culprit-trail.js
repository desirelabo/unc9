// 犯人の跡を作る（歩いた距離ごとに 1 歩ぶん。形はウンコか、ウンコを踏んだ足跡）。純粋関数。
// 犯人が立ち止まれば跡は増えず、歩いた分だけ増える（歩幅は調整値 printStride）。
import { printsBetween } from './culprit-trail-steps.js';
import { mimicKindOf } from './state.js';

/**
 * この step で犯人が歩いた区間 (移動前の z, 移動後の z] に、跡を作る。
 * @param {Readonly<import('./types.js').WorldState>} state 移動前の状態
 * @param {readonly import('./types.js').Person[]} people 移動後の人
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} t
 * @returns {import('./types.js').TrailStamp[]}
 */
export function culpritTrail(state, people, dt, t) {
  const before = state.people.find((p) => p.kind === 'culprit');
  const after = people.find((p) => p.kind === 'culprit');
  if (!before || !after) return [];
  const made = printsBetween(before.z, after.z, after.x, state.seed, { stride: t.printStride });
  const kind = mimicKindOf(state.seed);
  return made.map((m) => ({
    x: m.x,
    z: m.z,
    bornAt: state.time + dt,
    kind,
    fake: true,
    form: m.form,
    side: m.side,
  }));
}
