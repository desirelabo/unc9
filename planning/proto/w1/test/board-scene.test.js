// 掲示板が場面ごとに正しい案内を選ぶこと。犯人の位置・正誤に左右されないこと（U-K12）。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES as T } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { boardScene } from '../src/render/board/board-scene.js';

const open = T.roundSeconds - T.designateSeconds;
const at = (time, player = {}, score = {}) => {
  const s = startRound(1, T);
  return { ...s, time, player: { ...s.player, ...player }, score: { ...s.score, ...score } };
};
const kind = (s, left = null) => boardScene(s, T, left).kind;

describe('場面の選び方', () => {
  it('開始カウントは 3・2・1、0 以下で歩き出す合図', () => {
    expect([2.9, 1.5, 0.1].map((l) => boardScene(at(0), T, l).count)).toEqual([3, 2, 1]);
    expect(kind(at(0), 0.1)).toBe('count');
    expect(kind(at(0), -0.2)).toBe('go');
  });

  it('何もなければ歩行の案内と指名までの図が交互、止まれば停止の案内、指名が近づくと「まもなく」', () => {
    expect([3, 12, 18].map((t) => kind(at(t)))).toEqual(['walk', 'route', 'walk']);
    expect(kind(at(3, { speedLevel: 0 }))).toBe('stop');
    expect(kind(at(open - 5))).toBe('near');
  });

  it('指名の時間：開始の知らせ → 誰？ → 確認 → 確定の猶予（残り秒つき）', () => {
    expect(kind(at(open + 1))).toBe('open');
    expect(kind(at(open + 4))).toBe('aim');
    expect(kind(at(open + 4, { pick: 2 }))).toBe('confirm');
    const locked = boardScene(at(open + 6, { pick: 2, locked: true, lockedAt: open + 4 }), T);
    expect(locked).toMatchObject({ kind: 'lock', count: 3 });
  });

  it('踏んだ・拾った知らせは 2.6 秒。同時なら新しいほう。3 個そろうと加速', () => {
    expect(kind(at(10, { steppedAt: 9 }))).toBe('step');
    expect(kind(at(10, { steppedAt: 9, pickedAt: 9.5 }, { items: 1 }))).toBe('gem');
    expect(kind(at(10, { pickedAt: 9.5 }, { items: T.itemGoal }))).toBe('boost');
    expect(kind(at(10, { steppedAt: 7 }))).toBe('walk');
  });

  it('指名の仕組みが無い設定（designateSeconds 0）では、指名の案内を出さない', () => {
    const none = { ...T, designateSeconds: 0 };
    for (let t = 0; t < T.roundSeconds; t += 1)
      expect(['walk', 'route']).toContain(boardScene(at(t), none).kind);
  });
});

describe('いつも出す数', () => {
  it('残り秒は切り上げ、踏める残り・拾った数は範囲に収まる', () => {
    const s = boardScene(at(10.2, { stepped: 99 }, { items: 99, points: 120 }), T);
    expect(s).toMatchObject({
      sec: Math.ceil(T.roundSeconds - 10.2),
      stepsLeft: 0,
      items: T.itemGoal,
      points: 120,
    });
    expect(s.express).toBe(true);
  });
});

describe('U-K12 犯人の手がかりを出さない', () => {
  it('犯人がどこにいても、誰を指名していても、掲示板は同じ', () => {
    for (const t of [5, open - 3, open + 1, open + 5]) {
      const s = at(t, { pick: t > open ? 1 : -1 });
      const moved = {
        ...s,
        people: s.people.map((p, i) => ({ ...p, z: p.z + 9, kind: i === 1 ? 'culprit' : 'crowd' })),
      };
      expect(boardScene(moved, T)).toEqual(boardScene(s, T));
    }
  });
});
