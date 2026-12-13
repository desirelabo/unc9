// 自動調整の模擬プレイヤー（dodger）の確かめ
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { runEpisode, simulate } from '../tools/tune-lib.mjs';

const DT = 1 / 30;

describe('dodger', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 4 }; // 踏める回数は 4 に固定（既定は 1）
  const seeds = [1, 2, 3];

  it('同じ調整値とシードで、straight より踏む回数が少ない', () => {
    const sum = (kind) => seeds.reduce((a, s) => a + simulate(LONG, s, DT, { kind }).state.player.stepped, 0);
    expect(sum('straight')).toBeGreaterThan(0);
    expect(sum('dodger')).toBeLessThan(sum('straight'));
  });

  it('sidestep の間隔は reactionSec 以上で、実際によけている', () => {
    const bot = { lookAhead: 2, reactionSec: 0.6 };
    const times = seeds.flatMap((s) => {
      const t = simulate(LONG, s, DT, { kind: 'dodger', bot }).sidestepTimes;
      return t.slice(1).map((v, i) => v - t[i]);
    });
    expect(times.length).toBeGreaterThan(0);
    for (const gap of times) expect(gap).toBeGreaterThanOrEqual(bot.reactionSec - 1e-9);
    expect(runEpisode(LONG, 1, DT, { kind: 'dodger' }).dodgesPerMin).toBeGreaterThan(0);
  });

  it('straight は sidestep を送らない', () => {
    expect(simulate(LONG, 1, DT, { kind: 'straight' }).sidestepTimes).toEqual([]);
  });
});
