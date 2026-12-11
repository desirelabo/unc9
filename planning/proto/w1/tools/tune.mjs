// 自動調整の CLI：目標の遊び心地に最も近い調整値を探し、そのまま使える形で出力する。
// 使い方：npm run tune [-- --quick] [-- --apply]
//   --quick  シードを先頭2つ・格子を3点にして短時間で終える
//   --apply  src/core/constants.js の DEFAULT_TUNABLES を最良値で書き換える
//   --workers N  評価に使う worker_threads の数（既定は CPU の論理コア数）。1 なら1スレッド
//   --out <file> / --constants <file>  保存先・書き換え先を変える（試験用）
//   --targets <file>  tune-targets.json の代わりに使う設定（試験用の小さな探索）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatTunables } from '../src/core/tunables.js';
import { applyConstants, formatConstants, searchAsync } from './tune-lib.mjs';
import { createPool } from './tune-pool.mjs';

const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const args = process.argv.slice(2);
const flagValue = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const config = JSON.parse(readFileSync(flagValue('--targets', here('./tune-targets.json')), 'utf8'));
const quick = args.includes('--quick');
const workers = Number(flagValue('--workers', availableParallelism()));
if (!Number.isInteger(workers) || workers < 1) throw new Error(`--workers は 1 以上の整数: ${workers}`);
const outFile = flagValue('--out', here('../../../mocks/proto-w1/tune-result.json'));
const constantsFile = flagValue('--constants', here('../src/core/constants.js'));

/** 上位件を表にする（各項目・各指標・得点） */
function printTable(rows) {
  const keys = config.tunables;
  const metricKeys = Object.keys(config.metrics);
  const cell = (v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v);
  const header = ['#', ...keys, ...metricKeys, 'score'];
  const body = rows.map((r, i) => [
    i + 1,
    ...keys.map((k) => r.tunables[k]),
    ...metricKeys.map((k) => cell(r.metrics[k])),
    cell(r.score),
  ]);
  const all = [header, ...body].map((row) => row.map(String));
  const widths = header.map((_, c) => Math.max(...all.map((row) => row[c].length)));
  for (const row of all) console.log(row.map((s, c) => s.padStart(widths[c])).join('  '));
}

async function main() {
  const started = Date.now();
  const run = {
    ...config,
    seeds: quick ? config.seeds.slice(0, 2) : config.seeds,
  };
  const pool = createPool(workers);
  let result;
  try {
    result = await searchAsync(run, { points: quick ? 3 : 4 }, (list) => pool.evalMany(list, run));
  } finally {
    await pool.close();
  }
  const top = result.ranked.slice(0, 5);
  const best = top[0].tunables;
  console.log(`評価した組み合わせ: ${result.evaluated}（シード ${run.seeds.join(',')}）\n`);
  printTable(top);
  console.log(`\n[?t= の文字列]\n${formatTunables(best)}`);
  console.log(`\n[URL]\nhttp://localhost:5174/?t=${formatTunables(best)}`);
  console.log(`\n[constants.js に貼る JS]\n${formatConstants(best)}`);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ quick, seeds: run.seeds, best: top[0], top }, null, 2));
  if (args.includes('--apply')) {
    applyConstants(constantsFile, best);
    console.log(`\n${constantsFile} を書き換えました`);
  }
  console.log(`\n所要時間: ${((Date.now() - started) / 1000).toFixed(1)} 秒（ワーカー ${workers} 個）`);
}

await main();
