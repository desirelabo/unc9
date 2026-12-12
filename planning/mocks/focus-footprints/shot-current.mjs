// 今の画面を撮る（ゲームのコードは変えない）。Node の http で proto/w1 を配り、Playwright で #frame を撮る。
// 使い方: node shot-current.mjs <出力PNG> <秒> [追加の ?t= 値]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const W1 = '/home/user/unc9/planning/proto/w1';
const out = process.argv[2];
const sec = Number(process.argv[3] ?? 6.5);
const extra = process.argv[4] ? `&t=${process.argv[4]}` : '';
const srv = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  const f = path.join(W1, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return void r.writeHead(404).end();
  r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
pg.on('pageerror', (e) => console.log('ERR', e.message));
await pg.clock.install({ time: 0 });
await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?seed=1&sound=0&dev=0${extra}`);
await pg.clock.runFor(sec * 1000);
await pg.locator('#frame').screenshot({ path: out });
await b.close();
srv.close();
console.log('ok', out);
