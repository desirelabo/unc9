// 第4ラウンド：色付きの画づくり 5 案（C1〜C5）。今の試作の画面構成（上 3/4 が一人称・下 1/4 が HUD）のまま、
// 色・光・質感の方向だけを大きく変える。人だけがピントでぼけ、床の物はぼけない（試作の決まり）。
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/build4.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'v4');
mkdirSync(join(OUT, 'svg'), { recursive: true });

const W = 390, H = 844, GZ = 634; // GZ：ゲーム画面の下端（ここから下が HUD）
const FONT = "'IPAGothic', 'WenQuanYi Zen Hei', sans-serif";
const VX = 195, VY = 250; // 消失点
/** 奥行き d [m]・横 X [m] の床の点 → 画面 */
const P = (X, d) => [VX + (X * 95) / d, VY + 330 / d];
const VPX = 194 / 1; // 縦 1m の px（奥行き 1m のとき）
const FOCUS = 3.5; // 焦点の距離 [m]（犯人に合っている場面）
const WALL = 2.4; // 通路の半幅 [m]（広げた案）
const t = (x, y, s, size, fill, anchor = 'start', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-family="${FONT}" fill="${fill}" ${extra}>${s}</text>`;
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${fill}" ${extra}/>`;

// ---- 場面の共通データ ----
const PEOPLE = [
  // X, d, 服の柄の番号, 犯人か
  [0.6, 16, 0], [-1.2, 13, 1], [1.5, 12, 2], [0.2, 10, 3], [-0.5, 7.5, 0], [0.9, 6.5, 1],
  [1.8, 5, 2], [-1.6, 4.5, 3], [0.45, 3.5, 0, true], [1.3, 2.6, 2], [-0.95, 2.2, 1],
].sort((a, b) => b[1] - a[1]);
const MIMICS = [[0.55, 1.35], [0.05, 1.95], [0.75, 2.7], [0.3, 3.2]]; // 擬態物（チョコに似たウンコ）
const REALS = [[-1.05, 1.6, 'gem'], [1.45, 2.2, 'choco']]; // 本物
const LIGHTS = [1.6, 2.6, 4, 6.5, 10, 16];
const blurOf = (d) => Math.min(9, Math.abs(1 / d - 1 / FOCUS) * 42);

function filters(extra = '') {
  const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  return `<defs>${steps.map((b) => `<filter id="b${b}" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="${b}"/></filter>`).join('')}
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.18"/></feComponentTransfer></filter>
  <radialGradient id="vig" cx="50%" cy="45%" r="70%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.55"/></radialGradient>
  <clipPath id="game"><rect width="${W}" height="${GZ}"/></clipPath>${extra}</defs>`;
}

/** 通路（床・左右の壁・天井）。c は配色 */
function corridor(c) {
  const [fl0, fr0] = [P(-WALL, 0.55), P(WALL, 0.55)];
  const [fl1, fr1] = [P(-WALL, 40), P(WALL, 40)];
  const top = (X, d) => [VX + (X * 95) / d, VY - 174 / d];
  const [cl0, cr0, cl1, cr1] = [top(-WALL, 0.55), top(WALL, 0.55), top(-WALL, 40), top(WALL, 40)];
  let s = poly([cl0, cr0, cr1, cl1], c.ceil); // 天井
  s += poly([cl0, cl1, fl1, fl0], c.wallL) + poly([cr0, cr1, fr1, fr0], c.wallR); // 壁
  s += poly([fl0, fr0, fr1, fl1], c.floor); // 床
  // 床の目地（奥行き方向の帯）
  for (let d = 0.8; d < 30; d *= 1.35) {
    const [a, b] = [P(-WALL, d), P(WALL, d)];
    s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c.joint}" stroke-width="${Math.max(0.5, 2 / d)}"/>`;
  }
  // 点字ブロック（左の壁沿い）
  s += poly([P(-WALL + 0.25, 0.55), P(-WALL + 0.55, 0.55), P(-WALL + 0.55, 40), P(-WALL + 0.25, 40)], c.tactile);
  return s;
}
/** 天井の照明 */
const lights = (fill, glow = '') =>
  LIGHTS.map((d) => {
    const [x, y] = [VX, VY - 170 / d];
    const w = 70 / d, h = Math.max(2, 9 / d);
    return (glow ? `<ellipse cx="${x}" cy="${y + h}" rx="${w * 1.6}" ry="${h * 3}" fill="${glow}" opacity="0.35" filter="url(#b6)"/>` : '') +
      `<rect x="${x - w}" y="${y}" width="${w * 2}" height="${h}" rx="${h / 2}" fill="${fill}"/>`;
  }).join('');
