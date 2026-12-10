// 白黒モック5パターンの生成スクリプト
// 使い方: node planning/mocks/src/build.mjs  → planning/mocks/P1.png〜P5.png と sheet.png
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(OUT, { recursive: true });

// ---- 明度パレット（白黒のみ） ----
const G = {
  floor: '#d6d6d6', floorLine: '#bdbdbd', edge: '#a6a6a6', track: '#7a7a7a', rail: '#5e5e5e',
  wall: '#b0b0b0', pillar: '#9a9a9a',
  crowd: '#8c8c8c', crowdLine: '#6a6a6a',
  trail: '#353535', sole: '#6e6e6e',
  player: '#111111', white: '#ffffff', ui: '#ffffff', uiText: '#111111',
};
const FONT = "'WenQuanYi Zen Hei', sans-serif";

// ---- 世界の定義（進行方向 = +x、ホームの幅 = y 0..400） ----
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const player = { x: 300, y: 245, dir: 0 };
const culprit = { x: 700, y: 228, dir: 0 };
// 跡：犯人の後ろ（プレイヤー側）へ続く、少し蛇行した線
const trailPts = [];
for (let x = 340; x <= culprit.x - 18; x += 8) {
  trailPts.push([x, 232 + Math.sin(x / 55) * 9 - (x - 340) * 0.01]);
}
// 群衆（犯人と同じ見た目）
const crowd = [];
const tries = [
  [230, 150], [420, 130], [470, 330], [560, 160], [610, 300], [760, 140], [790, 330],
  [880, 210], [950, 120], [1010, 300], [1080, 190], [1140, 340], [1220, 150], [1300, 260],
];
for (const [x, y] of tries) {
  crowd.push({ x: x + (rnd() - 0.5) * 30, y: y + (rnd() - 0.5) * 20, dir: rnd() < 0.2 ? Math.PI : (rnd() - 0.5) * 0.4 });
}
// 跡の先端付近に紛らわしい通行人を2人置く（犯人を一目で分からなくする）
crowd.push({ x: 690, y: 190, dir: 0.05 }, { x: 735, y: 272, dir: -0.05 });
const people = [...crowd, { ...culprit, culprit: true }];

