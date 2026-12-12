// 方式 B の撮影：ローカル HTTP で index.html と three.js（/tmp/organic-3d/node_modules）を配り、Playwright で PNG を書く。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/src/organic-3d/render.mjs [fps]
// fps 引数を渡すと、CPU を 4 倍遅くした条件で描画時間（ms/フレーム）も測る。
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const MOCKS = path.resolve(HERE, '../..');
const OUT = path.join(MOCKS, 'organic');
const THREE_ROOT = '/tmp/organic-3d/node_modules/three';
const SHARED = path.join(MOCKS, 'src');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mjs': 'text/javascript' };

function serve() {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = null;
      if (url === '/' || url === '/index.html') file = path.join(HERE, 'index.html');
      else if (url.startsWith('/scene/')) file = path.join(HERE, url.slice('/scene/'.length));
      else if (url.startsWith('/shared/')) file = path.join(SHARED, url.slice('/shared/'.length));
      else if (url.startsWith('/three/')) file = path.join(THREE_ROOT, url.slice('/three/'.length));
      if (!file || !existsSync(file) || statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

const JOBS = [
  { name: 'B-mono', variant: 'mono', mode: 'scene' },
  { name: 'B-color', variant: 'color', mode: 'scene' },
  { name: 'closeup-B-person', variant: 'mono', mode: 'closeup-person' },
  { name: 'closeup-B-shoes', variant: 'mono', mode: 'closeup-shoes' },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = {};
  try {
    for (const job of JOBS) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(`${base}/?variant=${job.variant}&mode=${job.mode}`);
      await page.waitForFunction(() => window.__ready === true || window.__err, null, { timeout: 120000 });
      const dataUrl = await page.evaluate(() => window.renderShot());
      const file = path.join(OUT, `${job.name}.png`);
      writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      report[job.name] = { file, errors: errs.slice(0, 5) };
      console.log('wrote', file, errs.length ? `errors: ${errs.slice(0, 3).join(' | ')}` : '');
      await page.close();
    }
    // 描画時間の計測（CPU を 4 倍遅くする。fps の目安として、1 フレームの描画の平均）
    if (process.argv[2] === 'perf') {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
      const cdp = await page.context().newCDPSession(page);
      await page.goto(`${base}/?variant=mono&mode=scene`);
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const ms = await page.evaluate(() => {
        const t0 = performance.now();
        const n = 20;
        for (let i = 0; i < n; i++) window.renderShot();
        return (performance.now() - t0) / n;
      });
      report.perfCpu4xMsPerFrame = ms.toFixed(1);
      console.log('perf (CPU 4x, includes readback):', ms.toFixed(1), 'ms/frame');
      await page.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
