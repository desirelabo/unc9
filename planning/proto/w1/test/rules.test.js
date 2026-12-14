// ルール：見抜けば次のラウンドへ、踏みすぎは失敗、時間切れでも本物が足りていれば次へ
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { T as REVEAL_T } from '../src/render/reveal-camera.js';
import { REVEAL_SECONDS, applyRuleAction, canRestart, evaluateRound, startRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 3, designateSeconds: 0 }; // 指名なし（従来の見抜きルール）の検査。指名は designate.test.js
/** @param {number} time @param {number} stepped */
const at = (time, stepped) => {
  const s = createInitialState(1, T);
  return { ...s, time, player: { ...s.player, stepped } };
};

describe('勝敗（evaluateRound）', () => {
  it('制限時間内で踏んだ回数が上限未満なら続く', () => {
    const s = evaluateRound(at(30, 2), T);
    expect(s.phase).toBe('playing');
    expect(s.score.caught).toBeNull();
  });
  it('制限時間に達しても、見抜けず本物が足りなければ取り逃がし（失敗）', () => {
    const s = evaluateRound(at(60, 2), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('escaped');
  });
  it('本物をいくら拾っても、見抜けなければ時間切れで失敗（救済はない）', () => {
    const base = at(60, 0);
    const rich = { ...base, score: { ...base.score, items: T.itemGoal + 5 } };
    const s = evaluateRound(rich, T);
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('escaped');
  });
  it('見抜いたら、時間の途中でもすぐ終わって次へ進める', () => {
    const base = at(10, 0);
    const s = evaluateRound({ ...base, player: { ...base.player, clue: T.clueSeconds } }, T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(true);
    expect(s.score.reason).toBe('spotted');
  });
  it('踏みすぎは、見抜いていても本物が多くても失敗（救済しない）', () => {
    const base = at(60, 3);
    const s = evaluateRound(
      { ...base, score: { ...base.score, items: 9 }, player: { ...base.player, clue: 99 } },
      T,
    );
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('stepped');
  });
  it('stepLimit 回踏むと、時間内でも失敗', () => {
    const s = evaluateRound(at(10, 3), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(false);
  });
  it('ピントを合わせ続けた累計が clueSeconds に達していれば見抜いた（spotted）', () => {
    const base = at(60, 0);
    const yes = evaluateRound({ ...base, player: { ...base.player, clue: T.clueSeconds } }, T);
    const no = evaluateRound({ ...base, player: { ...base.player, clue: T.clueSeconds - 0.5 } }, T);
    expect(yes.score.spotted).toBe(true);
    expect(no.score.spotted).toBe(false);
  });
  it('結果が出た時刻を score.endedAt に記録する（プレイ中は -1）', () => {
    expect(evaluateRound(at(30, 2), T).score.endedAt).toBe(-1);
    expect(evaluateRound(at(60, 2), T).score.endedAt).toBe(60);
    expect(evaluateRound(at(10, 3), T).score.endedAt).toBe(10);
  });
  it('結果が出たあとは変えない', () => {
    const done = {
      ...at(70, 5),
      phase: /** @type {const} */ ('result'),
      score: { caught: true, spotted: false },
    };
    expect(evaluateRound(done, T)).toBe(done);
  });
});

describe('やり直し（restart）', () => {
  it('次のシードで初期状態から始める', () => {
    const s = applyRuleAction(at(60, 1), { type: 'restart' }, T);
    expect(s.seed).toBe(2);
    expect(s.time).toBe(0);
    expect(s.score.caught).toBeNull();
  });
});

describe('やり直しの受付（種明かし 3.35 秒＋カード 0.5 秒たつまで受け付けない）', () => {
  /** 結果が時刻 endedAt に出た状態。time は結果画面の間も進む（update.js） */
  const resultAt = (endedAt, time) => ({
    ...at(time, 1),
    phase: /** @type {const} */ ('result'),
    score: { caught: true, spotted: false, points: 0, endedAt },
  });

  it('結果が出た直後（種明かしの途中）の restart は無視する（状態をそのまま返す）', () => {
    const s = resultAt(60, 62);
    expect(canRestart(s)).toBe(false);
    expect(applyRuleAction(s, { type: 'restart' }, T)).toBe(s);
  });

  it('3.85 秒たてば restart を受け付ける', () => {
    const s = resultAt(60, 63.85);
    expect(canRestart(s)).toBe(true);
    expect(applyRuleAction(s, { type: 'restart' }, T).seed).toBe(2);
  });

  it('種明かしの長さは render の時間割と一致する', () => {
    expect(REVEAL_SECONDS).toBe(REVEAL_T.end);
  });

  it('プレイ中（endedAt が -1）は制限しない', () => {
    expect(canRestart(at(5, 0))).toBe(true);
  });
});

describe('周回の開始（startRound）', () => {
  it('curviness 0 ならまっすぐ、1 ならカーブ入りのコースになり、同じシードなら同じコース', () => {
    expect(startRound(3, { ...T, curviness: 0 }).course.segments).toHaveLength(0);
    const a = startRound(3, { ...T, curviness: 1 }).course;
    expect(a.segments.some((g) => g.kind === 'arc')).toBe(true);
    expect(startRound(3, { ...T, curviness: 1 }).course).toEqual(a);
  });
});

describe('点数（points）はラウンドの結果で消さない', () => {
  it('結果が出ても points は残る（失敗で終わっても）', () => {
    const scored = { ...at(10, 3), score: { caught: null, spotted: null, points: 45 } };
    const done = evaluateRound(scored, T);
    expect(done.phase).toBe('result');
    expect(done.score.points).toBe(45);
  });

  it('やり直しで points は 0 に戻る', () => {
    const scored = { ...at(10, 1), score: { caught: null, spotted: null, points: 45 } };
    expect(applyRuleAction(scored, { type: 'restart' }, T).score.points).toBe(0);
  });
});

describe('次のラウンドへの持ち越し', () => {
  /** 結果画面（0.8 秒たった）の状態 */
  const done = (score) => {
    const base = createInitialState(1, T);
    return {
      ...base,
      time: 20,
      phase: /** @type {const} */ ('result'),
      score: { ...base.score, endedAt: 10, ...score },
    };
  };

  it('次へ進むなら、点数を持ち越してラウンドが 1 つ進み、拾った数は 0 に戻る', () => {
    const next = applyRuleAction(
      done({ caught: true, points: 70, items: 3, round: 2 }),
      { type: 'restart' },
      T,
    );
    expect(next.score.points).toBe(70);
    expect(next.score.round).toBe(3);
    expect(next.score.items).toBe(0);
    expect(next.phase).toBe('playing');
  });

  it('ゲームオーバーなら、点数 0・ラウンド 1 からやり直す', () => {
    const next = applyRuleAction(done({ caught: false, points: 70, round: 4 }), { type: 'restart' }, T);
    expect(next.score.points).toBe(0);
    expect(next.score.round).toBe(1);
  });
});
