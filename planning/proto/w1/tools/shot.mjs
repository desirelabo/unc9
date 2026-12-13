#!/usr/bin/env node
// 画面の撮影（作業者の道具）。Playwright で試作を開き、仮想時計で指定の時刻まで進めて #frame を撮る。
//   node tools/shot.mjs --times 2,6.5 --query 'seed=1&sound=0&dev=0'
//   引数：--query（URL の ?以降。既定 sound=0&dev=0&count=0。count=0 は開始カウントを飛ばす）、--times（秒のカンマ区切り。既定 2,6.5,30）、
//         --out（PNG のパス。既定は scratchpad の shot.png）、--dpr（既定 1）、
//         --crop x,y,w,h（論理 px。省略時は全体）、--sheet 0（並べず、時刻ごとに別の PNG にする。既定は並べる）、
//         --root（配るフォルダ。既定は planning/proto/w1）
// 標準出力：1 行の JSON（console のエラー件数と、各時刻の time・z・phase）。1 回の実行は 60 秒以内。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(here, '..');
const DEFAULT_OUT = '/tmp/claude-0/s/465150359984/scratchpad/shot.png';
const DEFAULT_QUERY = 'sound=0&dev=0&count=0';
const DEFAULT_TIMES = '2,6.5,30';
const TIME_LIMIT_MS = 60000;
export const VIEWPORT = { width: 1000, height: 900 };
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
};

/** `--key 値` の組を読む。値のない引数は止める */
export function readOptions(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!key?.startsWith('--') || argv[i + 1] === undefined) throw new Error(`引数が不正: ${key}`);
    opts[key.slice(2)] = argv[i + 1];
  }
  return opts;
}

/** 秒のカンマ区切りを、小さい順の数の配列にする（空・数でない・負の値は止める） */
export function parseTimes(text) {
  const times = text.split(',').map((s) => (s.trim() === '' ? NaN : Number(s)));
  if (times.some((t) => !Number.isFinite(t) || t < 0)) throw new Error(`--times が不正: ${text}`);
  return times.sort((a, b) => a - b);
}

/** x,y,w,h（論理 px）を読む。省略時は undefined。幅か高さが 0 以下なら止める */
export function parseCrop(text) {
  if (text === undefined) return undefined;
  const v = text.split(',').map(Number);
  if (v.length !== 4 || v.some((n) => !Number.isFinite(n)) || v[2] <= 0 || v[3] <= 0) {
    throw new Error(`--crop が不正: ${text}`);
  }
  const [x, y, width, height] = v;
  return { x, y, width, height };
}

/** shot の引数を読み、既定値を補う */
export function parseShotArgs(argv) {
  const o = readOptions(argv);
  const dpr = Number(o.dpr ?? 1);
  if (!(dpr > 0)) throw new Error(`--dpr が不正: ${o.dpr}`);
  return {
    query: o.query ?? DEFAULT_QUERY,
    times: parseTimes(o.times ?? DEFAULT_TIMES),
    out: path.resolve(o.out ?? DEFAULT_OUT),
    dpr,
    crop: parseCrop(o.crop),
    sheet: o.sheet !== '0',
    root: path.resolve(o.root ?? DEFAULT_ROOT),
  };
}

