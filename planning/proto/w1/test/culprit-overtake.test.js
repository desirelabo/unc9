// 追い越された犯人は、横を歩いて抜き返し、また前に戻る（後ろに残って指名できなくなるのを防ぐ）。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { nextChase } from '../src/core/culprit-chase.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';

const T = { ...DEFAULT_TUNABLES, stepLimit: 999 };
const DT = 1 / 60;
const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

/** 本物を 3 個拾って加速したまま歩き、指名時間に犯人が画面外（前方 0.5m 未満）だった秒数の「連続の最長」と、フレームごとの犯人の進み */
function run(seed, foot) {
  let s = startRound(seed, T);
  s = { ...s, score: { ...s.score, items: T.itemGoal } };
  let [away, longest, jump] = [0, 0, 0];
  while (s.phase === 'playing' && s.time < T.roundSeconds - 0.1) {
    const before = culpritOf(s).z;
    s = update(s, [{ type: 'footTo', offset: foot }], DT, T);
    jump = Math.max(jump, Math.abs(culpritOf(s).z - before));
    if (s.time < T.roundSeconds - T.designateSeconds) continue;
    away = culpritOf(s).z - s.player.z < 0.5 ? away + DT : 0;
    longest = Math.max(longest, away);
  }
  return { longest, jump };
}

describe('追い越された犯人の抜き返し', () => {
  it.each([
    ['加速', 0],
    ['加速して足も前', 0.25],
  ])(
    '%sのまま歩き続けても、指名時間に犯人が画面から消えるのは長くて 2 秒',
    (_, foot) => {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const { longest, jump } = run(seed, foot);
        expect(longest, `seed ${seed}`).toBeLessThan(2);
        expect(jump, `seed ${seed} 瞬間移動しない`).toBeLessThan(3.2 * DT);
      }
    },
    20000,
  );

  it('一度も追い越していなければ、犯人は今までどおり計画で歩く', () => {
    expect(nextChase(undefined, 5)).toBeUndefined();
    expect(nextChase(undefined, 0.6)).toBeUndefined();
  });

  it('画面から消えたら抜き返し、十分前へ出たら並んで歩く。また追い越されれば繰り返す', () => {
    expect(nextChase(undefined, 0.4)).toBe('passing');
    expect(nextChase('passing', 1.5)).toBe('passing');
    expect(nextChase('passing', 3.1)).toBe('ahead');
    expect(nextChase('ahead', 1.5)).toBe('ahead');
    expect(nextChase('ahead', 0.4)).toBe('passing');
  });
});

describe('速さレバーの下限', () => {
  it('一番下まで下げると、完全に止まる', () => {
    let s = update(startRound(1, T), [{ type: 'speedTo', level: 0 }], DT, T);
    const z = s.player.z;
    for (let i = 0; i < 120; i++) s = update(s, [], DT, T);
    expect(s.player.z).toBe(z);
  });
});