// ---- 床（上から見た図。世界座標） ----
function floorSVG() {
  let s = '';
  s += `<rect x="-400" y="-600" width="2600" height="660" fill="${G.track}"/>`;
  for (const ry of [-40, 10]) s += `<rect x="-400" y="${ry}" width="2600" height="6" fill="${G.rail}"/>`;
  for (let x = -400; x < 2200; x += 40) s += `<rect x="${x}" y="-60" width="12" height="90" fill="${G.rail}" opacity=".5"/>`;
  s += `<rect x="-400" y="60" width="2600" height="340" fill="${G.floor}"/>`;
  // 点字ブロック（ホーム端）
  s += `<rect x="-400" y="66" width="2600" height="18" fill="${G.edge}"/>`;
  for (let x = -400; x < 2200; x += 12) s += `<circle cx="${x}" cy="75" r="2.2" fill="${G.floorLine}"/>`;
  // 乗車位置の目印
  for (let x = 380; x < 2000; x += 360) {
    s += `<path d="M${x - 14},92 L${x},104 L${x + 14},92" fill="none" stroke="${G.floorLine}" stroke-width="4"/>`;
    s += `<rect x="${x - 30}" y="110" width="60" height="4" fill="${G.floorLine}"/>`;
  }
  s += `<rect x="-400" y="400" width="2600" height="400" fill="${G.wall}"/>`;
  return s;
}
function pillarsTop() {
  let s = '';
  for (let x = 160; x < 2000; x += 420) s += `<rect x="${x}" y="360" width="34" height="34" fill="${G.pillar}"/>`;
  return s;
}
// 跡：かすれた線＋靴底の模様。古いほど（プレイヤー側ほど）薄い
function trailSVG(scale = 1) {
  let s = '';
  for (let i = 1; i < trailPts.length; i++) {
    const [x0, y0] = trailPts[i - 1], [x1, y1] = trailPts[i];
    const age = i / trailPts.length; // 0=古い 1=新しい
    const op = (0.25 + age * 0.6).toFixed(2);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${G.trail}" stroke-width="${16 * scale}" stroke-linecap="round" opacity="${(op * 0.45).toFixed(2)}"/>`;
    if (i % 2) s += `<line x1="${x0}" y1="${y0 + 3}" x2="${x1}" y2="${y1 + 3}" stroke="${G.trail}" stroke-width="${5 * scale}" opacity="${op}"/>`;
  }
  for (let i = 3; i < trailPts.length; i += 5) {
    const [x, y] = trailPts[i];
    const off = (i / 5) % 2 < 1 ? -5 : 5;
    const op = (0.3 + (i / trailPts.length) * 0.65).toFixed(2);
    s += `<g transform="translate(${x},${y + off})" opacity="${op}">`;
    s += `<rect x="-9" y="-4.5" width="18" height="9" rx="4" fill="${G.trail}"/>`;
    for (const dx of [-5, -1, 3]) s += `<rect x="${dx}" y="-3" width="2" height="6" fill="${G.sole}"/>`;
    s += `<rect x="6" y="-4.5" width="3" height="3" fill="${G.floor}"/>`; // 欠け＝犯人の靴の特徴
    s += `</g>`;
  }
  return s;
}
// 上から見た人
function personTop(p, isPlayer = false) {
  const r = isPlayer ? 18 : 14;
  const fill = isPlayer ? G.player : G.crowd;
  const line = isPlayer ? G.white : G.crowdLine;
  const tx = Math.cos(p.dir), ty = Math.sin(p.dir);
  let s = `<g>`;
  if (isPlayer) s += `<circle cx="${p.x}" cy="${p.y}" r="${r + 5}" fill="${G.player}"/>`;
  s += `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="${line}" stroke-width="${isPlayer ? 4 : 2}"/>`;
  const ax = p.x + tx * (r + 9), ay = p.y + ty * (r + 9);
  const bx = p.x + tx * (r + 1) - ty * 6, by = p.y + ty * (r + 1) + tx * 6;
  const cx = p.x + tx * (r + 1) + ty * 6, cy = p.y + ty * (r + 1) - tx * 6;
  s += `<path d="M${ax},${ay} L${bx},${by} L${cx},${cy} Z" fill="${isPlayer ? G.player : G.crowdLine}"/>`;
  return s + `</g>`;
}
function worldTop() {
  return floorSVG() + trailSVG() + pillarsTop() + people.map(p => personTop(p)).join('') + personTop(player, true);
}
// 斜め見下ろし（床は縦方向に圧縮、人は立体の柱で描く）
const SQ = 0.55;
function worldOblique() {
  let s = `<g transform="scale(1,${SQ})">${floorSVG()}${trailSVG()}</g>`;
  const all = [...people.map(p => ({ ...p })), { ...player, isPlayer: true }];
  for (let x = 160; x < 2000; x += 420) all.push({ x: x + 17, y: 392, pillar: true });
  all.sort((a, b) => a.y - b.y);
  for (const p of all) {
    const X = p.x, Y = p.y * SQ;
    if (p.pillar) { s += `<rect x="${X - 17}" y="${Y - 160}" width="34" height="160" fill="${G.pillar}" stroke="#888" />`; continue; }
    const pl = !!p.isPlayer;
    const w = pl ? 26 : 22, h = pl ? 44 : 38, hr = pl ? 11 : 9;
    s += `<ellipse cx="${X}" cy="${Y}" rx="${w * 0.7}" ry="${w * 0.3}" fill="#000" opacity=".18"/>`;
    s += `<rect x="${X - w / 2}" y="${Y - h}" width="${w}" height="${h}" rx="${w / 2}" fill="${pl ? G.player : G.crowd}" stroke="${pl ? G.white : G.crowdLine}" stroke-width="${pl ? 3 : 1.5}"/>`;
    s += `<circle cx="${X}" cy="${Y - h - hr + 4}" r="${hr}" fill="${pl ? G.player : G.crowd}" stroke="${pl ? G.white : G.crowdLine}" stroke-width="${pl ? 3 : 1.5}"/>`;
    const d = Math.cos(p.dir) >= 0 ? 1 : -1; // 向き：顔側の小さな三角
    const hx = X + d * hr, hy = Y - h - hr + 4;
    s += `<path d="M${hx},${hy - 4} L${hx + d * 7},${hy} L${hx},${hy + 4} Z" fill="${pl ? G.white : G.crowdLine}"/>`;
  }
  return s;
}