/** フォルダを http で配る（フォルダの中だけ。favicon は 204）。fps.mjs も使う */
export function startServer(root) {
  const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (urlPath === '/favicon.ico') return void res.writeHead(204).end();
    const file = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return void res.writeHead(404).end();
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

/** Playwright は入れ直さず、createRequire で読む（check-visual.mjs と同じ） */
export function loadChromium() {
  return createRequire(import.meta.url)('playwright').chromium;
}

/** 60 秒を超えたら止める（タイマーは unref して、普段は process を延ばさない） */
export function guardTimeLimit(ms = TIME_LIMIT_MS) {
  const timer = setTimeout(() => {
    console.error(`${ms / 1000} 秒を超えたので止めました`);
    process.exit(1);
  }, ms);
  timer.unref();
}

const round2 = (x) => Math.round(x * 100) / 100;

/** 仮想時計を t 秒まで進める（既に過ぎていれば進めない） */
async function advanceTo(page, t) {
  const now = await page.evaluate(() => performance.now());
  await page.clock.runFor(Math.max(0, t * 1000 - now));
}

/** 状態の要点（時刻・奥行き・局面）。描画が読む state を、ページの中から読む */
async function readState(page) {
  const s = await page.evaluate(() => {
    const { state } = globalThis.__w1;
    return { time: state.time, z: state.player.z, phase: state.phase };
  });
  return { time: round2(s.time), z: round2(s.z), phase: s.phase };
}

/** #frame を撮る。crop があれば、枠の左上からの論理 px で切る */
async function captureFrame(page, crop) {
  const frame = page.locator('#frame');
  if (!crop) return frame.screenshot();
  const box = await frame.boundingBox();
  if (!box) throw new Error('#frame が見つからない');
  return page.screenshot({
    clip: { x: box.x + crop.x, y: box.y + crop.y, width: crop.width, height: crop.height },
  });
}

/** 各時刻まで進めて撮る。返り値は { t, png, state } の列 */
async function shootAll(page, times, crop) {
  const shots = [];
  for (const t of times) {
    await advanceTo(page, t);
    shots.push({ t, png: await captureFrame(page, crop), state: await readState(page) });
  }
  return shots;
}

/** 撮った画像を横に並べた HTML（各コマの上に時刻を小さく書く） */
function sheetHtml(shots) {
  const cells = shots
    .map(({ t, png, state }) => {
      const src = `data:image/png;base64,${png.toString('base64')}`;
      return `<figure><figcaption>${t} s（time ${state.time}）</figcaption><img alt="" src="${src}"></figure>`;
    })
    .join('');
  return [
    '<!doctype html><meta charset="utf-8">',
    '<style>body{margin:0;padding:8px;background:#fff;font:12px sans-serif}',
    '.row{display:flex;gap:8px;align-items:flex-start}figure{margin:0}',
    'figcaption{color:#333;margin-bottom:2px}img{display:block}</style>',
    `<div class="row">${cells}</div>`,
  ].join('');
}

/** 並べた 1 枚を、同じ DPR の別ページで撮って out に書く */
async function writeSheet(context, shots, out) {
  const page = await context.newPage();
  await page.setContent(sheetHtml(shots));
  await page.screenshot({ path: out, fullPage: true });
  await page.close();
}

/** 時刻ごとの出力先（--sheet 0 のとき）。例 shot.png → shot-2s.png */
function outPathFor(out, t) {
  const { dir, name, ext } = path.parse(out);
  return path.join(dir, `${name}-${t}s${ext}`);
}

/** 出力を書き、書いたパスの列を返す */
async function writeOutputs(context, shots, opts) {
  if (opts.sheet) {
    await writeSheet(context, shots, opts.out);
    return [opts.out];
  }
  return shots.map(({ t, png }) => {
    const file = outPathFor(opts.out, t);
    fs.writeFileSync(file, png);
    return file;
  });
}

/** 撮影の本体。ブラウザとサーバーは、ここで起動したものだけを閉じる */
async function runShot(opts) {
  const server = await startServer(opts.root);
  const browser = await loadChromium().launch();
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: opts.dpr });
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: 0 });
    // 読み込みの間も実時間で進まないよう、止めてから開く（時刻は runFor だけで進める）
    await page.clock.pauseAt(1);
    await page.goto(`${server.url}/index.html?${opts.query}`);
    const shots = await shootAll(page, opts.times, opts.crop);
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    const files = await writeOutputs(context, shots, opts);
    return {
      consoleErrors: errors.length,
      out: files,
      states: shots.map(({ t, state }) => ({ t, ...state })),
    };
  } finally {
    await browser.close();
    server.close();
  }
}

function main() {
  guardTimeLimit();
  runShot(parseShotArgs(process.argv.slice(2)))
    .then((report) => console.log(JSON.stringify(report)))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}

// テストから import されたときは実行しない（直接起動したときだけ撮る）
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
