#!/usr/bin/env node
// ゴールデン画像（P4）：固定条件で 3 枚を撮り、2 回撮って画素が一致するかと、明度ヒストグラムを出す。
//   NODE_PATH=$(npm root -g) node tools/golden.mjs [--out <フォルダ>]
//   既定の出力先は OS の一時フォルダの w1-golden/（リポジトリの中には保存しない。中を指定すると止める）
//   出力：<名前>.png（カラー）と <名前>-gray.png（色を落とした版）。終了コード 1 は画素の不一致またはページのエラー
//
// 撮り方（固定条件）：
//   - seed は 1（?seed=1）。既定の調整値（?t= は付けない）。DPR 1、#frame（390×844）だけを撮る
//   - 時刻：ページの performance.now と requestAnimationFrame を仮想時計に差し替える（読み込みより前に差し込む）。
//     1 フレーム = 1/60 秒で 60 フレーム進めてから撮る（state.time = 1.0 s）。実時間には依存しない
//   - 乱数：Math.random を固定の seed の乱数に差し替える（render/effects/post.js の粒状感が使う）。状態の乱数は seed で固定済み
//   - 焦点：既定の 8m（src/core/state.js の INITIAL_FOCUS）から、canvas に送る合成の wheel イベントで合わせる。
//     ぼかしと同じ式（src/input/gestures.js の 140px＝e 倍）で deltaY を求め、合わせた後に焦点を読み直して確かめる
//   - 3 枚：人に焦点 2m ／ 奥にぼけ 8m（焦点 8m のまま）／ 足跡が見える 1.5m
//   - 同じ条件で 2 回、それぞれ新しいページを読み込んで撮る。1 回目を保存し、2 回目と画素を比べる
//
// 明度：色を落とした版の R 成分（R=G=B なので明度そのもの）で 0〜255 を 16 区間（各 16 段階）に数える。
// 比較・グレースケール化は、ブラウザの canvas で行う（PNG の復号に外部パッケージを使わない）。
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const W1 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = path.resolve(W1, '../../..');
const SEED = 1;
const DEFAULT_FOCUS = 8; // src/core/state.js の INITIAL_FOCUS
const PX_PER_EFOLD = 140; // src/input/gestures.js と同じ（焦点の対数の動き）
const TICKS = 60; // 仮想時計で 60 フレーム（1 秒）
const VIEWPORT = { width: 1000, height: 900 };
const PIXELS = 390 * 844;
const SCENES = [
  { name: 'person-2m', label: '人に焦点', focus: 2 },
  { name: 'far-8m', label: '奥にぼけ', focus: 8 },
  { name: 'trail-1.5m', label: '足跡が見える', focus: 1.5 },
];

/** 引数：--out <フォルダ>。リポジトリの中を指定したら止める（ゴールデン画像はリポジトリに置かない） */
function parseArgs(argv) {
  const i = argv.indexOf('--out');
  const out = i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : path.join(os.tmpdir(), 'w1-golden');
  if (out === REPO_ROOT || out.startsWith(REPO_ROOT + path.sep))
    throw new Error(`リポジトリの中には保存しません: ${out}`);
  return { out };
}

/** W1 フォルダだけを静的に配信する（check-visual.mjs と同じ） */
function serveW1() {
  const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url ?? '/', 'http://localhost').pathname;
    const file = path.join(W1, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(W1 + path.sep) || !fs.existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html' : 'text/javascript' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/**
 * ページに差し込む：仮想時計と乱数の固定（ページのスクリプトより前に動く）。
 * 合わせて __goldenTick(n) を公開し、n フレーム進めて登録された rAF の処理を呼ぶ。
 * @param {number} rngSeed
 */
function installFixedClock(rngSeed) {
  let vt = 0;
  let nextId = 1;
  let pending = new Map();
  let a = rngSeed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  performance.now = () => vt;
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    pending.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    pending.delete(id);
  };
  globalThis.__goldenTick = (frames) => {
    for (let i = 0; i < frames; i++) {
      vt += 1000 / 60;
      const due = [...pending.values()];
      pending = new Map();
      for (const cb of due) cb(vt);
    }
  };
}

/**
 * 1 回ぶん撮る：新しいページで読み込み、焦点を合わせ、仮想時計を進めて #frame を撮る。
 * @param {import('playwright').Browser} browser
 * @param {string} url
 * @param {number} focus
 * @returns {Promise<{ png: string, errors: string[], focus: number }>} png は base64
 */
async function captureOnce(browser, url, focus) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    await context.addInitScript(installFixedClock, SEED);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.__w1 === 'object', null, { polling: 50 });
    if (focus !== DEFAULT_FOCUS) {
      const deltaY = PX_PER_EFOLD * Math.log(DEFAULT_FOCUS / focus);
      await page.evaluate((dy) => {
        const canvas = globalThis.document.getElementById('game');
        canvas?.dispatchEvent(new globalThis.WheelEvent('wheel', { deltaY: dy, deltaMode: 0 }));
      }, deltaY);
    }
    await page.evaluate((n) => globalThis.__goldenTick(n), TICKS);
    const actual = await page.evaluate(() => globalThis.__w1.state.player.focus);
    const png = await page.locator('#frame').screenshot();
    return { png: png.toString('base64'), errors, focus: actual };
  } finally {
    await context.close();
  }
}

