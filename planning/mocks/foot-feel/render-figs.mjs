// 見本画像（図 1〜4）を Playwright の Chromium で描いて PNG にする。ゲームのコードは読まない・変えない。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const DIR = '/home/user/unc9/planning/mocks/foot-feel';
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = path.join(DIR, decodeURIComponent(u.pathname === '/' ? '/render.html' : u.pathname));
  if (!p.startsWith(DIR) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const jobs = [
  ['fig1', 'fig1-current-overlay.png'],
  ['fig2', 'fig2-topview.png'],
  ['fig3', 'fig3-proposals.png'],
  ['fig4', 'fig4-proposal2-over-game.png'],
];
const browser = await chromium.launch();
try {
  for (const [fig, name] of jobs) {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}/render.html?fig=${fig}`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.title !== '' && document.title !== document.querySelector('title')?.dataset?.x, null, { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => /^(done|error)/.test(document.title), null, { timeout: 15000 });
    const title = await page.title();
    if (title.startsWith('error')) throw new Error(`${fig}: ${title} ${errors.join(' | ')}`);
    await page.locator('canvas').screenshot({ path: path.join(DIR, name) });
    console.log('saved', path.join(DIR, name), errors.length ? errors : '');
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
