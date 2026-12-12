// 自動調整（tools/tune-lib.mjs・tools/tune.mjs）の振る舞いを確かめる
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { TUNABLE_RANGES, formatTunables } from '../src/core/tunables.js';
import {
  ambiguityWindowOf,
  applyConstants,
  evaluate,
  runEpisode,
  scoreOf,
  search,
  searchAsync,
  simulate,
} from '../tools/tune-lib.mjs';
import { visiblePeople } from '../tools/tune-vis.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 20 };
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

describe('dodger', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60 };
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

describe('search', () => {
  const small = { ...config, seeds: [1], tunables: ['crowdCount', 'blurStrength'] };
  let result;
  beforeAll(async () => {
    result = await search(small, { points: 3, base: SHORT });
  });

  it('結果はすべて範囲内で、得点の小さい順に並ぶ', () => {
    for (const r of result.ranked) {
      for (const [k, { min, max }] of Object.entries(TUNABLE_RANGES)) {
        expect(r.tunables[k]).toBeGreaterThanOrEqual(min);
        expect(r.tunables[k]).toBeLessThanOrEqual(max);
      }
    }
    const scores = result.ranked.map((r) => r.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });

  it('最良の得点は格子の最良以下で、同じ引数なら同じ結果になる', async () => {
    expect(result.ranked[0].score).toBeLessThanOrEqual(result.gridBest.score);
    expect((await search(small, { points: 3, base: SHORT })).ranked[0]).toEqual(result.ranked[0]);
  });
});

describe('searchAsync', () => {
  const small = { ...config, seeds: [1], tunables: ['crowdCount', 'blurStrength'] };
  const batches = [];
  const evalMany = (list) => {
    batches.push(list);
    return Promise.resolve(list.map((t) => evaluate(t, small)));
  };

  it('格子は1回の evalMany でまとめて渡し、同じ候補は2回渡さない', async () => {
    batches.length = 0;
    await searchAsync(small, { points: 3, base: SHORT }, evalMany);
    expect(batches[0]).toHaveLength(9);
    const ids = batches.flat().map((t) => formatTunables(t));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('同期版 search と同じ結果になる', async () => {
    const viaAsync = await searchAsync(small, { points: 3, base: SHORT }, evalMany);
    expect(viaAsync).toEqual(await search(small, { points: 3, base: SHORT }));
  });
});

describe('--apply', () => {
  const real = new URL('../src/core/constants.js', import.meta.url).pathname;
  const best = { ...DEFAULT_TUNABLES, crowdCount: 7, trailInterval: 0.75, blurStrength: 4 };

  it('一時ファイルの DEFAULT_TUNABLES の部分だけを書き換える', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tune-'));
    const copy = join(dir, 'constants.js');
    copyFileSync(real, copy);
    applyConstants(copy, best);
    const before = readFileSync(real, 'utf8').split('\n');
    const after = readFileSync(copy, 'utf8').split('\n');
    expect(after.join('\n')).toContain('crowdCount: 7,');
    const changed = after.filter((line, i) => line !== before[i]);
    expect(changed.every((l) => /^ {2}\w+: [\d.]+,$/.test(l))).toBe(true);
    expect(after.length).toBe(before.length);
  });

  it('CLI は --apply を付けたときだけ書き換え、?t= の文字列を表示する（小さな探索で）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tune-'));
    const copy = join(dir, 'constants.js');
    copyFileSync(real, copy);
    // シード 1 つ・調整項目 1 つの小さな探索にして、CLI の入出力だけを確かめる
    const targets = join(dir, 'targets.json');
    const base = JSON.parse(readFileSync('tools/tune-targets.json', 'utf8'));
    writeFileSync(targets, JSON.stringify({ ...base, seeds: [1], tunables: ['stepLimit'] }));
    const args = ['tools/tune.mjs', '--quick', '--workers', '1', '--targets', targets];
    const run = (extra) =>
      execFileSync('node', [...args, '--out', join(dir, 'r.json'), '--constants', copy, ...extra], {
        encoding: 'utf8',
      });
    const out = run([]);
    expect(readFileSync(copy, 'utf8')).toBe(readFileSync(real, 'utf8'));
    const saved = JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8'));
    expect(out).toContain(`?t=${formatTunables(saved.best.tunables)}`);
    run(['--apply']);
    expect(readFileSync(copy, 'utf8')).toContain(`stepLimit: ${saved.best.tunables.stepLimit},`);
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

describe('新しいルール（stepLimit で失敗・制限時間までよけ続けると成功）', () => {
  // 立ち止まり（bodyChaos）を切り、踏む回数の前提を元に戻す
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60, bodyChaos: 0 };
  const seeds = [1, 2, 3];

  it('tune-targets.json は難しさのつまみ 2 つ（人数・跡の間隔）だけを調整し、目標は clearRate と spottedRate だけ', () => {
    expect(config.tunables).toEqual(['crowdCount', 'trailInterval']);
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
    const tight = { ...LONG, stepLimit: 1, trailInterval: 0.3 }; // 確実に踏むよう跡を密にする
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

describe('模擬プレイヤーのよけ損ない（missRate）と焦点合わせ（seekRate）・見抜き（spottedRate）', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60, trailInterval: 0.9 }; // 擬態が十分に出る間隔に固定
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

  it('seekRate 0・findRate 0 なら spottedRate は 0（同じ調整値・シード）', () => {
    const cfg = { ...config, seeds: [1, 2, 3], dt: DT, bot: withBot({ seekRate: 0, findRate: 0 }) };
    expect(evaluate(LONG, cfg).metrics.spottedRate).toBe(0);
  });

  it('straight の spottedRate は 0 で、dodger の spottedRate は 0 か 1（シードごと）', () => {
    expect(runEpisode(LONG, 1, DT).spottedRate).toBe(0);
    for (const s of [1, 2, 3]) {
      expect([0, 1]).toContain(runEpisode(LONG, s, DT, { kind: 'dodger', bot: withBot({}) }).spottedRate);
    }
  });
});
