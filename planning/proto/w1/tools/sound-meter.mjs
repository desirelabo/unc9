#!/usr/bin/env node
// 【T71 担当】音を測る道具（CLI）。効果音は Node だけで描いて測り、WAV は読んで測る。
//   node tools/sound-meter.mjs                 今の効果音（PATCHES の全部。pickReal は 4 行）を測る
//   node tools/sound-meter.mjs --wav a.wav ...  WAV を測る（BGM・環境音は目安の規範で判定）
//   --json を付けると、同じ内容を JSON で出す
// 規範は tools/sound-meter-lib.mjs の SE_NORMS・WAV_NORMS（sound-ergonomics-w1.md 6.1）。
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { PATCHES } from '../src/audio/patches.js';
import { renderPatch } from '../src/audio/synth.js';
import { SE_NORMS, WAV_NORMS, judge, measure, readWav } from './sound-meter-lib.mjs';

const SE_RATE = 48000; // 効果音を描くときの標本化周波数 [Hz]
const SE_SEED = 1; // 効果音の乱数のシード（同じ値なら同じ波形）

/** 表の列（measure の項目）。key は規範の key と揃える */
const COLUMNS = [
  { key: 'peakDbfs', head: 'ピーク dBFS' },
  { key: 'truePeakDbtp', head: '真のピーク dBTP' },
  { key: 'lufs', head: 'LUFS 積分' },
  { key: 'momentaryMaxLufs', head: 'LUFS 瞬間最大' },
  { key: 'band0_200', head: '0-200 %' },
  { key: 'band200_500', head: '200-500 %' },
  { key: 'band500_4k', head: '500-4k %' },
  { key: 'band4k_8k', head: '4k-8k %' },
  { key: 'band8k_plus', head: '8k+ %' },
  { key: 'attackMs', head: '立ち上がり ms' },
  { key: 'tailFadeMs', head: '末尾フェード ms' },
];

/** 数値を表示用の文字にする（−∞ は「−∞」） */
function fmtNum(v) {
  if (v === -Infinity) return '−∞';
  if (v === Infinity) return '∞';
  return v.toFixed(1);
}

/** 1 セル：数値の後ろに、判定した項目だけ ✓ か ✗ を付ける */
function cell(row, key) {
  const v = fmtNum(row.metrics[key]);
  if (!(key in row.judged)) return v;
  return `${v} ${row.judged[key] ? '✓' : '✗'}`;
}

/** 効果音の表の行：PATCHES を平らにし、pickReal は pickReal.gem のように 4 行に展開する */
function seSounds() {
  const out = [];
  for (const [name, value] of Object.entries(PATCHES)) {
    if (value.wave) {
      out.push({ name, patch: value });
    } else {
      for (const [kind, patch] of Object.entries(value)) out.push({ name: `${name}.${kind}`, patch });
    }
  }
  return out;
}

/** 効果音 1 つを描いて測る */
function seRow({ name, patch }) {
  const samples = renderPatch(patch, SE_RATE, SE_SEED);
  const metrics = measure(samples, SE_RATE);
  return { name, metrics, judged: judge(SE_NORMS, metrics) };
}

/** WAV 1 つを読んで測る */
function wavRow(file) {
  const { samples, sampleRate } = readWav(readFileSync(file));
  const metrics = measure(samples, sampleRate);
  return { name: basename(file), metrics, judged: judge(WAV_NORMS, metrics), sampleRate };
}

/** 表（Markdown）の 1 つを作る。最後に不合格の数を付ける */
function markdownTable(rows) {
  const head = `| 音 | ${COLUMNS.map((c) => c.head).join(' | ')} |`;
  const sep = `|${'---|'.repeat(COLUMNS.length + 1)}`;
  const body = rows.map((r) => `| ${r.name} | ${COLUMNS.map((c) => cell(r, c.key)).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

/** 不合格の数と判定の数（判定した項目の合計） */
function tally(rows) {
  let failed = 0;
  let checked = 0;
  for (const r of rows) {
    for (const ok of Object.values(r.judged)) {
      checked++;
      if (!ok) failed++;
    }
  }
  return { failed, checked };
}

function rangeText(n) {
  const minus = (v) => String(v).replace('-', '−');
  if (n.min === -Infinity) return `${minus(n.max)} 以下`;
  if (n.max === Infinity) return `${minus(n.min)} 以上`;
  return `${minus(n.min)}〜${minus(n.max)}`;
}

/** 規範の一覧（表の下に付ける注） */
function normsNote(norms) {
  return norms.map((n) => `- ${n.label}: ${rangeText(n)}（${n.why}）`).join('\n');
}

/** Markdown の全文 */
function toMarkdown(mode, rows) {
  const { failed, checked } = tally(rows);
  const title =
    mode === 'se'
      ? `# 効果音の測定（規範: sound-ergonomics-w1.md 6.1）\n\n${SE_RATE} Hz・シード ${SE_SEED} で描いた、PATCHES の全部（pickReal は 4 種）。`
      : '# WAV の測定（BGM・環境音）\n\n集計は目安。LUFS は −18 ±1 LUFS の目安で、合否は参考として扱う。';
  const norms = mode === 'se' ? SE_NORMS : WAV_NORMS;
  const note = mode === 'se' ? '効果音の規範' : 'WAV の規範';
  return [
    title,
    '',
    markdownTable(rows),
    '',
    `${note}（✓ は範囲内、✗ は範囲外。数値に付けていない項目は判定しない）:`,
    normsNote(norms),
    '',
    `不合格の数／項目の数: ${failed}／${checked}`,
  ].join('\n');
}

/** JSON では ±∞ を文字にする（JSON.stringify は null にしてしまうため） */
function jsonNumber(_key, v) {
  if (v === Infinity || v === -Infinity) return String(v);
  return v;
}

/** 使い方を出して終了する */
function usage(msg) {
  console.error(`${msg}\n使い方: node tools/sound-meter.mjs [--wav ファイル...] [--json]`);
  process.exit(1);
}

/** 引数を読んで、測って、出す */
function main(argv) {
  const json = argv.includes('--json');
  const wavMode = argv.includes('--wav');
  const files = argv.filter((a) => !a.startsWith('--'));
  if (!wavMode && files.length > 0) usage('ファイルを測るには --wav を付けてください');
  if (wavMode && files.length === 0) usage('--wav のあとに WAV ファイルを指定してください');
  const mode = wavMode ? 'wav' : 'se';
  const rows = wavMode ? files.map(wavRow) : seSounds().map(seRow);
  if (json) {
    const { failed, checked } = tally(rows);
    console.log(JSON.stringify({ mode, rows, failed, checked }, jsonNumber, 2));
  } else {
    console.log(toMarkdown(mode, rows));
  }
}

main(process.argv.slice(2));
