#!/usr/bin/env node
// 自動確認：試作を Playwright で動かし、画面（0・10・30 秒）と速さ・console エラー・state を記録する。
//   node tools/check-visual.mjs                       既定の調整値・seed 1
//   node tools/check-visual.mjs --t crowdCount:10     自動調整の結果（?t=）を画面で確かめる
//   node tools/check-visual.mjs --seed 3              別の展開を確かめる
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

/** rAF の呼び出し回数を数える（ページの読み込みより前に差し込む） */
const FRAME_COUNTER = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__frames = 0;
  window.requestAnimationFrame = (cb) => raf((t) => { window.__frames++; cb(t); });
})();`;

/** @param {import('playwright').Page} page */
function readState(page) {
  return page.evaluate(() => {
    const { state, tunables } = globalThis.__w1;
    return {
      now: performance.now(),
      frames: globalThis.__frames,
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

/** @param {{ t?: string, seed?: string }} opts */
async function check({ t, seed }) {
  const { chromium } = require('playwright');
  const server = await serveW1();
  const params = new URLSearchParams();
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
    };
  } finally {
    await browser.close();
    server.close();
  }
}

async function main() {
  const report = await check(parseArgs(process.argv.slice(2)));
  fs.writeFileSync(path.join(OUT, 'visual-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ fps: report.fps, consoleErrors: report.consoleErrors.length, out: OUT }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