/** 照明の下の床の光だまり */
const pools = (fill, op) =>
  LIGHTS.map((d) => {
    const [x, y] = P(0, d * 1.05);
    return `<ellipse cx="${x}" cy="${y}" rx="${190 / d}" ry="${40 / d}" fill="${fill}" opacity="${op}" filter="url(#b8)"/>`;
  }).join('');

/** 1 人（胴＋頭）。fill は服、opts で縁の光・柄・反射 */
function person([X, d, pat, culprit], c, opts = {}) {
  const [x, y] = P(X, d);
  const h = (1.7 * VPX) / d, w = (0.86 * 95) / d, r = (0.13 * VPX) / d;
  const fill = typeof c.person === 'function' ? c.person(pat, culprit, d) : c.person;
  const b = Math.round(blurOf(d));
  let body = `<rect x="${x - w / 2}" y="${y - h + r * 2.2}" width="${w}" height="${h - r * 2.2}" rx="${w * 0.42}" fill="${fill}"/>` +
    `<circle cx="${x}" cy="${y - h + r * 1.1}" r="${r}" fill="${c.skin ? c.skin(pat) : fill}"/>`;
  if (opts.pattern) body += opts.pattern(x, y, w, h, r, pat);
  if (opts.rim) body += `<rect x="${x - w / 2}" y="${y - h + r * 2.2}" width="${w}" height="${h - r * 2.2}" rx="${w * 0.42}" fill="none" stroke="${opts.rim}" stroke-width="${Math.max(1, 5 / d)}" opacity="0.8"/>`;
  const shadow = `<ellipse cx="${x}" cy="${y}" rx="${w * 0.7}" ry="${w * 0.14}" fill="${c.shadow}" opacity="0.55" filter="url(#b${Math.min(9, b + 2)})"/>`;
  const refl = opts.reflect ? `<g transform="translate(0 ${2 * y}) scale(1 -1)" opacity="0.28" filter="url(#b${Math.min(9, b + 3)})">${body}</g>` : '';
  return shadow + refl + `<g filter="url(#b${b})">${body}</g>`;
}

