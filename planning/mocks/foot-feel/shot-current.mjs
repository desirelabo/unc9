// 今のゲーム画面（#frame）を Playwright の Chromium で撮る。ゲームのコードは変えない。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const ROOT = '/home/user/unc9/planning/proto/w1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mjs': 'text/javascript' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html?seed=1&sound=0&dev=0`, { waitUntil: 'load' });
  await page.waitForTimeout(Number(process.env.WAIT_MS ?? 6500));
  const out = process.argv[2] ?? '/home/user/unc9/planning/mocks/foot-feel/current-frame.png';
  await page.locator('#frame').screenshot({ path: out });
  console.log('saved', out, 'errors', errors.length ? errors : 'none');
} finally {
  await browser.close();
  server.close();
}
