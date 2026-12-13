// 自動調整の探索（search・searchAsync・--apply）と ambiguity の範囲の確かめ
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { TUNABLE_RANGES, formatTunables } from '../src/core/tunables.js';
import { applyConstants, evaluate, search, searchAsync } from '../tools/tune-lib.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 20, stepLimit: 4, designateSeconds: 0 }; // 踏める回数は 4 に固定（既定は 1。変更前の値と比べるため）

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
  const best = { ...DEFAULT_TUNABLES, crowdCount: 7, printStride: 0.75, blurStrength: 4 };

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