/** 床の物：擬態物（ぽってりした茶色の滴。ぼかさない） */
function mimic([X, d], c, opts = {}) {
  const [x, y] = P(X, d);
  const s = 42 / d;
  return `<ellipse cx="${x}" cy="${y + s * 0.18}" rx="${s * 0.62}" ry="${s * 0.16}" fill="${c.shadow}" opacity="0.5"/>` +
    `<path d="M${x - s * 0.5},${y + s * 0.1} Q${x - s * 0.55},${y - s * 0.35} ${x - s * 0.05},${y - s * 0.62} Q${x + s * 0.1},${y - s * 0.8} ${x + s * 0.06},${y - s * 0.95} Q${x + s * 0.5},${y - s * 0.55} ${x + s * 0.52},${y + s * 0.05} Z" fill="${c.mimic}" ${opts.stroke ? `stroke="${opts.stroke}" stroke-width="${Math.max(1, 3 / d)}"` : ''}/>` +
    `<ellipse cx="${x - s * 0.18}" cy="${y - s * 0.42}" rx="${s * 0.1}" ry="${s * 0.16}" fill="${c.gloss}" opacity="0.85"/>`;
}
/** 床の物：本物（宝石・包み紙のチョコ） */
function real([X, d, kind], c, opts = {}) {
  const [x, y] = P(X, d);
  const s = 44 / d;
  const st = opts.stroke ? `stroke="${opts.stroke}" stroke-width="${Math.max(1, 3 / d)}"` : '';
  const sh = `<ellipse cx="${x}" cy="${y + s * 0.16}" rx="${s * 0.6}" ry="${s * 0.14}" fill="${c.shadow}" opacity="0.5"/>`;
  if (kind === 'gem')
    return sh + poly([[x - s * 0.45, y - s * 0.3], [x - s * 0.2, y - s * 0.6], [x + s * 0.2, y - s * 0.6], [x + s * 0.45, y - s * 0.3], [x, y + s * 0.15]], c.gem, st) +
      poly([[x - s * 0.2, y - s * 0.6], [x, y - s * 0.3], [x + s * 0.2, y - s * 0.6]], c.gloss, 'opacity="0.7"');
  return sh + `<rect x="${x - s * 0.5}" y="${y - s * 0.42}" width="${s}" height="${s * 0.5}" rx="${s * 0.08}" fill="${c.wrap}" ${st}/>` +
    poly([[x - s * 0.5, y - s * 0.38], [x - s * 0.75, y - s * 0.55], [x - s * 0.75, y - s * 0.05], [x - s * 0.5, y - s * 0.12]], c.wrap, st) +
    poly([[x + s * 0.5, y - s * 0.38], [x + s * 0.75, y - s * 0.55], [x + s * 0.75, y - s * 0.05], [x + s * 0.5, y - s * 0.12]], c.wrap, st) +
    `<rect x="${x - s * 0.35}" y="${y - s * 0.36}" width="${s * 0.25}" height="${s * 0.1}" fill="${c.gloss}" opacity="0.8"/>`;
}
/** 足元：踏む範囲とつま先 */
function feet(c) {
  const [x, y] = P(0, 1.05);
  return `<ellipse cx="${x}" cy="${y}" rx="${36}" ry="${10}" fill="none" stroke="${c.zone}" stroke-width="2" stroke-dasharray="5 5" opacity="0.9"/>` +
    `<ellipse cx="${VX - 44}" cy="${GZ + 6}" rx="30" ry="44" fill="${c.shoe}" filter="url(#b3)"/>` +
    `<ellipse cx="${VX + 44}" cy="${GZ + 6}" rx="30" ry="44" fill="${c.shoe}" filter="url(#b3)"/>`;
}
/** HUD（下 1/4）。h は配色 */
function hud(h, title) {
  let s = `<rect y="${GZ}" width="${W}" height="${H - GZ}" fill="${h.bg}"/>`;
  if (h.texture) s += h.texture;
  s += t(20, GZ + 34, '犯人まで あと <tspan font-size="22" font-weight="bold">42</tspan> 秒', 15, h.ink);
  s += t(20, GZ + 62, '失敗まで あと', 15, h.ink) + [0, 1, 2, 3].map((i) => `<circle cx="${132 + i * 20}" cy="${GZ + 57}" r="7" fill="${i < 3 ? h.accent : 'none'}" stroke="${h.accent}" stroke-width="2"/>`).join('');
  s += t(20, GZ + 90, '点数', 15, h.ink) + t(62, GZ + 91, '120', 18, h.accent, 'start', 'font-weight="bold"');
  s += t(20, GZ + 120, '見抜き', 13, h.sub);
  s += `<rect x="20" y="${GZ + 128}" width="200" height="10" rx="5" fill="${h.track}"/><rect x="20" y="${GZ + 128}" width="124" height="10" rx="5" fill="${h.accent}"/>`;
  // 焦点の目盛り
  const sx = 350;
  s += `<line x1="${sx}" y1="${GZ + 22}" x2="${sx}" y2="${GZ + 182}" stroke="${h.sub}" stroke-width="1.5"/>`;
  [[8, 22], [4, 62], [2, 112], [1, 182]].forEach(([m, dy]) => (s += `<line x1="${sx}" y1="${GZ + dy}" x2="${sx + 8}" y2="${GZ + dy}" stroke="${h.sub}"/>` + t(sx + 12, GZ + dy + 4, `${m}m`, 11, h.sub)));
  s += poly([[sx - 4, GZ + 78], [sx - 14, GZ + 72], [sx - 14, GZ + 84]], h.accent) + t(sx - 18, GZ + 83, '3.5m', 14, h.ink, 'end', 'font-weight="bold"');
  s += t(W / 2, H - 14, '上下＝焦点／左右＝よける', 11, h.sub, 'middle');
  s += `<rect x="${W - 12 - title.length * 13 - 20}" y="${GZ - 34}" width="${title.length * 13 + 20}" height="24" rx="12" fill="${h.labelBg}"/>` + t(W - 22, GZ - 17, title, 13, h.labelInk, 'end');
  return s;
}

