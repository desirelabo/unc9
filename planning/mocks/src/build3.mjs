// 第3ラウンド：一人称の発展 W1〜W5（縦画面・白黒）
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/build3.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'v3');
mkdirSync(join(OUT, 'svg'), { recursive: true });

const W = 390, H = 844, TZ = Math.round(H * 0.75);
const FONT = "'WenQuanYi Zen Hei', sans-serif";
const G = {
  floor: '#d6d6d6', line: '#bdbdbd', edge: '#a6a6a6', track: '#7a7a7a', wall: '#b0b0b0', ceil: '#c4c4c4',
  crowd: '#8c8c8c', crowdLine: '#6a6a6a', trail: '#353535', sole: '#6e6e6e', black: '#111111', white: '#ffffff',
};
const txt = (x, y, s, size = 13, fill = G.black, anchor = 'middle', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-family="${FONT}" fill="${fill}" ${extra}>${s}</text>`;
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
const ui = () => `<rect x="12" y="12" width="70" height="30" rx="4" fill="${G.white}" stroke="${G.black}" stroke-width="2"/>` + txt(47, 33, '08:42', 15) +
  `<rect x="${W - 182}" y="12" width="170" height="30" rx="4" fill="${G.black}"/>` + txt(W - 97, 32, '次発 08:44　残り 01:12', 12, G.white);
const label = t => { const tw = t.length * 14 + 24; return `<rect x="${W - tw - 10}" y="${TZ - 36}" width="${tw}" height="26" rx="13" fill="${G.white}" stroke="${G.black}"/>` + txt(W - tw / 2 - 10, TZ - 18, t, 13); };
const thumbZone = inner => `<rect x="0" y="${TZ}" width="${W}" height="${H - TZ}" fill="${G.white}"/><line x1="0" y1="${TZ}" x2="${W}" y2="${TZ}" stroke="${G.black}" stroke-width="1.5"/>` + txt(W / 2, TZ + 20, '親指の操作域', 11) + inner;
const nameBtn = (x = 285, y = TZ + 110) => `<rect x="${x - 65}" y="${y - 32}" width="130" height="64" rx="32" fill="${G.black}"/>` + txt(x, y + 8, '指名', 22, G.white);

// ---- 一人称の場面（V1 と同じ透視） ----
const hz = 215, K = TZ - hz;
const P = (X, z) => [195 + (X * 95) / z, hz + K / z];
const CUL = [0.35, 4.2];

function trailSeg(pts) {
  let s = '';
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, w0] = pts[i - 1], [x1, y1] = pts[i], op = pts[i][3];
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${G.trail}" stroke-width="${24 * w0}" stroke-linecap="round" opacity="${(op * 0.45).toFixed(2)}"/>`;
    if (i % 2) s += `<line x1="${x0 + 3 * w0}" y1="${y0}" x2="${x1 + 3 * w0}" y2="${y1}" stroke="${G.trail}" stroke-width="${7 * w0}" opacity="${op.toFixed(2)}"/>`;
  }
  for (let i = 3; i < pts.length; i += 6) {
    const [x, y, w, op] = pts[i], k = 1.6 * w, off = (Math.floor(i / 6) % 2 ? -5 : 5) * k;
    s += `<g transform="translate(${x + off},${y}) scale(${k},${k * 0.6})" opacity="${op.toFixed(2)}"><rect x="-4.5" y="-9" width="9" height="18" rx="4" fill="${G.trail}"/>` +
      [-5, -1, 3].map(d => `<rect x="-3" y="${d}" width="6" height="2" fill="${G.sole}"/>`).join('') + `<rect x="1.5" y="-9" width="3" height="3" fill="${G.floor}"/></g>`;
  }
  return s;
}
function scene() {
  let bg = `<rect width="${W}" height="${H}" fill="${G.wall}"/><rect x="0" y="0" width="${W}" height="${hz}" fill="${G.ceil}"/>`;
  for (let z = 1.4; z < 14; z *= 1.45) { const [, y] = P(0, z); bg += `<rect x="0" y="${2 * hz - y - 6}" width="${W}" height="3" fill="#b3b3b3"/>`; }
  const poly = (X0, X1, c) => { const a = P(X0, 1), b = P(X1, 1), c2 = P(X1, 40), d = P(X0, 40); return `<polygon points="${a} ${b} ${c2} ${d}" fill="${c}"/>`; };
  bg += poly(-6, -1.9, G.track) + poly(-1.9, -1.55, G.edge) + poly(-1.55, 5, G.floor);
  for (let z = 1; z < 14; z *= 1.18) { const [x0, y] = P(-1.85, z), [x1] = P(-1.6, z); bg += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${G.line}" stroke-width="${2 / z + 0.5}"/>`; }
  const near = [], far = [];
  for (let z = 1.05; z <= CUL[1] - 0.15; z += 0.06) {
    const X = 0.05 + Math.sin(z * 2.2) * 0.12 + (z / CUL[1]) * 0.25, [x, y] = P(X, z);
    const op = 0.85 - 0.65 * ((z - 1.05) / (CUL[1] - 1.2));
    (z < 2.4 ? near : far).push([x, y, 1 / z, op]);
  }
  far.unshift(near[near.length - 1]);
  const people = [[-0.9, 7.5], [1.2, 6.2], [0.35, 4.2], [-0.15, 4.5], [0.95, 4.0], [-1.0, 3.1], [1.6, 2.6], [-0.3, 9.5], [0.8, 10.5], [2.0, 8], [-1.3, 5.5, 'f']]
    .map(([X, z, t]) => ({ z, svg: person(X, z, t) }));
  const toes = [-38, 38].map(dx => `<path d="M${195 + dx - 26},${TZ} q0,-48 26,-52 q26,4 26,52 z" fill="${G.black}" stroke="${G.white}" stroke-width="4"/>`).join('');
  return { bg, trailNear: trailSeg(near), trailFar: trailSeg(far), people, toes };
}
function person(X, z, t, fill = G.crowd) {
  const [x, y] = P(X, z), k = 1 / z, bw = 120 * k, bh = 330 * k, hr = 34 * k, sw = Math.max(1, 3 * k);
  let s = `<ellipse cx="${x}" cy="${y}" rx="${bw * 0.55}" ry="${bw * 0.12}" fill="#000" opacity=".15"/>`;
  s += `<rect x="${x - bw / 2}" y="${y - bh}" width="${bw}" height="${bh}" rx="${bw * 0.35}" fill="${fill}" stroke="${G.crowdLine}" stroke-width="${sw}"/>`;
  s += `<circle cx="${x}" cy="${y - bh - hr * 0.7}" r="${hr}" fill="${fill}" stroke="${G.crowdLine}" stroke-width="${sw}"/>`;
  if (t === 'f') s += `<path d="M${x - 24 * k},${y - bh - hr * 0.4} l${48 * k},0 l${-24 * k},${30 * k} z" fill="${G.crowdLine}"/>`;
  return s;
}
const byDepth = (arr, lo, hi) => arr.filter(p => p.z >= lo && p.z < hi).sort((a, b) => b.z - a.z).map(p => p.svg).join('');
const blur = (id, sd) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;

const Wv = {};

// ===== W1 ピント（いまは群衆＝約4mに合焦） =====
{
  const S = scene();
  let s = `<defs>${blur('w1a', 7)}${blur('w1b', 3.5)}${blur('w1c', 1.6)}</defs>` + S.bg;
  s += `<g filter="url(#w1c)">${byDepth(S.people, 7, 99)}</g>`;
  s += `<g filter="url(#w1a)">${S.trailNear}</g><g filter="url(#w1b)">${S.trailFar.slice(0, 0)}</g>${S.trailFar}`;
  s += byDepth(S.people, 2.9, 7) + `<g filter="url(#w1b)">${byDepth(S.people, 0, 2.9)}</g>`;
  s += `<g filter="url(#w1a)">${S.toes}</g>`;
  // 焦点表示
  s += `<rect x="${W - 22}" y="120" width="8" height="300" rx="4" fill="${G.white}" stroke="${G.black}"/>` + txt(W - 18, 112, '遠', 11) + txt(W - 18, 438, '近', 11);
  s += `<circle cx="${W - 18}" cy="215" r="11" fill="${G.black}" stroke="${G.white}" stroke-width="3"/>`;
  s += `<rect x="${W - 104}" y="203" width="70" height="24" rx="12" fill="${G.black}"/>` + txt(W - 69, 220, '焦点 4m', 12, G.white);
  s += ui() + label('W1 ピント');
  s += thumbZone(`<rect x="40" y="${TZ + 40}" width="110" height="150" rx="20" fill="none" stroke="${G.black}" stroke-width="2.5"/><path d="M95,${TZ + 58} l-16,22 h32 z M95,${TZ + 172} l-16,-22 h32 z" fill="${G.black}"/>` +
    txt(95, TZ + 120, '上下スワイプ', 12) + txt(95, TZ + 138, '＝焦点', 12) + nameBtn());
  Wv.W1 = svg(s);
}

// ===== W2 周辺視野（中心だけ鮮明、周辺は粗い白黒。動きだけ光る） =====
{
  const S = scene();
  const all = S.bg + byDepth(S.people, 2.9, 99) + S.trailFar + S.trailNear + byDepth(S.people, 0, 2.9) + S.toes;
  const cx = 120, cy = 265, r = 105;
  let s = `<defs>${blur('w2b', 6)}
    <filter id="w2n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix type="saturate" values="0"/></filter>
    <radialGradient id="w2g"><stop offset="70%" stop-color="white"/><stop offset="100%" stop-color="black"/></radialGradient>
    <mask id="w2m"><rect width="${W}" height="${H}" fill="black"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#w2g)"/></mask>
    <radialGradient id="w2glow"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
  s += `<g filter="url(#w2b)">${all}</g>`;
  s += `<rect width="${W}" height="${TZ}" filter="url(#w2n)" opacity=".35"/>`;
  s += `<rect width="${W}" height="${TZ}" fill="#bdbdbd" opacity=".35"/>`;
  s += `<g mask="url(#w2m)">${all}</g>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${G.white}" stroke-width="2" stroke-dasharray="5 5" opacity=".8"/>`;
  // 動きの光：跡が増えた場所（周辺）
  const [gx, gy] = P(CUL[0] - 0.05, CUL[1] - 0.2);
  s += `<circle cx="${gx}" cy="${gy}" r="34" fill="url(#w2glow)"/>`;
  s += `<circle cx="195" cy="${TZ - 40}" r="46" fill="url(#w2glow)" opacity=".7"/>`;
  s += ui() + label('W2 周辺視野');
  s += thumbZone(`<rect x="30" y="${TZ + 40}" width="150" height="150" rx="20" fill="none" stroke="${G.black}" stroke-width="2.5"/><circle cx="105" cy="${TZ + 115}" r="26" fill="none" stroke="${G.black}" stroke-width="3" stroke-dasharray="5 4"/>` +
    txt(105, TZ + 178, 'ドラッグ＝視線', 12) + nameBtn());
  Wv.W2 = svg(s);
}

// ===== W3 満員の隙間（手前の背中が視界をふさぐ） =====
{
  const S = scene();
  const extra = [[-0.4, 3.4], [0.6, 3.0], [1.1, 5], [-0.7, 4.4], [0.1, 6.5], [-1.4, 2.4], [0.3, 2.2]].map(([X, z]) => ({ z, svg: person(X, z) }));
  const ppl = [...S.people, ...extra];
  let s = S.bg + byDepth(ppl, 2.0, 99) + S.trailFar + S.trailNear + byDepth(ppl, 1.6, 2.0);
  // 手前の大きな背中（左右から迫る）
  s += person(-0.62, 1.22, null, '#7e7e7e') + person(0.95, 1.3, null, '#7e7e7e');
  s += S.toes;
  // 隙間の強調
  s += `<path d="M199,330 L199,560 M215,330 L215,560" stroke="${G.white}" stroke-width="2" stroke-dasharray="6 6" opacity=".8"/>`;
  s += ui() + label('W3 満員の隙間');
  s += thumbZone(`<rect x="30" y="${TZ + 70}" width="80" height="70" rx="14" fill="none" stroke="${G.black}" stroke-width="2.5"/><path d="M50,${TZ + 105} l24,-18 v36 z" fill="${G.black}"/>` +
    `<rect x="120" y="${TZ + 70}" width="80" height="70" rx="14" fill="none" stroke="${G.black}" stroke-width="2.5"/><path d="M180,${TZ + 105} l-24,-18 v36 z" fill="${G.black}"/>` +
    txt(115, TZ + 166, '体をずらす', 12) + nameBtn(300));
  Wv.W3 = svg(s);
}

// ===== W4 反射（左に停車中の電車。窓に自分が映る） =====
{
  const S = scene();
  let s = S.bg;
  // 電車の側面（左の垂直面）
  const tx = -1.95, top = z => { const [x, y] = P(tx, z); return [x, y - 520 / z]; };
  const bot = z => P(tx, z);
  const [a, b, c, d] = [bot(1), bot(30), top(30), top(1)];
  s += `<polygon points="${a} ${b} ${c} ${d}" fill="#9a9a9a" stroke="${G.crowdLine}"/>`;
  // 窓（手前ほど大きい）
  let wins = '';
  const winsList = [[1.05, 1.6], [1.9, 2.6], [3.0, 3.9], [4.5, 5.6], [6.5, 8]];
  for (const [z0, z1] of winsList) {
    const p0 = P(tx, z0), p1 = P(tx, z1);
    const y0t = p0[1] - 430 / z0, y0b = p0[1] - 230 / z0, y1t = p1[1] - 430 / z1, y1b = p1[1] - 230 / z1;
    wins += `<polygon points="${p0[0]},${y0t} ${p1[0]},${y1t} ${p1[0]},${y1b} ${p0[0]},${y0b}"/>`;
  }
  s += `<defs><clipPath id="w4c">${wins}</clipPath>${blur('w4b', 1.2)}</defs>`;
  s += `<g fill="#5a5a5a">${wins}</g>`;
  // 窓に映る像：手前の窓に「自分」（黒＋白縁）と足元から伸びる跡、奥の窓に群衆
  let refl = '';
  const [rx, ry] = P(tx, 1.3);
  refl += `<rect x="${rx - 26}" y="${ry - 300}" width="30" height="90" rx="13" fill="${G.black}" stroke="${G.white}" stroke-width="3"/>`;
  refl += `<circle cx="${rx - 11}" cy="${ry - 310}" r="12" fill="${G.black}" stroke="${G.white}" stroke-width="3"/>`;
  refl += `<path d="M${rx - 11},${ry - 208} q-4,14 -14,30 l-10,16" stroke="#cfcfcf" stroke-width="9" stroke-linecap="round" fill="none" opacity=".9"/>`;
  for (const [z, X] of [[3.4, -1.95], [5.0, -1.95], [7.2, -1.95]]) { const [px, py] = P(X, z); refl += `<rect x="${px - 30 / z * 3}" y="${py - 400 / z}" width="${60 / z * 3}" height="${150 / z}" rx="6" fill="#8a8a8a"/>`; }
  s += `<g clip-path="url(#w4c)" filter="url(#w4b)">${refl}</g>`;
  // 窓の映り込みの光沢
  s += `<g clip-path="url(#w4c)"><path d="M0,250 L120,180 L130,200 L0,280 Z" fill="#fff" opacity=".18"/></g>`;
  s += byDepth(S.people, 2.9, 99) + S.trailFar + S.trailNear + byDepth(S.people, 0, 2.9) + S.toes;
  s += `<rect x="62" y="142" width="96" height="22" rx="11" fill="${G.white}" stroke="${G.black}"/>` + txt(110, 158, '窓に映る自分', 11);
  s += ui() + label('W4 反射');
  s += thumbZone(`<rect x="30" y="${TZ + 60}" width="160" height="90" rx="16" fill="none" stroke="${G.black}" stroke-width="2.5"/>` +
    txt(110, TZ + 100, '左スワイプ', 13) + txt(110, TZ + 122, '＝窓を見る', 13) + nameBtn(295));
  Wv.W4 = svg(s);
}

// ===== W5 歩きスマホ（画面中央を自分のスマホが占める） =====
{
  const S = scene();
  let s = S.bg + byDepth(S.people, 2.9, 99) + S.trailFar + S.trailNear + byDepth(S.people, 0, 2.9) + S.toes;
  // 手（明るいグレー）とスマホ（黒＋白縁＝プレイヤー）
  const px = 60, py = 285, pw = 270, ph = 420;
  s += `<path d="M${px - 20},${TZ} q-10,-150 40,-180 l20,40 q-20,40 -10,140 z" fill="#a9a9a9" stroke="${G.crowdLine}" stroke-width="2"/>`;
  s += `<path d="M${px + pw + 20},${TZ} q10,-150 -40,-180 l-20,40 q20,40 10,140 z" fill="#a9a9a9" stroke="${G.crowdLine}" stroke-width="2"/>`;
  s += `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="30" fill="${G.black}" stroke="${G.white}" stroke-width="4"/>`;
  const sx = px + 12, sy = py + 14, sw = pw - 24, sh = ph - 28;
  s += `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="20" fill="#f2f2f2"/>`;
  // 通知
  s += `<rect x="${sx + 10}" y="${sy + 12}" width="${sw - 20}" height="44" rx="12" fill="${G.white}" stroke="#999"/>` +
    txt(sx + 22, sy + 31, '通知', 11, '#555', 'start') + txt(sx + 22, sy + 48, '「ホームに謎の跡」が話題に', 12, G.black, 'start');
  // SNS投稿
  s += `<circle cx="${sx + 26}" cy="${sy + 82}" r="12" fill="#9a9a9a"/>` + txt(sx + 46, sy + 80, '通りすがり', 12, G.black, 'start') + txt(sx + 46, sy + 96, '3分前', 10, '#666', 'start');
  s += txt(sx + 14, sy + 124, 'さっき撮った。なにこれ…', 13, G.black, 'start');
  const ix = sx + 14, iy = sy + 138, iw = sw - 28, ih = 170;
  s += `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="8" fill="#cfcfcf"/>`;
  s += `<path d="M${ix + 20},${iy + ih - 10} q60,-40 90,-70 t80,-60" stroke="${G.trail}" stroke-width="9" fill="none" opacity=".8"/>`;
  for (const [x, y] of [[ix + 160, iy + 40], [ix + 120, iy + 60], [ix + 190, iy + 80]]) s += `<circle cx="${x}" cy="${y}" r="10" fill="${G.crowd}"/>`;
  s += `<circle cx="${ix + 22}" cy="${iy + ih - 22}" r="9" fill="${G.black}" stroke="${G.white}" stroke-width="2"/>`; // 写真の端に写る自分
  s += `<circle cx="${ix + 22}" cy="${iy + ih - 22}" r="17" fill="none" stroke="${G.black}" stroke-width="1.5" stroke-dasharray="3 3"/>`;
  s += txt(sx + 14, iy + ih + 24, '♡ 1.2万　↻ 3,402', 11, '#555', 'start');
  s += ui() + label('W5 歩きスマホ');
  s += thumbZone(`<rect x="30" y="${TZ + 60}" width="160" height="90" rx="16" fill="none" stroke="${G.black}" stroke-width="2.5"/>` +
    txt(110, TZ + 100, '下げる／上げる', 13) + txt(110, TZ + 122, '＝前を見る／スマホ', 12) + nameBtn(295));
  Wv.W5 = svg(s);
}

// ===== 書き出し =====
const browser = await chromium.launch();
for (const [name, s] of Object.entries(Wv)) {
  writeFileSync(join(OUT, 'svg', `${name}.svg`), s);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(`<html><body style="margin:0">${s}</body></html>`);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  await page.close();
}
// 一覧（ID衝突を避けるため各画像を img で並べる）
const sw = 260, sh = Math.round(H * sw / W);
const imgs = Object.keys(Wv).map(n => `<img src="data:image/svg+xml;base64,${Buffer.from(Wv[n]).toString('base64')}" width="${sw}" height="${sh}">`).join('');
const sp = await browser.newPage({ viewport: { width: sw * 5 + 14 * 6, height: sh + 28 }, deviceScaleFactor: 2 });
await sp.setContent(`<html><body style="margin:0;background:#fff"><div style="display:flex;gap:14px;padding:14px">${imgs}</div></body></html>`);
await sp.waitForTimeout(300);
await sp.screenshot({ path: join(OUT, 'sheet.png') });
await browser.close();
console.log('done');