// ---- UI（画面座標） ----
function ui(w, h, { compact = false } = {}) {
  const f = compact ? 13 : 16;
  let s = '';
  s += `<rect x="16" y="16" width="${compact ? 70 : 92}" height="${compact ? 30 : 36}" rx="4" fill="${G.ui}" stroke="${G.uiText}" stroke-width="2"/>`;
  s += `<text x="${compact ? 51 : 62}" y="${compact ? 36 : 40}" font-size="${f + 2}" text-anchor="middle" font-family="${FONT}" fill="${G.uiText}">08:42</text>`;
  const bw = compact ? 170 : 230;
  s += `<rect x="${w - bw - 16}" y="16" width="${bw}" height="${compact ? 30 : 36}" rx="4" fill="${G.uiText}"/>`;
  s += `<text x="${w - bw / 2 - 16}" y="${compact ? 36 : 40}" font-size="${f}" text-anchor="middle" font-family="${FONT}" fill="${G.white}">次発 08:44　残り 01:12</text>`;
  return s;
}
function label(w, h, text) {
  const tw = text.length * 15 + 24;
  return `<rect x="${w - tw - 12}" y="${h - 40}" width="${tw}" height="28" rx="14" fill="${G.white}" stroke="${G.uiText}"/>` +
    `<text x="${w - tw / 2 - 12}" y="${h - 21}" font-size="14" text-anchor="middle" font-family="${FONT}" fill="${G.uiText}">${text}</text>`;
}
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const view = (x, y, w, h, vb, body, extra = '') =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" ${extra}>${body}</svg>`;

// ---- 5パターン ----
const W = 1280, H = 720;
const P = {};

// P1 真上・横画面
P.P1 = svg(W, H, view(0, 0, W, H, '150 0 711 400', worldTop()) + ui(W, H) + label(W, H, 'P1 真上・横画面'));

// P2 斜め・進行方向を広く映すカメラ
P.P2 = svg(W, H, view(0, 0, W, H, `230 -175 800 450`, worldOblique()) + ui(W, H) + label(W, H, 'P2 斜め・先読みカメラ'));

// P3 注視スポット
const gaze = { x: 560, y: 235 };
const spotMask = `<defs><mask id="m3"><rect x="-500" y="-700" width="3000" height="2000" fill="white"/>
  <radialGradient id="rg"><stop offset="60%" stop-color="black"/><stop offset="100%" stop-color="white"/></radialGradient>
  <circle cx="${gaze.x}" cy="${gaze.y}" r="150" fill="url(#rg)"/>
  <circle cx="${player.x}" cy="${player.y}" r="55" fill="url(#rg)"/></mask></defs>`;
const p3body = worldTop() + spotMask +
  `<rect x="-500" y="-700" width="3000" height="2000" fill="#000" opacity=".85" mask="url(#m3)"/>` +
  `<circle cx="${gaze.x}" cy="${gaze.y}" r="22" fill="none" stroke="${G.white}" stroke-width="3" stroke-dasharray="6 5"/>`;
P.P3 = svg(W, H, view(0, 0, W, H, '150 0 711 400', p3body) + ui(W, H) + label(W, H, 'P3 注視スポット'));

