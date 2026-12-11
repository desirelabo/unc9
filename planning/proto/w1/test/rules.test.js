// ルール：制限時間までよけ続けると犯人に追いつき成功、stepLimit 回踏むと失敗
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { applyRuleAction, evaluateRound, startRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 3 };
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
  it('制限時間に達すると犯人に追いついて成功', () => {
    const s = evaluateRound(at(60, 2), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(true);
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
