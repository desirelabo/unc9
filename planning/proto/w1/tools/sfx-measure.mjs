#!/usr/bin/env node
// 【AG-7 担当】ゲーム本体の効果音（sfx.js の createSfx と、music.js の拾う音）の「本物の波形」を測る道具。
//   node tools/sfx-measure.mjs [--json]
// Node には Web Audio がないので、Playwright の Chromium で src を配り、ページ内の OfflineAudioContext で
// 音を 1 つずつ別々に描き、Node へ戻して sound-meter-lib の measure・judge（SE_NORMS）で測る。外部通信はしない。
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { startServer } from './shot.mjs';
import { SE_NORMS, judge, measure } from './sound-meter-lib.mjs';
import { renderInPage } from './sfx-measure-page.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 48000; // 標本化周波数 [Hz]
const SECONDS = 3; // 1 音あたりの長さ（残響の尾まで入れる）
const AT = 0.05; // 音を鳴らす時刻 [s]
const SEED = 1;
const MASTER_GAIN = 0.8; // engine.js の全体音量と同じ値（読むだけの src を import できないため写す）

/** 測る音の一覧。pickup は music.js の拾う音（pickReal は kind を区別せず、鍵盤の音 2 つを鳴らす） */
const SOUNDS = [
  { name: 'focusTick near', cue: { type: 'focusTick', dir: 'near' } },
  { name: 'focusTick far', cue: { type: 'focusTick', dir: 'far' } },
  { name: 'stepFake', cue: { type: 'stepFake' } },
  { name: 'spotted', cue: { type: 'spotted' } },
  { name: 'countdown 5', cue: { type: 'countdown', sec: 5 } },
  { name: 'countdown 3', cue: { type: 'countdown', sec: 3 } },
  { name: 'caught', cue: { type: 'caught' } },
  { name: 'failed', cue: { type: 'failed' } },
  { name: 'pickReal（music.pickup）', pickup: true },
];

/** 表の列（sound-meter.mjs と同じ） */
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

const fmtNum = (v) => (v === -Infinity ? '−∞' : v === Infinity ? '∞' : v.toFixed(1));

/** 1 セル：数値の後ろに、判定した項目だけ ✓ か ✗ を付ける */
function cell(row, key) {
  const v = fmtNum(row.metrics[key]);
  return key in row.judged ? `${v} ${row.judged[key] ? '✓' : '✗'}` : v;
}

/** Chromium で全部の音を描いて測る。サーバとブラウザは必ず閉じる */
async function renderAll() {
  const chromium = createRequire(import.meta.url)('playwright').chromium;
  const server = await startServer(ROOT);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${server.url}/vitest.config.js`);
    const rows = [];
    for (const s of SOUNDS) {
      const arg = {
        cue: s.cue ?? null,
        pickup: Boolean(s.pickup),
        rate: RATE,
        seconds: SECONDS,
        seed: SEED,
        at: AT,
        masterGain: MASTER_GAIN,
      };
      const samples = Float32Array.from(await page.evaluate(renderInPage, arg));
      const metrics = measure(samples, RATE);
      rows.push({ name: s.name, metrics, judged: judge(SE_NORMS, metrics) });
    }
    return rows;
  } finally {
    await browser.close();
    server.close();
  }
}

/** 規範を外した項目の一覧（行 × 項目） */
function misses(rows) {
  return rows.flatMap((r) =>
    Object.entries(r.judged)
      .filter(([, ok]) => !ok)
      .map(([key]) => {
        const n = SE_NORMS.find((x) => x.key === key);
        return `- ${r.name}: ${n.label} ${fmtNum(r.metrics[key])}（規範 ${n.min} 〜 ${n.max}）`;
      }),
  );
}

function toMarkdown(rows) {
  const checked = rows.reduce((n, r) => n + Object.keys(r.judged).length, 0);
  const bad = misses(rows);
  const head = `| 音 | ${COLUMNS.map((c) => c.head).join(' | ')} |`;
  const body = rows.map((r) => `| ${r.name} | ${COLUMNS.map((c) => cell(r, c.key)).join(' | ')} |`);
  return [
    `# 効果音の本物の波形の測定（規範: SE_NORMS）\n\n${RATE} Hz・シード ${SEED}・時刻 ${AT} 秒に 1 音ずつ別々に描き、左右平均のモノで測った。`,
    '経路は本物：music.js の sfxIn・reverbIn（残響を含む）→ 軟クリップ → 全体音量 0.8（engine.js と同じ）。BGM は鳴らさない。',
    'sfx.js（鍵盤の音・部分音を並べた音を直接組む）と patches.js（renderPatch の波形）は別の仕組みで、sound-meter.mjs の表は後者。',
    'pickReal は music.js の仕組みで kind を区別せず鳴るため 1 行（4 種の別はない）。sidestep・slowStart・restart は鳴らさない仕様なので除外。',
    '',
    head,
    `|${'---|'.repeat(COLUMNS.length + 1)}`,
    ...body,
    '',
    '規範を外した項目:',
    ...(bad.length ? bad : ['- なし']),
    '',
    `不合格の数／項目の数: ${bad.length}／${checked}`,
  ].join('\n');
}

const rows = await renderAll();
if (process.argv.includes('--json')) {
  const bad = misses(rows);
  const checked = rows.reduce((n, r) => n + Object.keys(r.judged).length, 0);
  console.log(
    JSON.stringify(
      { rows, failed: bad.length, checked },
      (_k, v) => (Math.abs(v) === Infinity ? String(v) : v),
      2,
    ),
  );
} else {
  console.log(toMarkdown(rows));
}
