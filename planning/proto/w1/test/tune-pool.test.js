// 自動調整の並列化（tools/tune-pool.mjs・tools/tune-worker.mjs）を確かめる。
// 並列でも1スレッドと同じ結果になること、終わったら worker が残らないこと。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { evaluate, searchAsync } from '../tools/tune-lib.mjs';
import { createPool } from '../tools/tune-pool.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SMALL = { ...config, seeds: [1], tunables: ['crowdCount', 'blurStrength', 'trailInterval'] };
const BASE = { ...DEFAULT_TUNABLES, roundSeconds: 20 };

/** 指定した数の worker で小さい探索を回し、結果を返す（終わったら必ず close する） */
async function searchWith(size) {
  const pool = createPool(size);
  try {
    return await searchAsync(SMALL, { points: 3, base: BASE }, (list) => pool.evalMany(list, SMALL));
  } finally {
    await pool.close();
  }
}

describe('createPool', () => {
  it('workers 1 と 2 で上位5件が完全に一致する', async () => {
    const one = await searchWith(1);
    const two = await searchWith(2);
    expect(two.evaluated).toBe(one.evaluated);
    expect(two.ranked.slice(0, 5)).toEqual(one.ranked.slice(0, 5));
  });

  it('evalMany は入力と同じ順に、1スレッドの evaluate と同じ結果を返す', async () => {
    const pool = createPool(2);
    try {
      const list = [
        { ...BASE, crowdCount: 5 },
        { ...BASE, crowdCount: 9, blurStrength: 2 },
        { ...BASE, trailInterval: 0.9 },
        { ...BASE, crowdCount: 15, trailInterval: 0.3 },
        { ...BASE, blurStrength: 5 },
      ];
      const got = await pool.evalMany(list, SMALL);
      expect(got.map((r) => r.tunables)).toEqual(list);
      expect(got).toEqual(list.map((t) => evaluate(t, SMALL)));
    } finally {
      await pool.close();
    }
  });

  it('close の後に worker が残らない（作ったときは size 個、size 1 では 0 個）', async () => {
    const pool = createPool(2);
    expect(pool.live()).toBe(2);
    await pool.evalMany([BASE], SMALL);
    await pool.close();
    expect(pool.live()).toBe(0);

    const single = createPool(1);
    expect(single.live()).toBe(0);
    await single.close();
    expect(single.live()).toBe(0);
  });
});
