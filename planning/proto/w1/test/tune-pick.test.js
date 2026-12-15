// 模擬プレイヤーの待ち（waitAction）と指名（designateActions）の方針を確かめる
import { describe, expect, it } from 'vitest';
import { BRAKE, DEFAULT_TUNABLES as T } from '../src/core/constants.js';
import { LOCK_BUTTON } from '../src/core/designate.js';
import { createInitialState } from '../src/core/state.js';
import { update } from '../src/core/update.js';
import { designateActions, waitAction } from '../tools/tune-pick.mjs';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');
/** 犯人をプレイヤーの dz m 先（負なら後ろ）の正面に置いた、指名の時間帯の状態 */
function scene(dz, time = T.roundSeconds - 10) {
  const b = createInitialState(3, T);
  const people = b.people.map((p) => (p.kind === 'culprit' ? { ...p, x: b.player.x, z: dz } : p));
  return { ...b, time, people: people.map((p) => (p.kind === 'culprit' ? p : { ...p, z: 40 + p.id })) };
}
const brain = (over) => ({ found: true, seenPeople: new Set(), rnd: () => 0, ...over });

describe('waitAction', () => {
  it('見つけた犯人が後ろなら下限、前なら 1、同じなら null', () => {
    expect(waitAction(scene(-2), true)).toEqual({ type: 'speedTo', level: BRAKE.min });
    expect(waitAction(scene(5), true)).toBeNull();
    expect(waitAction(scene(-2), false)).toBeNull();
    const slow = { ...scene(5), player: { ...scene(5).player, speedLevel: BRAKE.min } };
    expect(waitAction(slow, true)).toEqual({ type: 'speedTo', level: 1 });
  });
});

describe('designateActions', () => {
  it('指名の時間でなければ何もしない', () => {
    const s = scene(5, 1);
    expect(designateActions(s, T, brain({ seenPeople: new Set([culpritOf(s).id]) }))).toEqual([]);
  });

  it('見つけた犯人が見えていれば、タップで指名でき、次に確定ボタンを押す', () => {
    const s = scene(5);
    const b = brain({ seenPeople: new Set([culpritOf(s).id]) });
    const tap = designateActions(s, T, b);
    expect(tap).toHaveLength(1);
    const picked = update(s, tap, 0.01, T);
    expect(picked.player.pick).toBe(culpritOf(s).id);
    const lock = designateActions(picked, T, b);
    expect(lock).toEqual([
      { type: 'tapAt', sx: LOCK_BUTTON.x + LOCK_BUTTON.w / 2, sy: LOCK_BUTTON.y + LOCK_BUTTON.h / 2 },
    ]);
    expect(update(picked, lock, 0.01, T).player.locked).toBe(true);
  });

  it('見つけていなければ、直前（最後の 2 秒）になるまで指名しない', () => {
    const s = scene(5);
    const b = brain({ found: false, seenPeople: new Set([culpritOf(s).id]) });
    expect(designateActions(s, T, b)).toEqual([]);
    const late = { ...s, time: T.roundSeconds - 1 };
    expect(designateActions(late, T, b)).toHaveLength(1);
  });
});