// P4 縦画面スマホ（世界を-90度回転：進行方向が上）
const VW = 390, VH = 844;
const p4body = `<g transform="rotate(-90)">${worldTop()}</g>`;
const thumb = `<rect x="0" y="${VH * 0.75}" width="${VW}" height="${VH * 0.25}" fill="${G.white}" opacity=".88"/>
  <line x1="0" y1="${VH * 0.75}" x2="${VW}" y2="${VH * 0.75}" stroke="${G.uiText}" stroke-width="1.5"/>
  <circle cx="100" cy="${VH * 0.875}" r="58" fill="none" stroke="${G.uiText}" stroke-width="3"/>
  <circle cx="100" cy="${VH * 0.875}" r="24" fill="${G.uiText}"/>
  <rect x="210" y="${VH * 0.875 - 34}" width="150" height="68" rx="34" fill="${G.uiText}"/>
  <text x="285" y="${VH * 0.875 + 8}" font-size="22" text-anchor="middle" font-family="${FONT}" fill="${G.white}">指名</text>
  <text x="${VW / 2}" y="${VH * 0.75 + 24}" font-size="12" text-anchor="middle" font-family="${FONT}" fill="${G.uiText}">親指の操作域</text>`;
P.P4 = svg(VW, VH, view(0, 0, VW, VH, `-10 -900 420 909`, p4body) + thumb + ui(VW, VH, { compact: true }) +
  label(VW, VH * 0.75 - 4, 'P4 縦画面スマホ'));

// P5 上下二分割（上：群衆の遠景／下：足元の近景＝注目中）
const topH = 300, gap = 6;
const p5top = view(0, 0, W, topH, '120 20 1440 337', worldTop() +
  `<rect x="250" y="168" width="420" height="140" fill="none" stroke="${G.uiText}" stroke-width="4" stroke-dasharray="12 8"/>`);
const p5bot = view(0, topH + gap, W, H - topH - gap, '250 168 420 140', worldTop());
P.P5 = svg(W, H, `<rect width="${W}" height="${H}" fill="${G.uiText}"/>` + p5top +
  `<rect x="0" y="0" width="${W}" height="${topH}" fill="#000" opacity=".5"/>` + p5bot +
  `<rect x="12" y="${topH - 36}" width="150" height="26" rx="13" fill="${G.white}"/><text x="87" y="${topH - 18}" font-size="14" text-anchor="middle" font-family="${FONT}">群衆（遠景）</text>` +
  `<rect x="12" y="${topH + gap + 12}" width="210" height="26" rx="13" fill="${G.uiText}"/><text x="117" y="${topH + gap + 30}" font-size="14" text-anchor="middle" font-family="${FONT}" fill="${G.white}">足元（近景）・注目中</text>` +
  ui(W, H) + label(W, H, 'P5 上下二分割'));

// ---- 書き出し ----
const browser = await chromium.launch();
for (const [name, s] of Object.entries(P)) {
  writeFileSync(join(OUT, 'src', `${name}.svg`), s);
  const isV = name === 'P4';
  const page = await browser.newPage({ viewport: { width: isV ? VW : W, height: isV ? VH : H }, deviceScaleFactor: 2 });
  await page.setContent(`<html><body style="margin:0;background:#fff">${s}</body></html>`);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  await page.close();
}
// 一覧シート
const sheet = `<html><body style="margin:0;background:#fff;font-family:${FONT}">
<div style="display:grid;grid-template-columns:640px 640px 210px;gap:16px;padding:16px;align-items:start">
<div>${P.P1.replace(/width="1280" height="720"/, 'width="640" height="360"')}</div>
<div>${P.P2.replace(/width="1280" height="720"/, 'width="640" height="360"')}</div>
<div style="grid-row:span 2">${P.P4.replace(/width="390" height="844"/, 'width="210" height="454"')}</div>
<div>${P.P3.replace(/width="1280" height="720"/, 'width="640" height="360"')}</div>
<div>${P.P5.replace(/width="1280" height="720"/, 'width="640" height="360"')}</div>
</div></body></html>`;
const sp = await browser.newPage({ viewport: { width: 1554, height: 770 }, deviceScaleFactor: 2 });
await sp.setContent(sheet);
await sp.screenshot({ path: join(OUT, 'sheet.png'), fullPage: true });
await browser.close();
console.log('done');
