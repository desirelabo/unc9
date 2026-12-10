// 第2ラウンド：縦画面の白黒モック V1〜V5
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/build2.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'v2');
mkdirSync(join(OUT, 'svg'), { recursive: true });

const W = 390, H = 844, TZ = Math.round(H * 0.75); // 親指の操作域の上端
const FONT = "'WenQuanYi Zen Hei', sans-serif";
const G = {
  floor: '#d6d6d6', line: '#bdbdbd', edge: '#a6a6a6', track: '#7a7a7a', rail: '#5e5e5e',
  wall: '#b0b0b0', crowd: '#8c8c8c', crowdLine: '#6a6a6a', trail: '#353535', sole: '#6e6e6e',
  black: '#111111', white: '#ffffff',
};
const txt = (x, y, s, size = 13, fill = G.black, anchor = 'middle', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-family="${FONT}" fill="${fill}" ${extra}>${s}</text>`;
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;

// 共通UI：時計・発車案内・ラベル・操作域
function ui() {
  return `<rect x="12" y="12" width="70" height="30" rx="4" fill="${G.white}" stroke="${G.black}" stroke-width="2"/>` +
    txt(47, 33, '08:42', 15) +
    `<rect x="${W - 182}" y="12" width="170" height="30" rx="4" fill="${G.black}"/>` +
    txt(W - 97, 32, '次発 08:44　残り 01:12', 12, G.white);
}
function label(t) {
  const tw = t.length * 14 + 24;
  return `<rect x="${W - tw - 10}" y="${TZ - 36}" width="${tw}" height="26" rx="13" fill="${G.white}" stroke="${G.black}"/>` +
    txt(W - tw / 2 - 10, TZ - 18, t, 13);
}
function thumbZone(inner) {
  return `<rect x="0" y="${TZ}" width="${W}" height="${H - TZ}" fill="${G.white}"/>` +
    `<line x1="0" y1="${TZ}" x2="${W}" y2="${TZ}" stroke="${G.black}" stroke-width="1.5"/>` +
    txt(W / 2, TZ + 20, '親指の操作域', 11) + inner;
}
const nameBtn = (x = 285, y = TZ + 110) =>
  `<rect x="${x - 70}" y="${y - 32}" width="140" height="64" rx="32" fill="${G.black}"/>` + txt(x, y + 8, '指名', 22, G.white);

// 上から見た人（向き：角度ラジアン、-PI/2 が上）
function topPerson(x, y, dir = -Math.PI / 2, kind = 'crowd', r = 13, extra = '') {
  const pl = kind === 'player', ghost = kind === 'ghost';
  const R = pl || ghost ? r + 3 : r;
  const tx = Math.cos(dir), ty = Math.sin(dir);
  const tri = (k, w) => {
    const ax = x + tx * (R + k), ay = y + ty * (R + k);
    const bx = x + tx * (R + 1) - ty * w, by = y + ty * (R + 1) + tx * w;
    const cx = x + tx * (R + 1) + ty * w, cy = y + ty * (R + 1) - tx * w;
    return `M${ax},${ay} L${bx},${by} L${cx},${cy} Z`;
  };
  if (ghost) return `<g ${extra}><circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${G.black}" stroke-width="2.5" stroke-dasharray="4 3"/><path d="${tri(8, 5)}" fill="none" stroke="${G.black}" stroke-width="1.5"/></g>`;
  let s = `<g ${extra}>`;
  if (pl) s += `<circle cx="${x}" cy="${y}" r="${R + 4}" fill="${G.black}"/>`;
  s += `<circle cx="${x}" cy="${y}" r="${R}" fill="${pl ? G.black : G.crowd}" stroke="${pl ? G.white : G.crowdLine}" stroke-width="${pl ? 3.5 : 2}"/>`;
  s += `<path d="${tri(8, 5)}" fill="${pl ? G.black : G.crowdLine}"/>`;
  return s + '</g>';
}
// 跡（点列）。古い側＝先頭の点ほど薄い。scale で太さ、soleEvery で靴底の模様の間隔
function trail(pts, { scale = 1, soleEvery = 5, opFrom = 0.25, opTo = 0.85, sole = true } = {}) {
  let s = '';
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, w0 = 1] = pts[i - 1], [x1, y1] = pts[i];
    const op = opFrom + (opTo - opFrom) * (i / pts.length);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${G.trail}" stroke-width="${15 * scale * w0}" stroke-linecap="round" opacity="${(op * 0.45).toFixed(2)}"/>`;
    if (i % 2) s += `<line x1="${x0 + 2 * w0}" y1="${y0}" x2="${x1 + 2 * w0}" y2="${y1}" stroke="${G.trail}" stroke-width="${4.5 * scale * w0}" opacity="${op.toFixed(2)}"/>`;
  }
  if (sole) for (let i = 3; i < pts.length; i += soleEvery) {
    const [x, y, w = 1] = pts[i];
    const k = scale * w, off = (Math.floor(i / soleEvery) % 2 ? -5 : 5) * k;
    const op = opFrom + (opTo - opFrom) * (i / pts.length);
    s += `<g transform="translate(${x + off},${y}) scale(${k})" opacity="${op.toFixed(2)}"><rect x="-4.5" y="-9" width="9" height="18" rx="4" fill="${G.trail}"/>` +
      [-5, -1, 3].map(d => `<rect x="-3" y="${d}" width="6" height="2" fill="${G.sole}"/>`).join('') +
      `<rect x="1.5" y="-9" width="3" height="3" fill="${G.floor}"/></g>`;
  }
  return s;
}
// 縦のホーム（上から）：左に線路、点字ブロック、床
function platformTop(x, y, w, h, { dark = 0 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${G.floor}"/>`;
  s += `<rect x="${x}" y="${y}" width="44" height="${h}" fill="${G.track}"/>`;
  for (const rx of [10, 30]) s += `<rect x="${x + rx}" y="${y}" width="4" height="${h}" fill="${G.rail}"/>`;
  s += `<rect x="${x + 44}" y="${y}" width="14" height="${h}" fill="${G.edge}"/>`;
  for (let yy = y + 5; yy < y + h; yy += 10) s += `<circle cx="${x + 51}" cy="${yy}" r="1.8" fill="${G.line}"/>`;
  if (dark) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" opacity="${dark}"/>`;
  return s;
}
const wavy = (x0, y0, y1, amp = 8, step = 8, phase = 0) => {
  const pts = [];
  for (let y = y0; y >= y1; y -= step) pts.push([x0 + Math.sin((y + phase) / 40) * amp, y]);
  return pts;
};

const V = {};

// ===== V1 一人称・首振り =====
{
  const hz = 215, K = TZ - hz; // 床：y = hz + K/z, x = 195 + X*95/z
  const P = (X, z) => [195 + (X * 95) / z, hz + K / z];
  let s = `<rect width="${W}" height="${H}" fill="${G.wall}"/>`;
  // 天井と柱の消失線
  s += `<rect x="0" y="0" width="${W}" height="${hz}" fill="#c4c4c4"/>`;
  for (let z = 1.4; z < 14; z *= 1.45) { const [, y] = P(0, z); s += `<rect x="0" y="${2 * hz - y - 6}" width="${W}" height="3" fill="#b3b3b3"/>`; }
  // 線路・点字ブロック・床（台形）
  const poly = (X0, X1, c) => { const a = P(X0, 1), b = P(X1, 1), c2 = P(X1, 40), d = P(X0, 40); return `<polygon points="${a} ${b} ${c2} ${d}" fill="${c}"/>`; };
  s += poly(-6, -1.9, G.track) + poly(-1.9, -1.55, G.edge) + poly(-1.55, 5, G.floor);
  for (let z = 1; z < 14; z *= 1.18) { const [x0, y] = P(-1.85, z), [x1] = P(-1.6, z); s += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${G.line}" stroke-width="${2 / z + 0.5}"/>`; }
  // 跡：足元から犯人の足元まで
  const cul = [0.35, 4.2];
  const tp = [];
  for (let z = 1.05; z <= cul[1] - 0.15; z += 0.06) { const X = 0.05 + Math.sin(z * 2.2) * 0.12 + (z / cul[1]) * 0.25; const [x, y] = P(X, z); tp.push([x, y, 1 / z]); }
  s += trail(tp.reverse().map((p, i, a) => p), { scale: 1.6, soleEvery: 6, opFrom: 0.85, opTo: 0.2 });
  // 群衆（後ろ姿）。遠い順に描く
  const ppl = [[-0.9, 7.5], [1.2, 6.2], [0.35, 4.2, 'c'], [-0.15, 4.5], [0.95, 4.0], [-1.0, 3.1], [1.6, 2.6], [-0.3, 9.5], [0.8, 10.5], [2.0, 8], [-1.3, 5.5, 'f']];
  ppl.sort((a, b) => b[1] - a[1]);
  for (const [X, z, t] of ppl) {
    const [x, y] = P(X, z), k = 1 / z;
    const bw = 120 * k, bh = 330 * k, hr = 34 * k;
    s += `<ellipse cx="${x}" cy="${y}" rx="${bw * 0.55}" ry="${bw * 0.12}" fill="#000" opacity=".15"/>`;
    s += `<rect x="${x - bw / 2}" y="${y - bh}" width="${bw}" height="${bh}" rx="${bw * 0.35}" fill="${G.crowd}" stroke="${G.crowdLine}" stroke-width="${Math.max(1, 3 * k)}"/>`;
    s += `<circle cx="${x}" cy="${y - bh - hr * 0.7}" r="${hr}" fill="${G.crowd}" stroke="${G.crowdLine}" stroke-width="${Math.max(1, 3 * k)}"/>`;
    if (t === 'f') s += `<path d="M${x - 8 * k * 3},${y - bh - hr * 0.4} l${16 * k * 3},0 l${-8 * k * 3},${10 * k * 3} z" fill="${G.crowdLine}"/>`; // こちら向きの人
  }
  // 足元側をやや暗く（前を見ているので足元が見えにくい）
  s += `<defs><linearGradient id="v1g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient></defs>`;
  s += `<rect x="0" y="${TZ - 170}" width="${W}" height="170" fill="url(#v1g)"/>`;
  // 自分のつま先（プレイヤー）
  for (const dx of [-38, 38]) s += `<path d="M${195 + dx - 26},${TZ} q0,-48 26,-52 q26,4 26,52 z" fill="${G.black}" stroke="${G.white}" stroke-width="4"/>`;
  // 首の角度ゲージ
  s += `<rect x="${W - 22}" y="120" width="8" height="300" rx="4" fill="${G.white}" stroke="${G.black}"/>`;
  s += `<circle cx="${W - 18}" cy="170" r="11" fill="${G.black}" stroke="${G.white}" stroke-width="3"/>`;
  s += txt(W - 18, 112, '前', 11) + txt(W - 18, 438, '足元', 11);
  s += ui() + label('V1 一人称・首振り');
  s += thumbZone(`<rect x="40" y="${TZ + 40}" width="110" height="150" rx="20" fill="none" stroke="${G.black}" stroke-width="2.5"/>` +
    `<path d="M95,${TZ + 58} l-16,22 h32 z M95,${TZ + 172} l-16,-22 h32 z" fill="${G.black}"/>` +
    txt(95, TZ + 120, '上下スワイプ', 12) + txt(95, TZ + 138, '＝首振り', 12) + nameBtn(275));
  V.V1 = svg(s);
}

// ===== V2 靴だけ視点（床すれすれ） =====
{
  const hz = 250, K = TZ - hz; // y = hz + K*0.55/z
  const P = (X, z) => [195 + (X * 120) / z, hz + (K * 0.55) / z];
  let s = `<rect width="${W}" height="${H}" fill="${G.wall}"/>`;
  // 奥の壁はぼかし（縦のすじ）
  for (let x = 0; x < W; x += 26) s += `<rect x="${x}" y="0" width="12" height="${hz}" fill="#a8a8a8" opacity=".5"/>`;
  s += `<rect x="0" y="${hz - 4}" width="${W}" height="${TZ - hz + 4}" fill="${G.floor}"/>`;
  for (let z = 0.6; z < 12; z *= 1.3) { const [, y] = P(0, z); s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${G.line}" stroke-width="${1.5 / z + 0.3}"/>`; }
  { const a = P(-1.8, 0.55), b = P(-1.5, 0.55), c = P(-1.5, 30), d = P(-1.8, 30); s += `<polygon points="${a} ${b} ${c} ${d}" fill="${G.edge}"/>`; }
  // 跡
  const tp = [];
  for (let z = 0.62; z <= 1.62; z += 0.025) { const X = Math.sin(z * 5) * 0.06 + z * 0.12; const [x, y] = P(X, z); tp.push([x, y, 0.8 / z]); }
  s += trail(tp, { scale: 2.2, soleEvery: 7, opFrom: 0.85, opTo: 0.2 });
  // 靴（後ろ姿のかかと）＋すね。type: 0=スニーカー 1=パンプス 2=革靴
  function shoes(X, z, type, lift = false) {
    const [x, y] = P(X, z), k = 1.5 / z;
    let o = '';
    for (const side of [-1, 1]) {
      const sx = x + side * 15 * k, up = lift && side === 1 ? 14 * k : 0;
      o += `<rect x="${sx - 7 * k}" y="${y - 120 * k - up}" width="${16 * k}" height="${110 * k}" fill="#9a9a9a" opacity=".85"/>`; // すね
      if (lift && side === 1) {
        // 持ち上がったかかとから靴底が見える（欠けのある模様）
        o += `<rect x="${sx - 10 * k}" y="${y - 22 * k - up}" width="${20 * k}" height="${24 * k}" rx="${6 * k}" fill="${G.trail}"/>`;
        for (const d of [-14, -8, -2]) o += `<rect x="${sx - 7 * k}" y="${y + d * k - up}" width="${14 * k}" height="${3 * k}" fill="${G.sole}"/>`;
        o += `<rect x="${sx + 4 * k}" y="${y - 22 * k - up}" width="${5 * k}" height="${5 * k}" fill="${G.floor}"/>`;
        continue;
      }
      if (type === 0) o += `<rect x="${sx - 11 * k}" y="${y - 18 * k}" width="${22 * k}" height="${18 * k}" rx="${7 * k}" fill="${G.crowd}" stroke="${G.crowdLine}" stroke-width="${1.5 * k}"/><rect x="${sx - 11 * k}" y="${y - 4 * k}" width="${22 * k}" height="${4 * k}" fill="${G.white}"/>`;
      if (type === 1) o += `<path d="M${sx - 8 * k},${y} l2,${-16 * k} h${12 * k} l2,${16 * k} z" fill="${G.crowd}" stroke="${G.crowdLine}" stroke-width="${1.5 * k}"/><rect x="${sx - 2 * k}" y="${y - 3 * k}" width="${4 * k}" height="${10 * k}" fill="${G.crowdLine}"/>`;
      if (type === 2) o += `<rect x="${sx - 10 * k}" y="${y - 15 * k}" width="${20 * k}" height="${15 * k}" rx="${4 * k}" fill="${G.crowd}" stroke="${G.crowdLine}" stroke-width="${1.5 * k}"/><rect x="${sx - 10 * k}" y="${y - 3 * k}" width="${20 * k}" height="${3 * k}" fill="${G.crowdLine}"/>`;
    }
    return o;
  }
  const list = [[-0.8, 3.0, 1], [0.9, 3.5, 2], [0.2, 4.5, 0], [-0.25, 1.5, 0], [0.32, 1.72, 0, true], [0.75, 1.3, 2], [-0.75, 1.1, 1], [1.1, 2.25, 0], [-1.0, 2.4, 2]];
  list.sort((a, b) => b[1] - a[1]);
  for (const [X, z, t, lift] of list) s += shoes(X, z, t, lift);
  // 自分の靴（手前、黒＋白縁）
  for (const dx of [-60, 60]) s += `<rect x="${195 + dx - 42}" y="${TZ - 70}" width="84" height="74" rx="26" fill="${G.black}" stroke="${G.white}" stroke-width="5"/>`;
  s += ui() + label('V2 靴だけ視点');
  s += thumbZone(`<circle cx="100" cy="${TZ + 110}" r="56" fill="none" stroke="${G.black}" stroke-width="3"/><circle cx="100" cy="${TZ + 110}" r="22" fill="${G.black}"/>` + nameBtn(275));
  V.V2 = svg(s);
}

// ===== V3 監視カメラ縦3分割 =====
{
  const top = 52, gap = 6, ph = Math.floor((TZ - top - 10 - gap * 2) / 3);
  let s = `<rect width="${W}" height="${H}" fill="${G.black}"/>`;
  const cams = [
    { id: 'CAM 1', people: [[120, 70, 'c'], [150, 120], [220, 60], [300, 100], [260, 150], [95, 150]], trailIn: [130, 82, 125, ph], sel: false },
    { id: 'CAM 2', people: [[240, 50], [300, 140], [110, 120]], trail: [135, ph, 140, 0], sel: true },
    { id: 'CAM 3', people: [[290, 60], [100, 40]], trailFrom: [150, 0, 160, 90], player: [165, 120], sel: false },
  ];
  cams.forEach((c, i) => {
    const y0 = top + i * (ph + gap);
    let b = platformTop(0, 0, W, ph);
    // 跡：カメラをまたいで続く
    if (i === 0) b += trail(wavy(127, ph, 92, 6, 7).map(([x, y]) => [x, y]), { scale: 0.9, soleEvery: 5, opFrom: 0.6, opTo: 0.85 });
    if (i === 1) b += trail(wavy(138, ph, 0, 7, 7, 30), { scale: 0.9, soleEvery: 5, opFrom: 0.4, opTo: 0.6 });
    if (i === 2) b += trail(wavy(160, 100, 0, 6, 7, 60), { scale: 0.9, soleEvery: 5, opFrom: 0.2, opTo: 0.4 });
    for (const [x, y] of c.people) b += topPerson(x, y, -Math.PI / 2 + (x % 3 - 1) * 0.15, 'crowd', 11);
    if (c.player) b += topPerson(c.player[0], c.player[1], -Math.PI / 2, 'player', 11);
    // 映像らしさ：走査線と枠
    for (let yy = 0; yy < ph; yy += 4) b += `<rect x="0" y="${yy}" width="${W}" height="1" fill="#000" opacity=".08"/>`;
    if (!c.sel) b += `<rect x="0" y="0" width="${W}" height="${ph}" fill="#000" opacity=".45"/>`;
    b += `<rect x="1" y="1" width="${W - 2}" height="${ph - 2}" fill="none" stroke="${c.sel ? G.white : '#555'}" stroke-width="${c.sel ? 4 : 2}"/>`;
    b += `<rect x="8" y="${ph - 28}" width="150" height="20" fill="#000" opacity=".7"/>` + txt(14, ph - 13, `${c.id}　08:42:${13 + i}`, 12, G.white, 'start');
    b += `<circle cx="${W - 46}" cy="${ph - 18}" r="5" fill="${G.white}"/>` + txt(W - 36, ph - 13, 'REC', 11, G.white, 'start');
    s += `<g transform="translate(0,${y0})">${b}</g>`;
  });
  s += ui() + label('V3 監視カメラ3分割');
  s += thumbZone(['CAM 1', 'CAM 2', 'CAM 3'].map((t, i) =>
    `<rect x="${24 + i * 64}" y="${TZ + 50}" width="56" height="44" rx="8" fill="${i === 1 ? G.black : G.white}" stroke="${G.black}" stroke-width="2"/>` + txt(52 + i * 64, TZ + 77, t.replace('CAM ', ''), 16, i === 1 ? G.white : G.black)).join('') +
    txt(110, TZ + 116, 'カメラ切替', 12) + nameBtn(300, TZ + 72) +
    `<rect x="24" y="${TZ + 140}" width="${W - 48}" height="40" rx="20" fill="none" stroke="${G.black}" stroke-width="2"/>` + txt(W / 2, TZ + 166, 'CAM 3 内を移動（ドラッグ）', 12));
  V.V3 = svg(s);
}

// ===== V4 断面図・多層の駅 =====
{
  let s = `<rect width="${W}" height="${H}" fill="#9e9e9e"/>`;
  const floors = [{ y: 220, name: 'コンコース' }, { y: 395, name: '中間通路' }, { y: 570, name: 'ホーム' }];
  // 各階の空間
  floors.forEach((f, i) => {
    s += `<rect x="0" y="${f.y - 150}" width="${W}" height="150" fill="${G.floor}"/>`;
    s += `<rect x="0" y="${f.y}" width="${W}" height="18" fill="#8a8a8a"/>`; // 床スラブ
    for (let x = -20; x < W; x += 12) s += `<line x1="${x}" y1="${f.y + 18}" x2="${x + 12}" y2="${f.y}" stroke="#7a7a7a" stroke-width="1"/>`;
    s += `<rect x="8" y="${f.y - 144}" width="${f.name.length * 13 + 14}" height="20" rx="10" fill="${G.white}" stroke="${G.black}"/>` + txt(15 + f.name.length * 6.5, f.y - 129, f.name, 12);
  });
  // 改札（コンコース）
  for (const x of [250, 285, 320]) s += `<rect x="${x}" y="${floors[0].y - 40}" width="14" height="40" fill="#9a9a9a" stroke="${G.crowdLine}"/>`;
  // 線路と電車（ホームの下）
  s += `<rect x="0" y="${floors[2].y + 18}" width="${W}" height="${TZ - floors[2].y - 18}" fill="${G.track}"/>`;
  s += `<rect x="180" y="${floors[2].y - 110}" width="230" height="104" rx="10" fill="#9c9c9c" stroke="${G.crowdLine}" stroke-width="2"/>`;
  for (let x = 196; x < 400; x += 46) s += `<rect x="${x}" y="${floors[2].y - 96}" width="32" height="34" rx="3" fill="#c8c8c8"/>`;
  // 階段（斜め）
  const stairs = (x0, y0, x1, y1) => {
    let o = `<polygon points="${x0},${y0} ${x1},${y1} ${x1},${y1 + 18} ${x0 + 30},${y0}" fill="#bdbdbd"/>`;
    const n = 9;
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; o += `<line x1="${x}" y1="${y}" x2="${x + (x1 - x0) / n}" y2="${y}" stroke="${G.crowdLine}" stroke-width="2"/>`; }
    return o;
  };
  s += stairs(140, floors[2].y, 40, floors[1].y + 2);   // ホーム→中間（左）
  s += stairs(250, floors[1].y, 350, floors[0].y + 2);  // 中間→コンコース（右）
  // 跡：ホーム右から左の階段へ、中間を右へ、階段を上がってコンコースへ
  const tp = [];
  for (let x = 160; x >= 140; x -= 6) tp.push([x, floors[2].y - 4]);
  for (let i = 0; i <= 12; i++) tp.push([140 - 100 * i / 12, floors[2].y - 4 - (floors[2].y - floors[1].y) * i / 12]);
  for (let x = 40; x <= 250; x += 8) tp.push([x, floors[1].y - 4]);
  for (let i = 0; i <= 12; i++) tp.push([250 + 100 * i / 12, floors[1].y - 4 - (floors[1].y - floors[0].y) * i / 12]);
  for (let x = 350; x >= 300; x -= 7) tp.push([x, floors[0].y - 4]);
  s += trail(tp.map(([x, y]) => [x, y, 0.5]), { scale: 1, soleEvery: 9, opFrom: 0.2, opTo: 0.9 });
  // 横から見た人
  const side = (x, fy, kind = 'crowd', dir = 1) => {
    const pl = kind === 'player', w = pl ? 18 : 15, h = pl ? 40 : 34, hr = pl ? 9 : 7.5;
    const f = pl ? G.black : G.crowd, l = pl ? G.white : G.crowdLine;
    return `<rect x="${x - w / 2}" y="${fy - h}" width="${w}" height="${h}" rx="${w / 2}" fill="${f}" stroke="${l}" stroke-width="${pl ? 3 : 1.5}"/>` +
      `<circle cx="${x}" cy="${fy - h - hr + 3}" r="${hr}" fill="${f}" stroke="${l}" stroke-width="${pl ? 3 : 1.5}"/>` +
      `<path d="M${x + dir * hr},${fy - h - hr - 1} l${dir * 6},4 l${-dir * 6},4 z" fill="${pl ? G.white : G.crowdLine}"/>`;
  };
  s += side(185, floors[2].y, 'player', -1);
  s += side(100, floors[2].y, 'crowd', 1) + side(60, floors[2].y, 'crowd', -1);
  s += side(130, floors[1].y, 'crowd', 1) + side(330, floors[1].y, 'crowd', -1);
  s += side(292, floors[0].y, 'crowd', -1) + side(262, floors[0].y - 2, 'crowd', -1) + side(200, floors[0].y, 'crowd', 1) + side(120, floors[0].y, 'crowd', -1) + side(60, floors[0].y, 'crowd', 1);
  // 注目している階の表示
  s += `<rect x="2" y="${floors[0].y - 150}" width="${W - 4}" height="150" fill="none" stroke="${G.black}" stroke-width="4" stroke-dasharray="10 6"/>`;
  s += ui() + label('V4 断面図・多層の駅');
  s += thumbZone(`<rect x="30" y="${TZ + 44}" width="70" height="140" rx="12" fill="none" stroke="${G.black}" stroke-width="2"/>` +
    ['上', '中', 'ホ'].map((t, i) => `<rect x="38" y="${TZ + 52 + i * 44}" width="54" height="36" rx="8" fill="${i === 0 ? G.black : G.white}" stroke="${G.black}"/>` + txt(65, TZ + 76 + i * 44, t, 15, i === 0 ? G.white : G.black)).join('') +
    txt(150, TZ + 116, '← 見る階', 12) + nameBtn(290));
  V.V4 = svg(s);
}

// ===== V5 巻き戻しタイムライン =====
{
  const nowY = 52, nowH = 330, pastY = nowY + nowH + 8, pastH = TZ - pastY - 10;
  let s = `<rect width="${W}" height="${H}" fill="${G.black}"/>`;
  // 現在
  let a = platformTop(0, 0, W, nowH);
  a += trail(wavy(175, 290, 70, 8, 7), { scale: 0.95, soleEvery: 5, opFrom: 0.2, opTo: 0.85 });
  for (const [x, y, d] of [[175, 55], [150, 40], [205, 75], [300, 120], [110, 160], [270, 220], [330, 40], [95, 70]]) a += topPerson(x, y, -Math.PI / 2 + (d || 0), 'crowd', 12);
  a += topPerson(180, 305, -Math.PI / 2, 'player', 12);
  a += `<rect x="8" y="${nowH - 30}" width="74" height="22" rx="11" fill="${G.white}" stroke="${G.black}"/>` + txt(45, nowH - 14, '現在', 13);
  s += `<g transform="translate(0,${nowY})">${a}</g>`;
  // 10秒前（録画）
  let b = platformTop(0, 0, W, pastH, {});
  b += trail(wavy(175, 150, 110, 8, 7), { scale: 0.95, soleEvery: 5, opFrom: 0.5, opTo: 0.85 });
  for (const [x, y] of [[176, 98], [150, 60], [230, 40], [310, 170], [115, 175], [280, 90], [90, 30]]) b += topPerson(x, y, -Math.PI / 2, 'crowd', 12);
  b += topPerson(196, 168, -Math.PI / 2, 'ghost', 12); // 跡の出始めにいた「誰か」（前の周回の自分の伏線）
  b += txt(196, 205, '？', 18, G.black, 'middle', 'font-weight="bold"');
  for (let yy = 0; yy < pastH; yy += 3) b += `<rect x="0" y="${yy}" width="${W}" height="1" fill="#000" opacity=".1"/>`;
  b += `<rect x="0" y="0" width="${W}" height="${pastH}" fill="#000" opacity=".12"/>`;
  b += `<rect x="1.5" y="1.5" width="${W - 3}" height="${pastH - 3}" fill="none" stroke="${G.white}" stroke-width="3" stroke-dasharray="8 6"/>`;
  b += `<rect x="8" y="${pastH - 30}" width="104" height="22" rx="11" fill="${G.black}"/>` + txt(60, pastH - 14, '10秒前', 13, G.white);
  b += `<circle cx="${W - 50}" cy="${pastH - 19}" r="5" fill="${G.white}"/>` + txt(W - 40, pastH - 14, 'REC', 11, G.white, 'start');
  s += `<g transform="translate(0,${pastY})">${b}</g>`;
  s += ui() + label('V5 巻き戻し');
  // つまみ（時間）
  const sx0 = 30, sx1 = W - 30, kx = sx0 + (sx1 - sx0) * (1 - 10 / 15);
  s += thumbZone(`<line x1="${sx0}" y1="${TZ + 60}" x2="${sx1}" y2="${TZ + 60}" stroke="${G.black}" stroke-width="5" stroke-linecap="round"/>` +
    [0, 5, 10, 15].map(t => { const x = sx1 - (sx1 - sx0) * t / 15; return `<line x1="${x}" y1="${TZ + 48}" x2="${x}" y2="${TZ + 72}" stroke="${G.black}" stroke-width="2"/>` + txt(x, TZ + 92, t ? `-${t}秒` : '今', 11); }).join('') +
    `<circle cx="${kx}" cy="${TZ + 60}" r="15" fill="${G.black}" stroke="${G.white}" stroke-width="3"/>` + nameBtn(W / 2, TZ + 148));
  V.V5 = svg(s);
}

// ===== 書き出し =====
const browser = await chromium.launch();
for (const [name, s] of Object.entries(V)) {
  writeFileSync(join(OUT, 'svg', `${name}.svg`), s);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(`<html><body style="margin:0">${s}</body></html>`);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  await page.close();
}
const sw = 260, sh = Math.round(H * sw / W);
const sheet = `<html><body style="margin:0;background:#fff"><div style="display:flex;gap:14px;padding:14px">` +
  Object.values(V).map(s => `<div>${s.replace(`width="${W}" height="${H}"`, `width="${sw}" height="${sh}"`)}</div>`).join('') + `</div></body></html>`;
const sp = await browser.newPage({ viewport: { width: sw * 5 + 14 * 6, height: sh + 28 }, deviceScaleFactor: 2 });
await sp.setContent(sheet);
await sp.screenshot({ path: join(OUT, 'sheet.png') });
await browser.close();
console.log('done');
