// 音の試作 2 版目の見本を WAV に書き出す（Node + Playwright）。
// 使い方: node planning/sound-lab/render.mjs [出力フォルダ]
// 既定の出力は /home/user/unc9-worktrees/_reports/sound2/。リポジトリの中には WAV を置かない。
// 描画はページの中（OfflineAudioContext 48000Hz・2ch）で行い、左右の平均のモノラル 16 bit WAV にする。
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');

const DEFAULT_OUT = '/home/user/unc9-worktrees/_reports/sound2';
const outDir = process.argv[2] ?? DEFAULT_OUT;
const SR = 48000;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

/** sound-lab/ を配る（ES module を file:// で読めないため） */
function serve() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
      const file = normalize(join(here, rel));
      if (!file.startsWith(here)) {
        res.writeHead(403).end();
        return;
      }
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

/** 16 bit モノラル WAV の入れ物を作る */
function wavFile(int16, sampleRate) {
  const dataBytes = int16.byteLength;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // fmt の大きさ
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // モノラル
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // バイト毎秒
  buf.writeUInt16LE(2, 32); // ブロック
  buf.writeUInt16LE(16, 34); // 16 bit
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  Buffer.from(int16.buffer, int16.byteOffset, dataBytes).copy(buf, 44);
  return buf;
}

async function main() {
  const server = await serve();
  const port = server.address().port;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(`http://127.0.0.1:${port}/index.html`);

    // ページの中で各見本を描き、左右の平均を 16 bit にして base64 で返す
    const clips = await page.evaluate(async (sr) => {
      const { CLIPS, createLab } = await import('./lab.js');
      const out = [];
      for (const clip of CLIPS) {
        const frames = Math.ceil(clip.length * sr);
        const ctx = new OfflineAudioContext(2, frames, sr);
        const lab = createLab(ctx, { volume: 1 });
        clip.schedule(lab, 0);
        const buf = await ctx.startRendering();
        const L = buf.getChannelData(0);
        const R = buf.getChannelData(1);
        const pcm = new Int16Array(frames);
        for (let i = 0; i < frames; i++) {
          const v = Math.max(-1, Math.min(1, (L[i] + R[i]) / 2));
          pcm[i] = Math.round(v * 32767);
        }
        const bytes = new Uint8Array(pcm.buffer);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        out.push({ name: clip.name, seconds: clip.length, b64: btoa(bin) });
      }
      return out;
    }, SR);

    await mkdir(outDir, { recursive: true });
    for (const c of clips) {
      const raw = Buffer.from(c.b64, 'base64');
      const int16 = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
      const file = join(outDir, `${c.name}.wav`);
      await writeFile(file, wavFile(int16, SR));
      console.log(`${file}  (${c.seconds} s)`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
