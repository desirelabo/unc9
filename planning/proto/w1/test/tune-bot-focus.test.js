// 模擬プレイヤー（dodger）が犯人の距離へピントを合わせる動き（focusRate）を確かめる。
// focusRate 0 は今までと同じ（焦点を動かさない）、focusRate が高いほど見抜きやすい。
import { describe, expect, it } from 'vitest';
import { CLUE, DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';
import { DEFAULT_BOT, createBrain, focusCulpritAction, reactFrame } from '../tools/tune-bot.mjs';

const T = { ...DEFAULT_TUNABLES, designateSeconds: 0, roundSeconds: 180 }; // 見抜きの累計で判定する従来ルールで測る。犯人は遠くから始まり、基準の速さでは終わり近くまで 5m に入らないので、長い制限時間で測る
const DT = 1 / 30;

/** 直線コースで、犯人を目の真正面・奥行き dz に置いた状態 */
function stateWithCulprit(dz) {
  const base = startRound(1, { ...T, curviness: 0 });
  const people = base.people.map((p) =>
    p.kind === 'culprit' ? { ...p, x: base.player.x, z: base.player.z + dz } : p,
  );
  return { ...base, course: STRAIGHT_COURSE, people };
}
const culpritId = (s) => s.people.find((p) => p.kind === 'culprit').id;

/** 1 ラウンドを最後まで回して、見抜いたか（spotted）を返す */
function spotted(seed, bot) {
  let s = startRound(seed, T);
  const brain = createBrain(seed, T.itemSpin);
  while (s.phase === 'playing') s = update(s, reactFrame(s, 'dodger', bot, brain), DT, T);
  return (s.score.reason ?? s.phase) === 'spotted';
}

describe('focusCulpritAction', () => {
  it('見えている犯人が範囲内でピントがずれていれば、犯人の距離へ合わせる', () => {
    const s = stateWithCulprit(3);
    expect(focusCulpritAction(s, new Set([culpritId(s)]))).toEqual({ type: 'setFocus', focus: 3 });
  });

  it('すでに合っていれば出さない', () => {
    const s = stateWithCulprit(3);
    const t = { ...s, player: { ...s.player, focus: 3 } };
    expect(focusCulpritAction(t, new Set([culpritId(t)]))).toBeNull();
  });

  it('犯人が見えていなければ出さない（位置を知らない）', () => {
    expect(focusCulpritAction(stateWithCulprit(3), new Set())).toBeNull();
  });

  it('犯人が CLUE.range より遠い・後ろなら出さない', () => {
    for (const dz of [CLUE.range + 1, -2]) {
      const s = stateWithCulprit(dz);
      expect(focusCulpritAction(s, new Set([culpritId(s)]))).toBeNull();
    }
  });
});

describe('focusRate', () => {
  it('DEFAULT_BOT の focusRate は 0', () => {
    expect(DEFAULT_BOT.focusRate).toBe(0);
  });

  it('focusRate 0 は、犯人へ合わせる setFocus を出さず、乱数も余計に引かない', () => {
    const seed = 3;
    const withKey = { ...DEFAULT_BOT, focusRate: 0 };
    const without = { ...DEFAULT_BOT };
    delete without.focusRate;
    const run = (bot) => {
      let s = startRound(seed, T);
      const brain = createBrain(seed, T.itemSpin);
      for (let i = 0; i < 600 && s.phase === 'playing'; i++) {
        const acts = reactFrame(s, 'dodger', bot, brain);
        expect(acts.some((a) => a.type === 'setFocus')).toBe(false);
        s = update(s, acts, DT, T);
      }
      return s.score;
    };
    expect(run(withKey)).toEqual(run(without));
  });

  it('focusRate 1 は、焦点を犯人へ合わせて、見抜く数が増える（12 シード）', () => {
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    const count = (focusRate) => seeds.filter((s) => spotted(s, { ...DEFAULT_BOT, focusRate })).length;
    expect(count(1)).toBeGreaterThan(count(0));
  }, 60000);
});
