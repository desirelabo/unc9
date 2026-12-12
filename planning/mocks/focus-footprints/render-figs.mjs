// 見本画像を描く。使い方: node render-figs.mjs  → figA-footprints.png, figB-focus-compare.png
// 基準の絵は base-current.png（shot-current.mjs で撮った今の画面）。描画は Playwright の Chromium（chromium.launch() は引数なし）。
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const dir = path.dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 900, height: 1800 } });
pg.on('pageerror', (e) => console.log('ERR', e.message));
await pg.goto('file://' + path.join(dir, 'render.html'));
for (const [which, out] of [['A', 'figA-footprints.png'], ['B', 'figB-focus-compare.png']]) {
  const [w, h] = await pg.evaluate((k) => window.renderFig(k), which);
  await pg.setViewportSize({ width: w, height: h });
  await pg.locator('#c').screenshot({ path: path.join(dir, out) });
  console.log('ok', out, w, h);
}
await b.close();
