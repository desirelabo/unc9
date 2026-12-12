#!/usr/bin/env node
// 静かな検査（作業者の道具）。npm run verify と同じ順で検査を回す。
//   npm run verify:quiet
// 成功した検査は『✓ 名前』の 1 行だけ。失敗した検査は、その出力の最後 40 行だけを出す。
// 途中で失敗しても残りを続けて回し、失敗が 1 つでもあれば終了コードは 1。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W1 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAIL_LINES = 40;
// 端末の色の記号（ESC で始まる）を消すための正規表現
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

/** npm run verify と同じ順。vitest だけは reporter を dot にして、成功時の出力を短くする */
const STEPS = [
  ['lint', ['run', 'lint']],
  ['format:check', ['run', 'format:check']],
  ['typecheck', ['run', 'typecheck']],
  ['deps', ['run', 'deps']],
  ['knip', ['run', 'knip']],
  ['dup', ['run', 'dup']],
  ['test', ['run', 'test', '--', '--reporter=dot']],
];

/** 出力の末尾 n 行 */
function tailLines(text, n = TAIL_LINES) {
  return text.trimEnd().split('\n').slice(-n).join('\n');
}

/** 1 つの検査を走らせ、成否と出力（色の記号を除いたもの）を返す */
function runStep([name, args]) {
  const r = spawnSync('npm', args, { cwd: W1, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { name, ok: r.status === 0, output: `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(ANSI, '') };
}

function main() {
  let failed = 0;
  for (const step of STEPS) {
    const r = runStep(step);
    if (r.ok) {
      console.log(`✓ ${r.name}`);
      continue;
    }
    failed++;
    console.log(`✗ ${r.name}`);
    console.log(tailLines(r.output));
  }
  if (failed) console.log(`失敗: ${failed} 件（各検査の出力は最後 ${TAIL_LINES} 行）`);
  process.exitCode = failed ? 1 : 0;
}

// テストから import されたときは実行しない
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