// ---- 5 案 ----
const STYLES = {
  // C1 撮影監督：青緑の影と琥珀の照明（ティール＆アンバー）。暖色の物が寒色の床から浮く
  C1: (title) => {
    const c = { ceil: '#0d2229', wallL: '#173a43', wallR: '#12313a', floor: '#244850', joint: '#1a383f', tactile: '#b8862e',
      person: (p, cu, d) => ['#35606a', '#2c525b', '#416f78', '#2a4b53'][p], shadow: '#05141a', mimic: '#6b3519', gloss: '#ffd9a0',
      gem: '#ffbf47', wrap: '#e0a33a', zone: '#ffb35c', shoe: '#0a1a1f' };
    return corridor(c) + pools('#ffa94d', 0.55) + lights('#fff1d6', '#ffb35c') +
      PEOPLE.map((p) => person(p, c, { rim: '#ffb35c' })).join('') + MIMICS.map((m) => mimic(m, c)).join('') + REALS.map((r) => real(r, c)).join('') +
      feet(c) + `<rect width="${W}" height="${GZ}" fill="url(#vig)"/><rect width="${W}" height="${GZ}" filter="url(#grain)"/>` +
      hud({ bg: '#0b1d22', ink: '#f3e6d0', sub: '#7fa3a8', accent: '#ffb35c', track: '#21424a', labelBg: '#ffb35c', labelInk: '#0b1d22' }, title);
  },
  // C2 グラフィックデザイナー：リソグラフの 2 色刷り（青緑＋蛍光ピンク、紙の地、網点、版ずれ）
  C2: (title) => {
    const teal = '#1e6e77', pink = '#ff4f8b', paper = '#f4ecdc';
    const c = { ceil: paper, wallL: 'url(#dotsP)', wallR: 'url(#dotsP2)', floor: 'url(#dotsT)', joint: teal, tactile: pink,
      person: pink, shadow: teal, mimic: teal, gloss: paper, gem: pink, wrap: pink, zone: teal, shoe: teal };
    const ghost = PEOPLE.map(([X, d, p, cu]) => person([X - 0.06 * d, d, p, cu], { ...c, person: teal, shadow: 'none' })).join('');
    return `<rect width="${W}" height="${GZ}" fill="${paper}"/>` + corridor(c) + lights(teal) +
      `<g opacity="0.55" style="mix-blend-mode:multiply">${ghost}</g><g style="mix-blend-mode:multiply" opacity="0.9">${PEOPLE.map((p) => person(p, c)).join('')}</g>` +
      MIMICS.map((m) => mimic(m, c)).join('') + REALS.map((r) => real(r, c, { stroke: teal })).join('') + feet(c) +
      `<rect width="${W}" height="${GZ}" filter="url(#grain)" opacity="0.7"/>` +
      hud({ bg: paper, ink: teal, sub: '#5f9aa0', accent: pink, track: '#e3d6bf', labelBg: teal, labelInk: paper,
        texture: `<rect y="${GZ}" width="${W}" height="${H - GZ}" filter="url(#grain)" opacity="0.6"/>` }, title);
  },
  // C3 ライティングアーティスト：雨上がりの夕暮れ。屋根の外に空、濡れた床に人と光が映る
  C3: (title) => {
    const c = { ceil: '#2b2450', wallL: '#3a2f63', wallR: 'url(#sky)', floor: 'url(#wet)', joint: '#3d3566', tactile: '#e9b949',
      person: (p) => ['#24203f', '#2e2850', '#1d1a36', '#352c57'][p], shadow: '#100d22', mimic: '#5b2e1c', gloss: '#ffe3c4',
      gem: '#7ff0e0', wrap: '#ff8a65', zone: '#ff8a65', shoe: '#120f26' };
    const streaks = LIGHTS.map((d) => { const [x, y] = P(0, d * 0.7); return `<rect x="${x - 3 / d}" y="${y - 2}" width="${6 / d + 2}" height="${120 / d}" fill="#ffc48a" opacity="0.35" filter="url(#b3)"/>`; }).join('');
    return corridor(c) + lights('#ffe2b8', '#ff9e6b') + streaks +
      PEOPLE.map((p) => person(p, c, { reflect: true, rim: '#ff9e6b' })).join('') + MIMICS.map((m) => mimic(m, c)).join('') + REALS.map((r) => real(r, c)).join('') +
      feet(c) + `<rect width="${W}" height="${GZ}" fill="url(#vig)"/>` +
      hud({ bg: '#191532', ink: '#f5e9ff', sub: '#9d92c9', accent: '#ff8a65', track: '#2e2852', labelBg: '#ff8a65', labelInk: '#191532' }, title);
  },
  // C4 絵本作家：切り絵とガッシュ。黄土・セージ・赤茶、紙の地、手で切った縁、服に柄
  C4: (title) => {
    const ink = '#4a3426';
    const c = { ceil: '#efe2c4', wallL: '#9db38a', wallR: '#b8c89f', floor: '#e3bf7f', joint: '#cfa565', tactile: '#c8643b',
      person: (p) => ['#c8643b', '#5f7f8f', '#d9a441', '#7d5a8c'][p], skin: () => '#f1d3b3', shadow: '#8a6239', mimic: '#6e4126', gloss: '#fff3dc',
      gem: '#3f8f8a', wrap: '#d84b4b', zone: ink, shoe: ink };
    const pattern = (x, y, w, h, r, p) => {
      const top = y - h + r * 2.2;
      if (p === 0) return [1, 2, 3, 4].map((i) => `<rect x="${x - w / 2}" y="${top + ((h - r * 2.2) * i) / 5}" width="${w}" height="${(h - r * 2.2) / 14}" fill="#f4e3c3" opacity="0.8"/>`).join('');
      if (p === 2) return [0.3, 0.6].map((f) => `<circle cx="${x - w / 5}" cy="${top + (h - r * 2.2) * f}" r="${w / 10}" fill="#f4e3c3"/><circle cx="${x + w / 5}" cy="${top + (h - r * 2.2) * (f + 0.15)}" r="${w / 10}" fill="#f4e3c3"/>`).join('');
      return '';
    };
    return `<g filter="url(#rough)">${corridor(c)}</g>` + lights('#fff7e3') +
      `<g filter="url(#rough)">${PEOPLE.map((p) => person(p, c, { pattern })).join('')}</g>` +
      MIMICS.map((m) => mimic(m, c, { stroke: ink })).join('') + REALS.map((r) => real(r, c, { stroke: ink })).join('') + feet(c) +
      `<rect width="${W}" height="${GZ}" filter="url(#paper)"/>` +
      hud({ bg: '#f3e7cc', ink, sub: '#8a6e57', accent: '#c8643b', track: '#e2d0aa', labelBg: ink, labelInk: '#f3e7cc',
        texture: `<rect y="${GZ}" width="${W}" height="${H - GZ}" filter="url(#paper)"/>` }, title);
  },
  // C5 ゲーム UX デザイナー：色は情報。画面は白黒のまま、ピントの合った奥行きの帯と、床の物だけに色が入る
  C5: (title) => {
    const inFocus = (d) => Math.abs(1 / d - 1 / FOCUS) < 0.05;
    const c = { ceil: '#cfcfcf', wallL: '#9a9a9a', wallR: '#b4b4b4', floor: '#d9d9d9', joint: '#c2c2c2', tactile: '#a8a8a8',
      person: (p, cu, d) => (inFocus(d) ? ['#e4572e', '#2e86ab', '#f2a541', '#6a4c93'][p] : '#8a8a8a'), skin: () => '#7a7a7a',
      shadow: '#555', mimic: '#7a4524', gloss: '#ffe8cc', gem: '#16c1a6', wrap: '#e8b33a', zone: '#16c1a6', shoe: '#2b2b2b' };
    const [a, b] = [P(-WALL, FOCUS), P(WALL, FOCUS)];
    const band = poly([P(-WALL, FOCUS * 0.85), P(WALL, FOCUS * 0.85), P(WALL, FOCUS * 1.2), P(-WALL, FOCUS * 1.2)], '#16c1a6', 'opacity="0.16"') +
      `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#16c1a6" stroke-width="2"/>`;
    const tag = `<rect x="10" y="${a[1] - 22}" width="86" height="20" rx="10" fill="#16c1a6"/>` + t(53, a[1] - 7, 'ピント 3.5m', 12, '#111', 'middle', 'font-weight="bold"');
    return corridor(c) + lights('#ffffff') + band + PEOPLE.map((p) => person(p, c)).join('') +
      MIMICS.map((m) => mimic(m, c)).join('') + REALS.map((r) => real(r, c)).join('') + feet(c) + tag +
      `<rect width="${W}" height="${GZ}" filter="url(#grain)" opacity="0.5"/>` +
      hud({ bg: '#111111', ink: '#f2f2f2', sub: '#8c8c8c', accent: '#16c1a6', track: '#2a2a2a', labelBg: '#16c1a6', labelInk: '#111' }, title);
  },
};
const EXTRA_DEFS = `
  <pattern id="dotsT" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#f4ecdc"/><circle cx="3" cy="3" r="1.7" fill="#1e6e77"/></pattern>
  <pattern id="dotsP" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#f4ecdc"/><circle cx="2.5" cy="2.5" r="1.5" fill="#ff4f8b"/></pattern>
  <pattern id="dotsP2" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#f4ecdc"/><circle cx="3.5" cy="3.5" r="1.4" fill="#ff4f8b"/></pattern>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2d6b"/><stop offset="0.45" stop-color="#b8577a"/><stop offset="0.7" stop-color="#ff9e6b"/><stop offset="1" stop-color="#3a2f63"/></linearGradient>
  <linearGradient id="wet" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2a2550"/><stop offset="0.7" stop-color="#4a3c74"/><stop offset="1" stop-color="#c07a8a"/></linearGradient>
  <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="3" seed="2"/><feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.33  0 0 0 0 0.2  0 0 0 0.22 0"/></filter>`;

