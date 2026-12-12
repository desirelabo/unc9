// ポスター見本の生成（検討用。ゲーム本体は変えない）。
// 1) ゲームの今の画面（seed=1、dsf 2）を撮って base-frame.png に保存
// 2) 案 A〜D を、その画面の右の壁に透視で貼った見本（overlay-X.png）と、紙単体（poster-X.png）を描く
// 3) 文字の大きさと距離の表、ぼけ量の表を計算して posters-metrics.json に書く
// 実行：node /home/user/unc9/planning/mocks/posters/build-posters.mjs
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = '/home/user/unc9/planning/proto/w1';
const require = createRequire(path.join(GAME, 'package.json'));
const { chromium } = require('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

/** /game/ は proto/w1 を、/mock/ はこのフォルダを配る（読み取りだけ） */
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  let root;
  let rel;
  if (u.pathname.startsWith('/game/')) {
    root = GAME;
    rel = u.pathname.slice(6);
  } else if (u.pathname.startsWith('/mock/')) {
    root = HERE;
    rel = u.pathname.slice(6);
  } else {
    res.writeHead(404).end();
    return;
  }
  const file = path.normalize(path.join(root, rel || 'index.html'));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
try {
  // 1) 今の画面
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/game/index.html?seed=1&sound=0&dev=0`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const framePath = path.join(HERE, 'base-frame.png');
  await page.locator('#frame').screenshot({ path: framePath });
  if (errors.length) console.warn('game page errors:', errors);

  // 2) 見本
  const ids = ['A', 'B', 'C', 'D'];
  const info = {};
  for (const id of ids) {
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => m.type() === 'warning' && errs.push(m.text()));
    await p.goto(`${base}/mock/overlay.html?concept=${id}&mode=overlay`);
    await p.waitForFunction(() => window.__result || window.__error, null, { timeout: 30000 });
    const err = await p.evaluate(() => window.__error ?? null);
    if (err) throw new Error(`${id} overlay: ${err}`);
    info[id] = await p.evaluate(() => window.__info);
    const url = await p.evaluate(() => window.__result);
    await writeFile(path.join(HERE, `overlay-${id}.png`), Buffer.from(url.split(',')[1], 'base64'));

    const f = await ctx.newPage();
    await f.goto(`${base}/mock/overlay.html?concept=${id}&mode=flat`);
    await f.waitForFunction(() => window.__result || window.__error, null, { timeout: 30000 });
    const ferr = await f.evaluate(() => window.__error ?? null);
    if (ferr) throw new Error(`${id} flat: ${ferr}`);
    const furl = await f.evaluate(() => window.__result);
    await writeFile(path.join(HERE, `poster-${id}.png`), Buffer.from(furl.split(',')[1], 'base64'));
    if (errs.length) console.warn(id, 'messages:', errs);
    await p.close();
    await f.close();
  }

  // 3) 表（文字の大きさと距離、ぼけ量）。人の背丈 1.7m = 330px の縮尺から計算
  const PX_PER_M = (r) => (PERSON_HEIGHT_PX / 1.7) / r; // 画面 px / m（奥行き r m の位置）
  const PERSON_HEIGHT_PX = 330;
  const dzs = [3.6, 6, 10, 13];
  const charH = [0.12, 0.2, 0.3, 0.5];
  const readability = charH.map((h) => ({
    charHeightM: h,
    px: dzs.map((dz) => Number((h * PX_PER_M(dz)).toFixed(1))),
  }));
  const focuses = [1, 2, 3.6, 8];
  const blur = (strength, dz, focus) => Number(Math.min(12, strength * Math.abs(1 / dz - 1 / focus)).toFixed(2));
  const blurTable = [5, 14].map((st) => ({
    strength: st,
    rows: focuses.map((f) => ({ focus: f, px: dzs.map((dz) => blur(st, dz, f)) })),
  }));
  const metrics = { dzs, readability, blurTable, overlayInfo: info };
  await writeFile(path.join(HERE, 'posters-metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify({ readability, blurTable, overlayInfo: info }, null, 1));
  if (errors.length) console.log('game errors:', errors.length);
} finally {
  await browser.close();
  server.close();
}

void pathToFileURL;
