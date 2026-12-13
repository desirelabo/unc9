#!/usr/bin/env node
// 自動確認：試作を Playwright で動かし、画面（0・10・30 秒）と速さ・console エラー・state を記録する。
//   node tools/check-visual.mjs                       既定の調整値・seed 1
//   node tools/check-visual.mjs --t crowdCount:10     自動調整の結果（?t=）を画面で確かめる
//   node tools/check-visual.mjs --seed 3              別の展開を確かめる
// 速さは 2 通り：平均 fps（30 秒窓）と、4 条件（DPR 1・2 × CPU 絞りなし・4 倍）の frame time（5 秒窓）
// 出力先：../../mocks/proto-w1/（visual-0s.png, visual-10s.png, visual-30s.png, visual-report.json）
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const W1 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(W1, '../../mocks/proto-w1');
const WINDOW_SEC = 30;
const SHOT_SECS = [0, 10, 30];
// frame time を測る窓（秒）と、測る条件（deviceScaleFactor と CPU 絞りの倍率。1 は絞りなし）
const PERF_SEC = 5;
const PERF_CONDITIONS = [
  { dpr: 1, cpu: 1 },
  { dpr: 1, cpu: 4 },
  { dpr: 2, cpu: 1 },
  { dpr: 2, cpu: 4 },
];
// 390px の枠の右にデバッグパネル（240px）が重ならない幅にする
const VIEWPORT = { width: 1000, height: 900 };
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
};

/** @param {string[]} argv */
function parseArgs(argv) {
  const opts = { t: undefined, seed: undefined };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    if (!(key in opts) || argv[i + 1] === undefined) throw new Error(`引数が不正: ${argv[i]}`);
    opts[key] = argv[i + 1];
  }
  return opts;
}

/** W1 フォルダだけを静的に配信する */
function serveW1() {
  const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (urlPath === '/favicon.ico') return void res.writeHead(204).end();
    const file = path.join(W1, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(W1 + path.sep) || !fs.existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 開始（startMs）から sec 秒たつまで待つ */
const waitUntil = (startMs, sec) => sleep(Math.max(0, startMs + sec * 1000 - Date.now()));

/** rAF の呼び出し時刻を記録する（ページの読み込みより前に差し込む）。件数が frame 数になる */
const FRAME_COUNTER = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__stamps = [];
  window.requestAnimationFrame = (cb) => raf((t) => { window.__stamps.push(performance.now()); cb(t); });
})();`;

/** @param {import('playwright').Page} page */
function readState(page) {
  return page.evaluate(() => {
    const { state, tunables } = globalThis.__w1;
    return {
      now: performance.now(),
      frames: globalThis.__stamps.length,
      stepped: state.player.stepped,
      elapsedSec: state.time,
      phase: state.phase,
      tunables,
    };
  });
}

const round1 = (x) => Math.round(x * 10) / 10;

/** @param {{ now: number, frames: number }} begin @param {{ now: number, frames: number }} end */
function measureFps(begin, end) {
  const sec = (end.now - begin.now) / 1000;
  return {
    durationSec: round1(sec),
    frames: end.frames - begin.frames,
    fps: round1((end.frames - begin.frames) / sec),
  };
}

/** フレーム間隔（ms）の p50・p95 と平均 fps。begin は窓の開始時刻、end は窓の終わりの時刻と rAF 時刻の列 */
function frameStats(begin, end) {
  const times = [begin, ...end.stamps];
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .sort((a, b) => a - b);
  const pick = (q) => round1(gaps[Math.min(gaps.length - 1, Math.ceil(q * gaps.length) - 1)]);
  return {
    p50: pick(0.5),
    p95: pick(0.95),
    fps: round1(end.stamps.length / ((end.now - begin) / 1000)),
  };
}

/** 1 条件を測る：新しい文脈（DPR）でページを開き、CPU 絞りを掛けて PERF_SEC 秒の rAF を記録する */
async function measurePerf(browser, url, { dpr, cpu }) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: dpr });
  try {
    await context.addInitScript(FRAME_COUNTER);
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.__w1 === 'object');
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const begin = await page.evaluate(() => {
      globalThis.__stamps = [];
      return performance.now();
    });
    await sleep(PERF_SEC * 1000);
    const end = await page.evaluate(() => ({ now: performance.now(), stamps: globalThis.__stamps }));
    return { dpr, cpu, ...frameStats(begin, end) };
  } finally {
    await context.close();
  }
}

/** 4 条件を順に測る（同じ展開・同じ URL で、条件だけを変える） */
async function measureAllPerf(browser, url) {
  const perf = [];
  for (const condition of PERF_CONDITIONS) perf.push(await measurePerf(browser, url, condition));
  return perf;
}

/** @param {{ t?: string, seed?: string }} opts */
async function check({ t, seed }) {
  const { chromium } = require('playwright');
  const server = await serveW1();
  const params = new URLSearchParams({ count: '0' }); // 開始カウントは飛ばす
  if (t !== undefined) params.set('t', t);
  if (seed !== undefined) params.set('seed', seed);
  const query = params.toString() ? `?${params.toString()}` : '';
  const url = `http://127.0.0.1:${server.address().port}/index.html${query}`;
  const consoleErrors = [];
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    await context.addInitScript(FRAME_COUNTER);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.__w1 === 'object');
    fs.mkdirSync(OUT, { recursive: true });
    const begin = await readState(page);
    const start = Date.now();
    const frame = page.locator('#frame');
    const shotsAtSec = [];
    const shoot = async (sec) => {
      shotsAtSec.push(round1((Date.now() - start) / 1000));
      await frame.screenshot({ path: path.join(OUT, `visual-${sec}s.png`) });
    };
    await shoot(SHOT_SECS[0]);
    await waitUntil(start, SHOT_SECS[1]);
    await shoot(SHOT_SECS[1]);
    await waitUntil(start, WINDOW_SEC);
    const end = await readState(page);
    await shoot(SHOT_SECS[2]);
    const perf = await measureAllPerf(browser, url);
    return {
      url,
      t: t ?? null,
      seed: seed ?? null,
      ...measureFps(begin, end),
      screenshots: SHOT_SECS.map((s) => `visual-${s}s.png`),
      // 撮影した実時刻（秒）。画面が重いと 10・30 秒の印より遅れるため、実際の時刻を残す
      shotsAtSec,
      consoleErrors,
      stepped: end.stepped,
      elapsedSec: end.elapsedSec,
      phase: end.phase,
      tunables: end.tunables,
      // 条件ごとの frame time（p50・p95, ms）と平均 fps
      perf,
    };
  } finally {
    await browser.close();
    server.close();
  }
}

async function main() {
  const report = await check(parseArgs(process.argv.slice(2)));
  fs.writeFileSync(path.join(OUT, 'visual-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(
    JSON.stringify({
      fps: report.fps,
      perf: report.perf,
      consoleErrors: report.consoleErrors.length,
      out: OUT,
    }),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
