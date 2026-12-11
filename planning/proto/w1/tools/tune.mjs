// 自動調整の CLI：目標の遊び心地に最も近い調整値を探し、そのまま使える形で出力する。
// 使い方：npm run tune [-- --quick] [-- --apply]
//   --quick  シードを先頭2つ・格子を3点にして短時間で終える（別シードでの確かめもしない）（通常の格子の点数は tune-targets.json の gridPoints、既定 4）
//   tune-targets.json に validationSeeds があれば、上位 5 件をそのシードで評価し直し、その結果の最良を採る
//   調整項目が 2 つ（難しさのつまみ）のときは、格子の全点の主な指標を地図（表）にして表示する
//   --apply  src/core/constants.js の DEFAULT_TUNABLES を最良値で書き換える
//   --workers N  評価に使う worker_threads の数（既定は CPU の論理コア数）。1 なら1スレッド
//   --out <file> / --constants <file>  保存先・書き換え先を変える（試験用）
//   --targets <file>  tune-targets.json の代わりに使う設定（試験用の小さな探索）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { formatTunables } from '../src/core/tunables.js';
import { applyConstants, axisPoints, formatConstants, searchAsync } from './tune-lib.mjs';
import { createPool } from './tune-pool.mjs';

/** 別のシードで確かめ直す上位の件数 */
const VALIDATE_TOP = 5;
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

/**
 * 2 つのつまみの格子の全点について、重みのある指標（目標）を「縦＝1つめ・横＝2つめ」の表にする。
 * 各升は 指標1/指標2/… の順（例：成功率/見抜き率）。
 * @param {Map<string, any>} byId formatTunables → 評価結果
 * @param {number} points
 * @param {import('../src/core/types.js').Tunables} base
 */
function printMap(byId, points, base) {
  const [rowKey, colKey] = config.tunables;
  const goals = Object.keys(config.metrics).filter((k) => config.metrics[k].weight > 0);
  const rows = axisPoints(rowKey, points);
  const cols = axisPoints(colKey, points);
  const cellOf = (r, c) => {
    const hit = byId.get(formatTunables({ ...base, [rowKey]: r, [colKey]: c }));
    return hit ? goals.map((k) => hit.metrics[k].toFixed(2)).join('/') : '-';
  };
  const table = [
    [`${rowKey}＼${colKey}`, ...cols.map(String)],
    ...rows.map((r) => [String(r), ...cols.map((c) => cellOf(r, c))]),
  ];
  const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
  console.log(`\n[難しさの地図] 各升は ${goals.join('/')}`);
  for (const row of table) console.log(row.map((s, i) => s.padStart(widths[i])).join('  '));
}

async function main() {
  const started = Date.now();
  const run = {
    ...config,
    seeds: quick ? config.seeds.slice(0, 2) : config.seeds,
  };
  const pool = createPool(workers);
  const points = quick ? 3 : (config.gridPoints ?? 4);
  const holdout = quick ? [] : (config.validationSeeds ?? []);
  let result;
  let checked = [];
  try {
    result = await searchAsync(run, { points }, (list) => pool.evalMany(list, run));
    // 上位を、調整に使っていないシードで評価し直す（少ないシードの誤差にたまたま合った値を選ばないため）
    if (holdout.length > 0) {
      const list = result.ranked.slice(0, VALIDATE_TOP).map((r) => r.tunables);
      checked = await pool.evalMany(list, { ...run, seeds: holdout });
    }
  } finally {
    await pool.close();
  }
  const top = result.ranked.slice(0, 5);
  console.log(`評価した組み合わせ: ${result.evaluated}（シード ${run.seeds.join(',')}）\n`);
  printTable(top);
  let bestRow = top[0];
  if (checked.length > 0) {
    const ranked = [...checked].sort((a, b) => a.score - b.score);
    console.log(
      `\n[確かめ] 上位 ${checked.length} 件を別のシード ${holdout.length} 個で評価し直した結果（良い順）`,
    );
    printTable(ranked);
    bestRow = ranked[0];
  }
  const best = bestRow.tunables;
  if (config.tunables.length === 2) {
    printMap(new Map(result.ranked.map((r) => [formatTunables(r.tunables), r])), points, DEFAULT_TUNABLES);
  }
  console.log(`\n[?t= の文字列]\n${formatTunables(best)}`);
  console.log(`\n[URL]\nhttp://localhost:5174/?t=${formatTunables(best)}`);
  console.log(`\n[constants.js に貼る JS]\n${formatConstants(best)}`);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(
    outFile,
    JSON.stringify(
      { quick, seeds: run.seeds, validationSeeds: holdout, best: bestRow, top, checked },
      null,
      2,
    ),
  );
  if (args.includes('--apply')) {
    applyConstants(constantsFile, best);
    console.log(`\n${constantsFile} を書き換えました`);
  }
  console.log(`\n所要時間: ${((Date.now() - started) / 1000).toFixed(1)} 秒（ワーカー ${workers} 個）`);
}

await main();
