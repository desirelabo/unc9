// ラウンド終了後の分岐（progress.js）：優先順位・既定の目標数・不正な数値・点数の持ち越し。
import { describe, expect, it } from 'vitest';
import { ITEM_GOAL, carryOver, decideRound } from '../src/core/progress.js';

const base = { spotted: false, stepped: 0, stepLimit: 4, timeUp: false, items: 0, itemGoal: 3 };
const decide = (over) => decideRound({ ...base, ...over });

describe('decideRound', () => {
  it('既定の目標は 3 個', () => {
    expect(ITEM_GOAL).toBe(3);
  });

  it('踏みすぎは、見抜きや本物の数より優先して gameover', () => {
    const gameover = { result: 'gameover', reason: 'stepped' };
    expect(decide({ spotted: true, stepped: 4 })).toEqual(gameover);
    expect(decide({ timeUp: true, stepped: 5, items: 99 })).toEqual(gameover);
  });

  it('見抜けば next（時間切れでなくても）', () => {
    expect(decide({ spotted: true, stepped: 3 })).toEqual({ result: 'next', reason: 'spotted' });
    expect(decide({ spotted: true, timeUp: true })).toEqual({ result: 'next', reason: 'spotted' });
  });

  it('時間切れで見抜けなければ、本物が目標数以上なら next、未満なら gameover', () => {
    expect(decide({ timeUp: true, items: 3 })).toEqual({ result: 'next', reason: 'items' });
    expect(decide({ timeUp: true, items: 2 })).toEqual({ result: 'gameover', reason: 'escaped' });
  });

  it('終わっていなければ playing。目標数の省略は 3 個', () => {
    expect(decide({ items: 5 })).toEqual({ result: 'playing', reason: null });
    const noGoal = { ...base, timeUp: true, itemGoal: undefined };
    expect(decideRound({ ...noGoal, items: 3 }).result).toBe('next');
    expect(decideRound({ ...noGoal, items: 2 }).result).toBe('gameover');
  });

  it('NaN・負の数は 0 として扱い、入力を書き換えない', () => {
    const input = { ...base, timeUp: true, stepped: -2, items: Number.NaN };
    const copy = { ...input };
    expect(decideRound(input)).toEqual({ result: 'gameover', reason: 'escaped' });
    expect(input).toEqual(copy);
  });
});

describe('carryOver', () => {
  it('next・playing はそのまま、gameover は 0、不正な点数は 0', () => {
    expect(carryOver(120, 'next')).toBe(120);
    expect(carryOver(120, 'playing')).toBe(120);
    expect(carryOver(120, 'gameover')).toBe(0);
    expect(carryOver(Number.NaN, 'next')).toBe(0);
    expect(carryOver(-30, 'next')).toBe(0);
  });
});
