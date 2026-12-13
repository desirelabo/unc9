#!/usr/bin/env node
// 速さの計測（作業者の道具）。shot.mjs と同じ配り方で、rAF の fps・p50・p95 を測る。
//   node tools/fps.mjs --runs 1
//   引数：--dpr（既定 2）、--cpu（CPU 絞りの倍率。既定 4。1 は絞りなし）、--sec（測る秒。既定 1.5、上限 3）、
//         --runs（測る回数。既定 2）、--root（配るフォルダ。既定は planning/proto/w1）、
//         --query（ページの URL の条件。既定 dev=0&sound=0&count=0。人数などは t=crowdCount:20 のように足す）
// 出力：1 回ごとに 1 行、最後に平均の 1 行。ページは通常の時計で開く（仮想時計は使わない）。
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_ROOT, VIEWPORT, guardTimeLimit, loadChromium, readOptions, startServer } from './shot.mjs';

const DEFAULT_SEC = 1.5;
const MAX_SEC = 3;

const round1 = (x) => Math.round(x * 10) / 10;

/** 正の数を読む。0 以下や数でない値は止める */
function positive(text, name) {
  const n = Number(text);
  if (!(n > 0)) throw new Error(`${name} が不正: ${text}`);
  return n;
}

/** --sec を読む。既定 1.5 秒、上限は 3 秒（3 を超える値は 3 にする） */
export function parseSec(text) {
  if (text === undefined) return DEFAULT_SEC;
  return Math.min(positive(text, '--sec'), MAX_SEC);
}

/** fps の引数を読み、既定値を補う */
function parseFpsArgs(argv) {
  const o = readOptions(argv);
  return {
    dpr: positive(o.dpr ?? 2, '--dpr'),
    cpu: positive(o.cpu ?? 4, '--cpu'),
    sec: parseSec(o.sec),
    runs: Math.floor(positive(o.runs ?? 2, '--runs')),
    root: path.resolve(o.root ?? DEFAULT_ROOT),
    query: o.query ?? 'dev=0&sound=0&count=0',
  };
}

/** rAF の時刻（ms の列）から fps・p50・p95（ms）を出す。p50・p95 は最近傍順位 */
export function frameStats(stamps) {
  const gaps = stamps
    .slice(1)
    .map((t, i) => t - stamps[i])
    .sort((a, b) => a - b);
  const pick = (q) => gaps[Math.min(gaps.length - 1, Math.ceil(q * gaps.length) - 1)];
  const spanSec = (stamps.at(-1) - stamps[0]) / 1000;
  return { fps: round1(gaps.length / spanSec), p50: round1(pick(0.5)), p95: round1(pick(0.95)) };
}

/** 複数回の平均（fps・p50・p95 をそれぞれ平均する） */
function averageStats(list) {
  const mean = (key) => round1(list.reduce((s, r) => s + r[key], 0) / list.length);
  return { fps: mean('fps'), p50: mean('p50'), p95: mean('p95') };
}

/** ページの中で rAF の時刻を ms だけ集める（ページに渡す関数なので、Node 側の変数を使わない） */
function collectFrames(ms) {
  return new Promise((resolve) => {
    const stamps = [];
    const start = globalThis.performance.now();
    const tick = (t) => {
      stamps.push(t);
      if (globalThis.performance.now() - start < ms) globalThis.requestAnimationFrame(tick);
      else resolve(stamps);
    };
    globalThis.requestAnimationFrame(tick);
  });
}

/** 1 回ぶん測る。新しい文脈（DPR）で開き、CPU 絞りを掛けて sec 秒の rAF を集める */
async function measureOnce(browser, url, opts) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: opts.dpr });
  try {
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.__w1 === 'object');
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.cpu });
    const stamps = await page.evaluate(collectFrames, opts.sec * 1000);
    return frameStats(stamps);
  } finally {
    await context.close();
  }
}

/** 1 行の表示 */
const line = (label, s) => `${label}  fps ${s.fps}  p50 ${s.p50} ms  p95 ${s.p95} ms`;

/** 計測の本体。ブラウザとサーバーは、ここで起動したものだけを閉じる */
async function runFps(opts) {
  const server = await startServer(opts.root);
  const browser = await loadChromium().launch();
  try {
    const url = `${server.url}/index.html?${opts.query}`;
    const results = [];
    for (let i = 1; i <= opts.runs; i++) {
      const s = await measureOnce(browser, url, opts);
      results.push(s);
      console.log(line(`${i}回目 dpr ${opts.dpr} cpu ${opts.cpu}倍`, s));
    }
    console.log(line(`平均（${opts.runs}回）`, averageStats(results)));
  } finally {
    await browser.close();
    server.close();
  }
}

function main() {
  guardTimeLimit();
  runFps(parseFpsArgs(process.argv.slice(2))).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

// テストから import されたときは実行しない（直接起動したときだけ計測する）
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
