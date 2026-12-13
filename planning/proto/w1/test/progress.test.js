// ラウンド終了後の分岐（progress.js）：優先順位・踏みすぎの失敗・見抜き・時間切れ・不正な数値・点数の持ち越し。
import { describe, expect, it } from 'vitest';
import { carryOver, decideRound } from '../src/core/progress.js';

const base = { spotted: false, stepped: 0, stepLimit: 1, timeUp: false };
const decide = (over) => decideRound({ ...base, ...over });

describe('decideRound', () => {
  it('ウンコを踏んだら（stepLimit 1）、見抜いていても gameover', () => {
    const gameover = { result: 'gameover', reason: 'stepped' };
    expect(decide({ stepped: 1 })).toEqual(gameover);
    expect(decide({ spotted: true, stepped: 1 })).toEqual(gameover);
    expect(decide({ timeUp: true, stepped: 2 })).toEqual(gameover);
  });

  it('踏める回数の上限が大きいとき、上限未満なら続く', () => {
    expect(decide({ stepLimit: 4, stepped: 3 })).toEqual({ result: 'playing', reason: null });
    expect(decide({ stepLimit: 4, stepped: 4 })).toEqual({ result: 'gameover', reason: 'stepped' });
  });

  it('見抜けば next（時間切れでなくても）', () => {
    expect(decide({ spotted: true })).toEqual({ result: 'next', reason: 'spotted' });
    expect(decide({ spotted: true, timeUp: true })).toEqual({ result: 'next', reason: 'spotted' });
  });

  it('時間切れで見抜けなければ gameover（本物の数による救済はない）', () => {
    expect(decide({ timeUp: true })).toEqual({ result: 'gameover', reason: 'escaped' });
  });

  it('見抜けず時間内なら playing', () => {
    expect(decide({})).toEqual({ result: 'playing', reason: null });
  });

  it('入力を書き換えない。踏んだ数が NaN なら 0 として扱う', () => {
    const input = { ...base, timeUp: true, stepped: Number.NaN };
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
