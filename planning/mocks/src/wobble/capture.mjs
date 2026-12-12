// 揺れの比較の撮影と編集。Playwright で wobble-scene.js を開き、コマを 1 つずつ描いて PNG にする。
// 使い方：NODE_PATH=$(npm root -g) node capture.mjs [ケース名,ケース名,...]  （省略で全ケース）
// three.js は /tmp/organic-3d/node_modules/three を使う（リポジトリには入れない）。
// コマの中間ファイルはリポジトリの外（FRAMES_DIR）に置く。成果物は planning/mocks/wobble/ に出す。
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PLANNING = path.resolve(HERE, '../../..');
const OUT = path.join(PLANNING, 'mocks/wobble');
const FRAMES = process.env.FRAMES_DIR ?? '/tmp/claude-0/s/264036045157/scratchpad/wobble-frames';
const THREE_ROOT = '/tmp/organic-3d/node_modules/three';
const FPS = 30;
const N = 90; // 3 秒
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';

// 揺れの強さ：weak / mid / strong。ケースごとに使う機構だけ値を入れる。
const CASES = [
  { name: '00-baseline' },
  { name: 'a-weak', snap: 2 }, { name: 'a-mid', snap: 4 }, { name: 'a-strong', snap: 8 },
  { name: 'b-weak', aff: 0.35 }, { name: 'b-mid', aff: 0.7 }, { name: 'b-strong', aff: 1 },
  { name: 'c-weak-slow', amp: 0.006, spd: 0.8 }, { name: 'c-mid-slow', amp: 0.015, spd: 0.8 },
  { name: 'c-strong-slow', amp: 0.03, spd: 0.8 }, { name: 'c-mid-fast', amp: 0.015, spd: 2.2 },
  { name: 'd-weak', fpsP: 12 }, { name: 'd-mid', fpsP: 10 }, { name: 'd-strong', fpsP: 8 },
  { name: 'e-weak', px: 2, levels: 32, dither: 0.5 }, { name: 'e-mid', px: 3, levels: 12, dither: 0.8 },
  { name: 'e-strong', px: 5, levels: 6, dither: 1 },
  { name: 'f-weak', snap: 2, amp: 0.006, spd: 0.8, fpsP: 12 },
  { name: 'f-mid', snap: 4, amp: 0.015, spd: 0.8, fpsP: 10 },
  { name: 'f-strong', snap: 8, amp: 0.03, spd: 0.8, fpsP: 8 },
  { name: 'scope-c-mid-PS', amp: 0.015, spd: 0.8, scope: 'PS' },
  { name: 'scope-c-mid-all', amp: 0.015, spd: 0.8, scope: 'PSOB' },
  { name: 'scope-a-mid-B', snap: 4, scope: 'B' },
  { name: 'scope-b-mid-S', aff: 0.7, scope: 'S' },
  { name: 'dof-only', dof: 25 },
  { name: 'dof-c-mid', dof: 25, amp: 0.015, spd: 0.8 },
  { name: 'dof-a-mid', dof: 25, snap: 4 },
];

function serve() {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = null;
      if (url === '/' || url === '/index.html') file = path.join(HERE, 'index.html');
      else if (url === '/wobble-scene.js') file = path.join(HERE, 'wobble-scene.js');
      else if (url.startsWith('/three/')) file = path.join(THREE_ROOT, url.slice('/three/'.length));
      if (!file || !existsSync(file) || statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function renderCase(browser, base, c) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await page.goto(`${base}/`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const cfg = { ...c };
  delete cfg.name;
  const frames = await page.evaluate(([cf, n, fps]) => window.renderSeq(cf, n, fps), [cfg, N, FPS]);
  await page.close();
  return { frames, errs };
}

function ff(args) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
}

function encodeCase(name, dir) {
  ff(['-framerate', String(FPS), '-i', path.join(dir, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', path.join(OUT, 'videos', `${name}.mp4`)]);
}

// 連続 3 コマ（40, 41, 42）と、その差（4 倍に増幅）を横に並べる
function diffStrip(name, dir) {
  const f = (i) => path.join(dir, `${String(i).padStart(3, '0')}.png`);
  ff(['-i', f(40), '-i', f(41), '-i', f(42), '-filter_complex',
    '[1][0]blend=all_mode=difference,lutrgb=r=val*4:g=val*4:b=val*4[d1];' +
    '[2][1]blend=all_mode=difference,lutrgb=r=val*4:g=val*4:b=val*4[d2];' +
    '[0][1][2][d1][d2]hstack=inputs=5', '-frames:v', '1', path.join(OUT, 'diffs', `${name}.png`)]);
}

// 全案を 1 本に並べる（9 列 × 3 段、1/3 の大きさ）と、主要 6 案（3 列 × 2 段、等倍）
function grid(names, cols, scale, outName, label) {
  const inputs = [];
  names.forEach((n) => inputs.push('-i', path.join(FRAMES, n, '%03d.png')));
  const parts = [];
  names.forEach((n, i) => {
    const txt = label(n);
    parts.push(`[${i}:v]scale=${scale.w}:${scale.h},drawtext=fontfile=${FONT}:text='${txt}':x=4:y=4:fontsize=${scale.fs}:fontcolor=yellow:box=1:boxcolor=black@0.6[v${i}]`);
  });
  const rows = Math.ceil(names.length / cols);
  const layout = names.map((_, i) => `${(i % cols) * scale.w}_${Math.floor(i / cols) * scale.h}`).join('|');
  const ins = names.map((_, i) => `[v${i}]`).join('');
  parts.push(`${ins}xstack=inputs=${names.length}:layout=${layout}[out]`);
  void rows;
  ff([...inputs, '-filter_complex', parts.join(';'), '-map', '[out]', '-framerate', String(FPS),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart',
    path.join(OUT, outName)]);
}

async function main() {
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  const list = only ? CASES.filter((c) => only.includes(c.name)) : CASES;
  for (const d of ['stills', 'videos', 'diffs']) mkdirSync(path.join(OUT, d), { recursive: true });
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = {};
  try {
    for (const c of list) {
      const t0 = Date.now();
      const { frames, errs } = await renderCase(browser, base, c);
      const dir = path.join(FRAMES, c.name);
      mkdirSync(dir, { recursive: true });
      frames.forEach((url, i) => {
        writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      });
      writeFileSync(path.join(OUT, 'stills', `${c.name}.png`), Buffer.from(frames[45].split(',')[1], 'base64'));
      encodeCase(c.name, dir);
      report[c.name] = { sec: ((Date.now() - t0) / 1000).toFixed(1), errors: errs.slice(0, 3) };
      console.log(c.name, report[c.name].sec, 's', errs.length ? `errors: ${errs.slice(0, 2).join(' | ')}` : 'ok');
    }
  } finally {
    await browser.close();
    srv.close();
  }
  if (!only) {
    for (const c of ['00-baseline', 'a-mid', 'b-mid', 'c-mid-slow', 'd-mid', 'e-mid', 'c-mid-fast']) diffStrip(c, path.join(FRAMES, c));
    const kinds = ['00-baseline', 'a-mid', 'b-mid', 'c-mid-slow', 'd-mid', 'e-mid'];
    grid(kinds, 3, { w: 390, h: 844, fs: 26 }, 'grid-kinds-mid.mp4', (n) => n);
    grid(CASES.map((c) => c.name), 9, { w: 130, h: 281, fs: 10 }, 'grid-all.mp4', (n) => n);
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
