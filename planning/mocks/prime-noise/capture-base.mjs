// 今のゲーム画面（#frame）を撮って base PNG にする。ゲームのコードは変えない。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/prime-noise/capture-base.mjs <出力PNG> [待ち時間ms]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const ROOT = '/home/user/unc9/planning/proto/w1';
const OUT = process.argv[2];
const WAIT = Number(process.argv[3] ?? 2500);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = createServer(async (req, res) => {
  const p = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html?seed=1&sound=0&dev=0`, { waitUntil: 'load' });
  await page.waitForTimeout(WAIT);
  await page.locator('#frame').screenshot({ path: OUT });
  console.log(JSON.stringify({ out: OUT, errors }));
} finally {
  await browser.close();
  server.close();
}