const NAMES = {
  C1: ['C1 シネマ', '撮影監督', '青緑の影に琥珀の照明。暖色の物が寒色の床から浮く'],
  C2: ['C2 リソ刷り', 'グラフィックデザイナー', '2 色刷りの網点と版ずれ。人はインクの重なりで、物は線で読む'],
  C3: ['C3 雨上がり', 'ライティングアーティスト', '夕暮れの空と濡れた床。人と光が床に映り込む'],
  C4: ['C4 切り絵', '絵本作家', '紙を切って貼った絵本。服の柄で人を見分ける'],
  C5: ['C5 色は情報', 'ゲーム UX デザイナー', '白黒のまま、ピントの奥行きと床の物だけ色づく'],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
for (const [id, make] of Object.entries(STYLES)) {
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${filters(EXTRA_DEFS)}<g clip-path="url(#game)">${make('')}</g></svg>`;
  // HUD はクリップの外に描き直す（ゲーム画面だけクリップする）
  const full = body.replace('</g></svg>', '</g>' + make(NAMES[id][0]).split(`<rect y="${GZ}"`).slice(1).map((p) => `<rect y="${GZ}"` + p).join('') + '</svg>');
  writeFileSync(join(OUT, 'svg', `${id}.svg`), full);
  await page.setContent(`<body style="margin:0">${full}</body>`);
  await page.screenshot({ path: join(OUT, `${id}.png`) });
}
const cards = Object.keys(STYLES).map((id) => `<figure><img src="data:image/png;base64,${readFileSync(join(OUT, id + '.png')).toString('base64')}"><figcaption><b>${NAMES[id][0]}</b>（${NAMES[id][1]}）<br>${NAMES[id][2]}</figcaption></figure>`).join('');
const sp = await browser.newPage({ viewport: { width: 5 * 410 + 20, height: 960 }, deviceScaleFactor: 1 });
await sp.goto('about:blank');
await sp.setContent(`<body style="margin:0;padding:10px;display:flex;gap:20px;background:#f2f2f2;font-family:${FONT}">${cards}</body>
<style>figure{margin:0;width:390px}img{width:390px;height:844px;display:block;box-shadow:0 2px 8px #0003}figcaption{font-size:14px;line-height:1.5;margin-top:8px;color:#222}</style>`);
await sp.waitForTimeout(300);
await sp.screenshot({ path: join(OUT, 'sheet.png') });
await browser.close();
console.log('done', OUT);
