// 模擬プレイヤーの犯人探し（tools/tune-bot.mjs の findRate・lookalikesOf）を確かめる
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { lookalikesOf } from '../tools/tune-bot.mjs';
import { runEpisode } from '../tools/tune-lib.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const DT = 1 / 30;

describe('犯人探し（findRate）', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 4, designateSeconds: 0 }; // 踏める回数は 4 に固定（既定は 1）
  const seeds = [1, 2, 3];
  const withBot = (over) => ({ ...config.bot, ...over });

  it('tune-targets.json の findRate は 0 より大きく 1 以下', () => {
    expect(config.bot.findRate > 0 && config.bot.findRate <= 1).toBe(true);
  });

  it('上位を確かめ直すシード（validationSeeds）は調整のシードと重ならない', () => {
    expect(config.validationSeeds.length).toBeGreaterThanOrEqual(config.seeds.length);
    expect(config.validationSeeds.filter((s) => config.seeds.includes(s))).toEqual([]);
  });

  it('犯人を探す（findRate 1）と、探さない（findRate 0）より見抜く', () => {
    const spotted = (findRate) =>
      seeds.reduce(
        (a, s) =>
          a +
          runEpisode(LONG, s, DT, { kind: 'dodger', bot: withBot({ seekRate: 0, findRate }) }).spottedRate,
        0,
      );
    expect(spotted(1)).toBeGreaterThan(spotted(0));
  });
});

describe('lookalikesOf（犯人と紛らわしい人の数）', () => {
  const player = { x: 0, z: 0, targetX: 0, focus: 3 };
  const culprit = { id: 0, kind: 'culprit', x: 0, z: 3, speed: 1 };
  const other = (id, x, z) => ({ id, kind: 'crowd', x, z, speed: 1 });
  const at = (people) => ({ course: STRAIGHT_COURSE, player, people });

  it('犯人が見えていなければ 0、見えていれば犯人を含めて周りの見えている人を数える', () => {
    const people = [culprit, other(1, 0.5, 3.5), other(2, 3, 3), other(3, 0.2, 9)];
    expect(lookalikesOf(at(people), new Set([1, 2, 3]))).toBe(0);
    expect(lookalikesOf(at(people), new Set([0, 1, 2, 3]))).toBe(2);
    expect(lookalikesOf(at(people), new Set([0, 2, 3]))).toBe(1);
  });

  it('犯人が CLUE.range より遠ければ 0', () => {
    expect(lookalikesOf(at([{ ...culprit, z: 9 }]), new Set([0]))).toBe(0);
  });
});
