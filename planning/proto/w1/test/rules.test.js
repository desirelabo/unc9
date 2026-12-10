// 指名・やり直し・制限時間の判定（core/rules.js）の振る舞いを確かめる
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { applyRuleAction, evaluateRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const culpritIdOf = (s) => s.people.find((p) => p.kind === 'culprit').id;
const crowdIdOf = (s) => s.people.find((p) => p.kind === 'crowd').id;
const accuse = (personId) => ({ type: 'accuse', personId });

describe('指名（accuse）', () => {
  it('犯人を指名すると accused=true になり、結果画面へ進む', () => {
    const s = createInitialState(1);
    const next = applyRuleAction(s, accuse(culpritIdOf(s)), DEFAULT_TUNABLES);
    expect(next.score).toEqual({ accused: true, wrongAccusations: 0 });
    expect(next.phase).toBe('result');
  });

  it('誤答は wrongAccusations を増やすだけで、2回目まではプレイが続く', () => {
    let s = createInitialState(1);
    const wrong = crowdIdOf(s);
    s = applyRuleAction(s, accuse(wrong), DEFAULT_TUNABLES);
    s = applyRuleAction(s, accuse(wrong), DEFAULT_TUNABLES);
    expect(s.score).toEqual({ accused: null, wrongAccusations: 2 });
    expect(s.phase).toBe('playing');
  });

  it('誤答が3回に達すると phase=result、accused=false で終わる', () => {
    let s = createInitialState(1);
    const wrong = crowdIdOf(s);
    for (let i = 0; i < 3; i++) s = applyRuleAction(s, accuse(wrong), DEFAULT_TUNABLES);
    expect(s.score).toEqual({ accused: false, wrongAccusations: 3 });
    expect(s.phase).toBe('result');
  });

  it('入力は状態を書き換えない（新しい状態を返す）', () => {
    const s = createInitialState(1);
    const before = JSON.stringify(s);
    applyRuleAction(s, accuse(culpritIdOf(s)), DEFAULT_TUNABLES);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('制限時間（evaluateRound）', () => {
  it('時間切れ（time が roundSeconds を超えた）で phase=result、指名なしのまま', () => {
    const s = { ...createInitialState(1), time: DEFAULT_TUNABLES.roundSeconds + 0.1 };
    const next = evaluateRound(s, DEFAULT_TUNABLES);
    expect(next.phase).toBe('result');
    expect(next.score.accused).toBeNull();
  });

  it('制限時間の内側では phase は playing のまま', () => {
    const s = { ...createInitialState(1), time: DEFAULT_TUNABLES.roundSeconds - 1 };
    expect(evaluateRound(s, DEFAULT_TUNABLES).phase).toBe('playing');
  });
});

describe('やり直し（restart）', () => {
  it('結果のあとに restart すると、seed+1 の初期状態から始め直す', () => {
    const s = { ...createInitialState(7), phase: 'result' };
    const next = applyRuleAction(s, { type: 'restart' }, DEFAULT_TUNABLES);
    expect(next).toEqual(createInitialState(8, DEFAULT_TUNABLES));
    expect(next.phase).toBe('playing');
    expect(next.seed).toBe(8);
  });
});
