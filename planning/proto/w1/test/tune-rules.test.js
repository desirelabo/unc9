// 自動調整の新しいルール（stepLimit・制限時間）の確かめ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { evaluate, runEpisode, simulate } from '../tools/tune-lib.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const DT = 1 / 30;

describe('新しいルール（stepLimit で失敗・制限時間までよけ続けると成功）', () => {
  // 立ち止まり（bodyChaos）を切り、踏む回数の前提を元に戻す
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60, bodyChaos: 0, stepLimit: 4 };
  const seeds = [1, 2, 3];

  it('tune-targets.json は難しさのつまみ 2 つ（人数・跡の間隔）だけを調整し、目標は clearRate と spottedRate だけ', () => {
    expect(config.tunables).toEqual(['crowdCount', 'printStride']);
    const goals = Object.keys(config.metrics).filter((k) => config.metrics[k].weight > 0);
    expect(goals.sort()).toEqual(['clearRate', 'spottedRate']);
    expect(config.metrics.clearRate.target).toBeGreaterThan(0);
  });

  it('straight は stepLimit で止まらず、進んだ時間が roundSeconds に達する', () => {
    for (const s of seeds) {
      const { state } = simulate(LONG, s, DT, { kind: 'straight' });
      expect(state.phase).toBe('result');
      expect(state.time).toBeGreaterThanOrEqual(LONG.roundSeconds - DT / 2);
      expect(state.player.stepped).toBeGreaterThan(LONG.stepLimit);
    }
  });

  it('dodger は stepLimit に達したところで止まり、進んだ時間で per-minute を割る', () => {
    const tight = { ...LONG, stepLimit: 1, printStride: 0.3 }; // 確実に踏むよう跡を密にする
    const { state } = simulate(tight, 1, DT, { kind: 'dodger' });
    expect(state.phase).toBe('result');
    expect(state.time).toBeLessThan(tight.roundSeconds);
    const m = runEpisode(tight, 1, DT, { kind: 'dodger' });
    expect(m.steppedWhenDodging).toBeCloseTo(state.player.stepped / (state.time / 60), 6);
  });

  it('clearRate は 0 か 1（シードごと）。stepLimit が大きいほど同じか上がる（同じ調整値・シード）', () => {
    const limits = [1, 3, 6, 1e9];
    for (const s of seeds) {
      const rates = limits.map(
        (stepLimit) => runEpisode({ ...LONG, stepLimit }, s, DT, { kind: 'dodger' }).clearRate,
      );
      for (const r of rates) expect([0, 1]).toContain(r);
      for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThanOrEqual(rates[i - 1]);
    }
  });

  it('clearRate は全シードの平均（evaluate の指標）', () => {
    const cfg = { ...config, seeds: [1, 2, 3], dt: DT };
    const got = evaluate({ ...LONG, stepLimit: 6 }, cfg).metrics.clearRate;
    const each = cfg.seeds.map(
      (s) => runEpisode({ ...LONG, stepLimit: 6 }, s, DT, { kind: 'dodger', bot: cfg.bot }).clearRate,
    );
    expect(got).toBeCloseTo(each.reduce((a, b) => a + b, 0) / each.length, 9);
  });
});
