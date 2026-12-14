// 自動調整の模擬プレイヤーのよけ損ない・焦点合わせ・見抜きの確かめ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { runEpisode, simulate } from '../tools/tune-lib.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const DT = 1 / 30;

describe('模擬プレイヤーのよけ損ない（missRate）と焦点合わせ（seekRate）・見抜き（spottedRate）', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 180, printStride: 0.9, clueSeconds: 15, stepLimit: 4 };
  LONG.designateSeconds = 0; // 擬態が十分に出る歩幅・見抜きやすい秒数に固定。指名なし
  const seeds = [1, 2, 3];
  const withBot = (over) => ({ ...config.bot, ...over });
  const clearMean = (missRate) =>
    seeds.reduce(
      (a, s) => a + runEpisode(LONG, s, DT, { kind: 'dodger', bot: withBot({ missRate }) }).clearRate,
      0,
    ) / seeds.length;

  it('tune-targets.json に missRate・seekRate・spottedRate が書かれ、clueSeconds は固定（調整しない）', () => {
    expect(config.bot.missRate).toBeGreaterThan(0);
    expect(config.bot.seekRate).toBeGreaterThan(0);
    expect(config.metrics.spottedRate.target).toBeGreaterThan(0);
    expect(config.tunables).not.toContain('clueSeconds');
  });

  it('すべてよけ損なう（missRate 1）と、よけ損なわない（0）より clearRate が下がる（同じ調整値・シード）', () => {
    expect(clearMean(1)).toBeLessThan(clearMean(0));
  });

  it('missRate 1 なら一度もよけない（sidestepTimes は空）', () => {
    const { sidestepTimes } = simulate(LONG, 1, DT, { kind: 'dodger', bot: withBot({ missRate: 1 }) });
    expect(sidestepTimes).toEqual([]);
  });

  it('同じ missRate・シードなら同じ結果になる', () => {
    const bot = withBot({ missRate: 0.5 });
    expect(runEpisode(LONG, 2, DT, { kind: 'dodger', bot })).toEqual(
      runEpisode(LONG, 2, DT, { kind: 'dodger', bot }),
    );
  });

  it('straight の spottedRate は 0 で、dodger の spottedRate は 0 か 1（シードごと）', () => {
    expect(runEpisode(LONG, 1, DT).spottedRate).toBe(0);
    for (const s of [1, 2, 3]) {
      expect([0, 1]).toContain(runEpisode(LONG, s, DT, { kind: 'dodger', bot: withBot({}) }).spottedRate);
    }
  });
});
