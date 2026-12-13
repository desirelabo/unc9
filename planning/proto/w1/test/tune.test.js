// 自動調整（tools/tune-lib.mjs）の指標・評価・隠れ判定の確かめ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { ambiguityWindowOf, runEpisode, scoreOf, simulate } from '../tools/tune-lib.mjs';
import { visiblePeople } from '../tools/tune-vis.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 20, stepLimit: 4, designateSeconds: 0 }; // 踏める回数は 4 に固定（既定は 1。変更前の値と比べるため）
const DT = 1 / 30;

describe('シードと床の物の指標（tune-targets.json）', () => {
  it('シードは 1〜20 の 20 個。itemVisibleRate は 0〜1 で重み 0（表示だけ）', () => {
    expect(config.seeds).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const r = runEpisode(SHORT, 1, DT).itemVisibleRate;
    expect(r >= 0 && r <= 1 && config.metrics.itemVisibleRate.weight === 0).toBe(true);
  });

  it('群衆の人数が増えるほど、見えている床の物の割合は下がる（同じシード・短い周回）', () => {
    const rateAt = (crowdCount) =>
      [1, 2, 3].reduce((a, s) => a + runEpisode({ ...SHORT, crowdCount }, s, DT).itemVisibleRate, 0);
    expect(rateAt(30)).toBeLessThan(rateAt(10));
  });
});

describe('scoreOf', () => {
  it('目標どおりの指標なら 0、ずれると正になる', () => {
    const exact = Object.fromEntries(Object.entries(config.metrics).map(([k, m]) => [k, m.target]));
    expect(scoreOf(exact, config.metrics)).toBe(0);
    expect(scoreOf({ ...exact, clearRate: exact.clearRate + 0.1 }, config.metrics)).toBeGreaterThan(0);
  });
});

describe('runEpisode', () => {
  it('同じ入力なら同じ指標を返す', () => {
    expect(runEpisode(SHORT, 3, DT)).toEqual(runEpisode(SHORT, 3, DT));
  });

  it('tune-targets.json の指標とちょうど同じキーを返し、culpritInView は 0〜1 に収まる', () => {
    const m = runEpisode(SHORT, 1, DT);
    expect(Object.keys(m).sort()).toEqual(Object.keys(config.metrics).sort());
    expect(m.culpritInView).toBeGreaterThanOrEqual(0);
    expect(m.culpritInView).toBeLessThanOrEqual(1);
  });

  it('新しい指標（本物・擬態・減速）は dodger だけ値が入り、straight は 0', () => {
    const d = runEpisode(SHORT, 2, DT, { kind: 'dodger', bot: config.bot });
    const st = runEpisode(SHORT, 2, DT);
    for (const k of ['realPickedPerMin', 'mimicStepsPerMin', 'slowSecPerMin']) {
      expect(st[k]).toBe(0);
      expect(d[k]).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(d[k])).toBe(true);
    }
  });

  it('culpritVisible は 0〜1 に収まり、同じ入力なら同じ値になる', () => {
    for (const seed of [1, 2, 3]) {
      const v = runEpisode(SHORT, seed, DT).culpritVisible;
      expect(typeof v).toBe('number');
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(runEpisode(SHORT, seed, DT).culpritVisible).toBe(v);
    }
  });

  it('focusContrast は blurStrength 0 で 0、強いほど大きい', () => {
    expect(runEpisode({ ...SHORT, blurStrength: 0 }, 1, DT).focusContrast).toBe(0);
    const weak = runEpisode({ ...SHORT, blurStrength: 1 }, 1, DT).focusContrast;
    expect(runEpisode({ ...SHORT, blurStrength: 3 }, 1, DT).focusContrast).toBeGreaterThan(weak);
  });
});