/**
 * ブラウザ内で実行する：2 枚の画素の不一致数、色を落とした版、明度の集計（平均・5%点・95%点・256 段階の度数）。
 * canvas で復号するので、外部の PNG 復号パッケージを使わない。
 * @param {[string, string]} pair 1 回目と 2 回目の PNG（base64）
 */
async function inspectInPage([a, b]) {
  /** @param {string} b64 */
  const load = async (b64) => {
    const img = new globalThis.Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    return img;
  };
  /**
   * @param {HTMLImageElement} img
   * @param {string} filter
   */
  const pixelsOf = (img, filter) => {
    const c = globalThis.document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
    g.filter = filter;
    g.drawImage(img, 0, 0);
    return { canvas: c, data: g.getImageData(0, 0, c.width, c.height).data };
  };
  /** @param {Uint8ClampedArray} x @param {Uint8ClampedArray} y */
  const countMismatch = (x, y) => {
    let n = 0;
    for (let i = 0; i < x.length; i += 4) {
      if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2] || x[i + 3] !== y[i + 3]) n++;
    }
    return n;
  };
  const imgA = await load(a);
  const imgB = await load(b);
  const colorA = pixelsOf(imgA, 'none');
  const colorB = pixelsOf(imgB, 'none');
  const grayA = pixelsOf(imgA, 'grayscale(1)');
  // 明度の度数：色を落とした版の R 成分（R=G=B）
  const counts = new Array(256).fill(0);
  for (let i = 0; i < grayA.data.length; i += 4) counts[grayA.data[i]]++;
  const total = counts.reduce((s, n) => s + n, 0);
  const mean = counts.reduce((s, n, v) => s + n * v, 0) / total;
  const pct = (q) => {
    let cum = 0;
    for (let v = 0; v < 256; v++) {
      cum += counts[v];
      if (cum >= q * total) return v;
    }
    return 255;
  };
  return {
    mismatch: countMismatch(colorA.data, colorB.data),
    total,
    mean,
    p5: pct(0.05),
    p95: pct(0.95),
    counts,
    grayPng: grayA.canvas.toDataURL('image/png').slice(22),
  };
}

/**
 * 1 つの場面を 2 回撮って比べ、1 回目の画像を保存する。
 * @param {{ browser: import('playwright').Browser, analysis: import('playwright').Page, url: string, out: string }} env
 * @param {{ name: string, label: string, focus: number }} scene
 */
async function shootScene(env, scene) {
  const first = await captureOnce(env.browser, env.url, scene.focus);
  const second = await captureOnce(env.browser, env.url, scene.focus);
  const errors = [...first.errors, ...second.errors];
  const r = await env.analysis.evaluate(inspectInPage, [first.png, second.png]);
  fs.writeFileSync(path.join(env.out, `${scene.name}.png`), Buffer.from(first.png, 'base64'));
  fs.writeFileSync(path.join(env.out, `${scene.name}-gray.png`), Buffer.from(r.grayPng, 'base64'));
  return { ...scene, ...r, focus: first.focus, errors };
}

/** 16 区間（各 16 段階）の度数 @param {number[]} counts */
function binsOf(counts) {
  const bins = new Array(16).fill(0);
  counts.forEach((n, v) => {
    bins[v >> 4] += n;
  });
  return bins;
}

/** 1 枚ぶんの表（日本語）。明度は色を落とした版の 0〜255 */
function tableOf(row) {
  const head = [
    `== ${row.name}（${row.label}・焦点 ${row.focus}m）==`,
    `一致しない画素数: ${row.mismatch} / ${PIXELS}`,
    `平均: ${row.mean.toFixed(1)}  5%点: ${row.p5}  95%点: ${row.p95}`,
    '明度区間     画素数     割合',
  ];
  const lines = binsOf(row.counts).map((n, i) => {
    const range = `${String(i * 16).padStart(3)}-${String(i * 16 + 15).padStart(3)}`;
    return `${range}  ${String(n).padStart(9)}  ${((100 * n) / row.total).toFixed(2).padStart(6)}%`;
  });
  return [...head, ...lines].join('\n');
}

async function main() {
  const { out } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(out, { recursive: true });
  const { chromium } = require('playwright');
  const server = await serveW1();
  const url = `http://127.0.0.1:${server.address().port}/index.html?seed=${SEED}&count=0`;
  const browser = await chromium.launch();
  const rows = [];
  try {
    const env = { browser, analysis: await browser.newPage(), url, out };
    for (const scene of SCENES) rows.push(await shootScene(env, scene));
  } finally {
    await browser.close();
    server.close();
  }
  for (const row of rows) console.log(tableOf(row) + '\n');
  console.log(`出力先: ${out}`);
  const bad = rows.filter((r) => r.mismatch > 0 || r.errors.length > 0);
  if (bad.length) {
    console.error(`不一致またはページのエラー: ${bad.map((r) => r.name).join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