describe('ambiguityWindow', () => {
  const narrow = { zMin: 0, zMax: 1.5, x: 0.5 };
  const seeds = [1, 2, 3];
  const ambiguitySum = (window) =>
    seeds.reduce((a, s) => a + runEpisode(SHORT, s, DT, { window }).ambiguity, 0);

  it('tune-targets.json に既定の範囲が書かれている', () => {
    expect(config.ambiguityWindow).toEqual({ zMin: -1, zMax: 2.5, x: 1.4 });
  });

  it('設定がないときは既定の範囲を使い、一部だけ書けば残りは既定値', () => {
    expect(ambiguityWindowOf({})).toEqual({ zMin: -1, zMax: 2.5, x: 1.4 });
    expect(ambiguityWindowOf({ ambiguityWindow: { x: 0.5 } })).toEqual({ zMin: -1, zMax: 2.5, x: 0.5 });
  });

  it('範囲を広げると ambiguity は同じか増える（同じ調整値・シード）', () => {
    for (const s of seeds) {
      const a = runEpisode(SHORT, s, DT, { window: narrow }).ambiguity;
      const b = runEpisode(SHORT, s, DT, { window: config.ambiguityWindow }).ambiguity;
      expect(b).toBeGreaterThanOrEqual(a);
    }
  });

  it('範囲の設定は実際に数に効く（広げた方が合計が増える）', () => {
    expect(ambiguitySum(config.ambiguityWindow)).toBeGreaterThan(ambiguitySum(narrow));
  });
});

describe('visiblePeople', () => {
  const stateOf = (people) => ({
    player: { x: 0, z: 0 },
    course: STRAIGHT_COURSE,
    people: people.map(([id, x, z]) => ({ id, kind: 'crowd', x, z, speed: 0 })),
  });

  it('手前の人は常に見え、真後ろに完全に重なった人は隠れる', () => {
    const seen = visiblePeople(
      stateOf([
        [1, 0, 2],
        [2, 0, 2.2],
      ]),
    );
    expect(seen.has(1)).toBe(true);
    expect(seen.has(2)).toBe(false);
  });

  it('横に十分ずれていれば、奥の人も見える', () => {
    const seen = visiblePeople(
      stateOf([
        [1, 0, 2],
        [2, 1.5, 2.2],
      ]),
    );
    expect(seen.has(1)).toBe(true);
    expect(seen.has(2)).toBe(true);
  });

  it('近すぎる人（near 未満）と遠すぎる人（14m 超）は見えていない扱い', () => {
    const seen = visiblePeople(
      stateOf([
        [1, 0, 0.3],
        [2, 0, 15],
        [3, 1, 5],
      ]),
    );
    expect([...seen]).toEqual([3]);
  });

  it('入力を書き換えず、runEpisode の visibleCrowd は人数以下になる', () => {
    const s = stateOf([[1, 0, 2]]);
    const copy = JSON.stringify(s);
    visiblePeople(s);
    expect(JSON.stringify(s)).toBe(copy);
    const m = runEpisode(SHORT, 1, DT);
    expect(m.visibleCrowd).toBeGreaterThan(0);
    expect(m.visibleCrowd).toBeLessThanOrEqual(SHORT.crowdCount + 1);
  });
});

describe('visEvery（隠れ判定を間引く）', () => {
  it('tune-targets.json の visEvery は 30（隠れ判定は 1 秒に 1 回）', () => {
    expect(config.visEvery).toBe(30);
  });

  it('隠れ判定は visEvery フレームに1回だけ行い、判定したフレームだけを数える', () => {
    const every = simulate(SHORT, 1, DT, { visEvery: 1 });
    const third = simulate(SHORT, 1, DT, { visEvery: 3 });
    expect(every.sum.judged).toBe(every.frames);
    expect(third.sum.judged).toBe(Math.ceil(third.frames / 3));
  });

  it('visEvery 1 と 3 で visibleCrowd の差は相対 15% 以内', () => {
    for (const seed of [1, 2, 3]) {
      const every = runEpisode(SHORT, seed, DT, { visEvery: 1 }).visibleCrowd;
      const third = runEpisode(SHORT, seed, DT, { visEvery: 3 }).visibleCrowd;
      expect(Math.abs(third - every)).toBeLessThanOrEqual(0.15 * every);
    }
  });

  it('隠れ判定以外の指標（踏んだ回数・犯人が見える割合）は visEvery で変わらず、見えている跡の数は相対 15% 以内', () => {
    const every = runEpisode(SHORT, 2, DT, { visEvery: 1 });
    const third = runEpisode(SHORT, 2, DT, { visEvery: 3 });
    expect(third.steppedPerMin).toBe(every.steppedPerMin);
    expect(third.culpritInView).toBe(every.culpritInView);
    expect(Math.abs(third.trailVisible - every.trailVisible)).toBeLessThanOrEqual(0.15 * every.trailVisible);
  });
});
