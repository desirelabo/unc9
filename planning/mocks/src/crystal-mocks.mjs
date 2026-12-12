// W1「ピント」：本物（宝石・チョコ・カレー・どんぐり）の「結晶化」案の見本（3 案）。検討用。ゲーム本体は触らない。
// 出力：planning/mocks/crystal/A-facet.png（2D 切子面）・B-3d-bake.png（three.js で焼いて 2D で置く）・C-rim-glint.png（輪郭と縁の光だけ）
// 各 PNG は上段が白黒（本番の方針）、下段が色（参考）。行は「本物」「擬態（ウンコ版）」、列は 4 種。
// 各セルは右から「遠（12px・ぼかし）」「中（24px）」「近（64px）」の 3 段の大きさ。
// 併せて、1 フレームぶんの描画コスト（生で描く・作り置きを drawImage）を計る（Chromium の Canvas 2D。実機の値ではない）。
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/crystal-mocks.mjs
// three.js は環境変数 CRYSTAL_THREE_ROOT（node_modules/three のあるフォルダ）から読む。既定は作業用の scratchpad（リポジトリには入れない）。
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'crystal');
mkdirSync(OUT, { recursive: true });
const THREE_ROOT = process.env.CRYSTAL_THREE_ROOT || '/tmp/claude-0/s/465150359984/scratchpad/crystal-3d/node_modules/three';

// ---------- 3D を焼く（ページ内で three.js を使い、8 枚を dataURL にする） ----------
const BAKE_HTML = `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/three.module.js","three/addons/":"/three-addons/"}}</script>
</head><body style="margin:0;background:#d6d6d6">
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const SIZE = 256;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#d6d6d6');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
cam.position.set(0, 4.2, 3.4); cam.lookAt(0, 0.35, 0);
const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-2, 4, 2); scene.add(key);
scene.add(new THREE.AmbientLight(0xffffff, 0.35));
const group = new THREE.Group(); scene.add(group);

// 形（床の物の輪郭を残す。宝石は多面体、チョコは角丸の直方体、カレーは低い多面体の塊、どんぐりは身と帽子）
function parts(kind) {
  if (kind === 'gem') {
    const g = new THREE.IcosahedronGeometry(0.75, 0); g.scale(1.3, 0.85, 1.0); g.rotateY(0.5);
    return [[g, [0, 0.55, 0]]];
  }
  if (kind === 'choco') {
    const g = new RoundedBoxGeometry(1.3, 0.5, 0.9, 2, 0.08);
    return [[g, [0, 0.25, 0]]];
  }
  if (kind === 'curry') {
    const g = new THREE.DodecahedronGeometry(0.7, 0); g.scale(1.35, 0.6, 1.0);
    return [[g, [0, 0.3, 0]]];
  }
  const body = new THREE.IcosahedronGeometry(0.55, 1); body.scale(0.9, 1.1, 0.9);
  const cap = new THREE.CylinderGeometry(0.6, 0.48, 0.28, 8);
  return [[body, [0, 0.55, 0]], [cap, [0, 1.05, 0]]];
}
// 材質（本物は透ける結晶。擬態は同じ形・似た明るさで、透けが弱く曇った艶）
function material(kind, fake) {
  const base = { flatShading: true };
  if (!fake) {
    const c = { gem: 0xd8f0ff, choco: 0x6a4030, curry: 0xf2a33a, acorn: 0xb07a3a }[kind];
    if (kind === 'gem')
      return new THREE.MeshPhysicalMaterial({ ...base, color: c, roughness: 0.02, transmission: 0.85, thickness: 0.8, ior: 2.0, dispersion: 4, attenuationColor: 0x9fd8ff, attenuationDistance: 0.5, clearcoat: 1, clearcoatRoughness: 0 });
    return new THREE.MeshPhysicalMaterial({ ...base, color: c, roughness: 0.12, transmission: 0.5, thickness: 0.6, ior: 1.6, clearcoat: 1, clearcoatRoughness: 0.05 });
  }
  const c = { gem: 0xcdbfa6, choco: 0x4f3a2c, curry: 0xa0702f, acorn: 0x8a6036 }[kind];
  return new THREE.MeshPhysicalMaterial({ ...base, color: c, roughness: 0.5, transmission: 0.2, thickness: 0.8, ior: 1.4, clearcoat: 0.2, clearcoatRoughness: 0.6 });
}
function bake(kind, fake) {
  while (group.children.length) group.remove(group.children[0]);
  for (const [geom, pos] of parts(kind)) {
    const m = new THREE.Mesh(geom, material(kind, fake));
    m.position.set(pos[0], pos[1], pos[2]);
    group.add(m);
  }
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL('image/png');
}
const out = {};
for (const kind of ['gem', 'choco', 'curry', 'acorn'])
  for (const fake of [false, true]) out[\`\${kind}:\${fake ? 'fake' : 'real'}\`] = bake(kind, fake);
window.__bakes = out;
window.__done = true;
</script></body></html>`;

function serveThree() {
  const server = createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/' || url === '/bake.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(BAKE_HTML);
      return;
    }
    let file = null;
    if (url.startsWith('/three/')) file = join(THREE_ROOT, 'build', url.slice(7));
    else if (url.startsWith('/three-addons/')) file = join(THREE_ROOT, 'examples', 'jsm', url.slice(14));
    if (!file || !existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const type = extname(file) === '.js' ? 'text/javascript' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---------- 2D の見本（ブラウザ内で描く。関数の中だけで完結させる） ----------
async function drawSheets(cfg) {
  const { approach, bakes, KINDS, ROWS, SIZES, FLOOR } = cfg;
  // 焼いた絵は、読み込み終わってから使う
  const imgCaches = new Map();
  await Promise.all(
    Object.entries(bakes).map(
      ([key, src]) =>
        new Promise((res) => {
          const im = new Image();
          im.onload = () => res();
          im.src = src;
          imgCaches.set(key, im);
        }),
    ),
  );
  const W = 760;
  const HEAD = 36;
  const BAND = 336;
  const FOOT = 40;
  const CELL_W = 160;
  const LEFT = 100;
  const lerp = (a, b, t) => a + (b - a) * t;
  // 色の表（kind ごとの明暗の範囲 lo〜hi（0〜1）と色相・彩度）。擬態は明暗の範囲を 25% 寄せる（遠くで同じに見えるように）
  const KIND = {
    gem: { h: 200, s: 0.5, lo: 0.35, hi: 0.98 },
    choco: { h: 24, s: 0.35, lo: 0.1, hi: 0.5 },
    curry: { h: 38, s: 0.6, lo: 0.3, hi: 0.85 },
    acorn: { h: 28, s: 0.4, lo: 0.2, hi: 0.7 },
  };
  const rangeOf = (kind, fake) => {
    const k = KIND[kind];
    if (!fake) return [k.lo, k.hi];
    const m = (k.lo + k.hi) / 2;
    return [lerp(k.lo, m, 0.25), lerp(k.hi, m, 0.25)];
  };
  const colorOf = (kind, fake, mono, t) => {
    const [lo, hi] = rangeOf(kind, fake);
    const v = lerp(lo, hi, t);
    const k = KIND[kind];
    const s = mono ? 0 : fake ? k.s * 0.5 : k.s;
    return `hsl(${k.h}, ${Math.round(s * 100)}%, ${Math.round(12 + 80 * v)}%)`;
  };
  // 外形（単位座標。x は -1〜1。y は床の見え方で後から 0.8 倍に潰す）
  const OUTLINE = {
    gem: [[0, -1], [0.72, -0.42], [0.72, 0.42], [0, 1], [-0.72, 0.42], [-0.72, -0.42]],
    choco: [[-0.8, -0.5], [-0.5, -0.72], [0.5, -0.72], [0.8, -0.5], [0.8, 0.5], [0.5, 0.72], [-0.5, 0.72], [-0.8, 0.5]],
    curry: Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2), Math.sin((i / 10) * Math.PI * 2) * 0.62]),
    acorn: Array.from({ length: 8 }, (_, i) => [0.62 * Math.cos((i / 8) * Math.PI * 2), 0.85 * Math.sin((i / 8) * Math.PI * 2) + 0.25]),
  };
  const INNER = { gem: 0.42, choco: 0.55, curry: 0.35, acorn: 0.4 };
  const TO_LIGHT = (() => {
    const v = [-0.55, -0.85];
    const n = Math.hypot(v[0], v[1]);
    return [v[0] / n, v[1] / n];
  })();

  // 白い 4 角の星（縁の光・きらめき）
  function star(ctx, x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    const s = r * 0.22;
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + s, y - s, x + r, y);
    ctx.quadraticCurveTo(x + s, y + s, x, y + r);
    ctx.quadraticCurveTo(x - s, y + s, x - r, y);
    ctx.quadraticCurveTo(x - s, y - s, x, y - r);
    ctx.fill();
    ctx.restore();
  }
  // 擬態の見分けの窓（近距離だけ）：湯気の波線 3 本とハエ
  function eyeWindow(ctx, fakeOn) {
    if (!fakeOn) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(40,40,40,0.85)';
    ctx.lineWidth = 0.07; // 絵の単位（近距離で約 2px）
    ctx.beginPath();
    for (const x of [-0.35, 0, 0.35]) {
      ctx.moveTo(x, -0.95);
      ctx.bezierCurveTo(x + 0.12, -1.2, x - 0.12, -1.35, x, -1.6);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,20,20,0.9)';
    ctx.beginPath();
    ctx.ellipse(0.62, -0.55, 0.08, 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // 欠け（本物の近距離）
  function chip(ctx) {
    ctx.save();
    ctx.fillStyle = FLOOR;
    ctx.beginPath();
    const p = OUTLINE.gem[1];
    ctx.moveTo(p[0] * 0.9, p[1] * 0.9 - 0.02);
    ctx.lineTo(p[0] * 1.05, p[1] * 1.05 + 0.05);
    ctx.lineTo(p[0] * 1.05 - 0.2, p[1] * 1.05 + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 1 つの見本を、size px の絵（スプライト）として作る。stage は 'near' 'mid' 'far'
  function sprite(kind, fake, size, mono) {
    const pad = Math.ceil(size * 0.4) + 4;
    const c = document.createElement('canvas');
    c.width = Math.ceil(size * 2 + pad * 2);
    c.height = Math.ceil(size * 2 + pad * 2);
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    const k = size / 2;
    ctx.scale(k, k * 0.8);
    return { c, ctx, k, mono };
  }

  // 方式 A：切子面（外形の各辺を中心から見た面にし、光の向きで明暗を 4 段にする）
  function drawFacet(ctx, kind, fake, stage, size, mono) {
    const P = OUTLINE[kind];
    const ins = INNER[kind];
    const lw = 2 / size; // 1px ぶん（絵の単位）
    const tables = P.map(([x, y]) => [x * ins, y * ins]);
    const Q = 4;
    const facet = (t) => Math.round(t * Q) / Q;
    if (stage === 'far') {
      // 遠景：外形を平均の明るさで塗るだけ
      ctx.beginPath();
      P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = colorOf(kind, fake, mono, 0.5);
      ctx.fill();
      return;
    }
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const ia = tables[i];
      const ib = tables[(i + 1) % P.length];
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const nl = Math.hypot(mx, my) || 1;
      const bright = 0.5 + 0.5 * ((mx / nl) * TO_LIGHT[0] + (my / nl) * TO_LIGHT[1]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(ib[0], ib[1]);
      ctx.lineTo(ia[0], ia[1]);
      ctx.closePath();
      ctx.fillStyle = colorOf(kind, fake, mono, facet(bright));
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
    }
    // 中央の面（テーブル）は明るく
    ctx.beginPath();
    tables.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = colorOf(kind, fake, mono, fake ? 0.6 : 0.95);
    ctx.fill();
    ctx.beginPath();
    P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = colorOf(kind, fake, mono, 0.05);
    ctx.lineWidth = lw;
    ctx.stroke();
    if (!fake) star(ctx, -0.32, -0.42, 0.26, 0.95);
    else {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(0.35, 0.4, 0.22, 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (stage === 'near') {
      if (fake) eyeWindow(ctx, true);
      else chip(ctx);
    }
  }

  // 方式 C：輪郭と縁の光だけ（面の分割なし。放射状の明暗・縁の線・白いハイライトの弧・星）
  function drawRim(ctx, kind, fake, stage, size, mono) {
    const P = OUTLINE[kind];
    const [lo, hi] = rangeOf(kind, fake);
    const grad = ctx.createRadialGradient(-0.3, -0.35, 0, -0.3, -0.35, 1.4);
    grad.addColorStop(0, colorOf(kind, fake, mono, 1));
    grad.addColorStop(1, colorOf(kind, fake, mono, 0));
    ctx.beginPath();
    P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    if (stage === 'far') return;
    ctx.strokeStyle = colorOf(kind, fake, mono, 0);
    ctx.lineWidth = 2.4 / size; // 1.2px ぶん
    ctx.stroke();
    // 縁の光（本物は左上、擬態は右下に寄せる）
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.14;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const nl = Math.hypot(mx, my) || 1;
      const d = (mx / nl) * TO_LIGHT[0] + (my / nl) * TO_LIGHT[1];
      if (!fake && d > 0.35) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      } else if (fake && d < -0.35) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      } else continue;
      ctx.beginPath();
      ctx.moveTo(a[0] * 0.97, a[1] * 0.97);
      ctx.lineTo(b[0] * 0.97, b[1] * 0.97);
      ctx.stroke();
    }
    if (!fake) star(ctx, -0.32, -0.42, 0.26, 0.95);
    if (stage === 'near' && fake) eyeWindow(ctx, true);
    if (stage === 'near' && !fake) chip(ctx);
  }

  // 方式 B：焼いた絵を置く（白黒は後段で grayscale）。擬態の窓は 2D で重ねる
  function drawBake(ctx, kind, fake, stage, size, mono, img) {
    const s = size * 1.6;
    ctx.save();
    ctx.translate(0, -size * 0.04);
    ctx.drawImage(img, -s / 2, -s / 2, s, s);
    ctx.restore();
    // 窓と欠けは絵の単位で描くので、同じ倍率を掛けてから描く
    if (stage === 'near') {
      ctx.save();
      ctx.scale(size / 2, (size / 2) * 0.8);
      if (fake) eyeWindow(ctx, true);
      else chip(ctx);
      ctx.restore();
    }
  }

  function paintOne(ctx, kind, fake, stage, size, mono, img) {
    ctx.save();
    if (approach === 'A') drawFacet(ctx, kind, fake, stage, size, mono);
    else if (approach === 'C') drawRim(ctx, kind, fake, stage, size, mono);
    else drawBake(ctx, kind, fake, stage, size, mono, img);
    ctx.restore();
  }

  // スプライトを作る（size・色の版ごとに作り、ぼかしは描くときに掛ける）
  function makeSprite(kind, fake, size, mono) {
    const { c, ctx, k, mono: m } = sprite(kind, fake, size, mono);
    const img = bakes[`${kind}:${fake ? 'fake' : 'real'}`] ? imgCache(kind, fake) : null;
    const stage = size >= 48 ? 'near' : size >= 16 ? 'mid' : 'far';
    ctx.save();
    if (approach === 'B') {
      // 白黒の版は grayscale を掛けたうえで焼いた絵を置く
      ctx.restore();
      const bc = document.createElement('canvas');
      bc.width = c.width;
      bc.height = c.height;
      const bctx = bc.getContext('2d');
      bctx.translate(c.width / 2, c.height / 2);
      if (mono) bctx.filter = 'grayscale(1)';
      drawBake(bctx, kind, fake, stage, size, m, img);
      return bc;
    }
    // A・C は、絵の座標（単位）で描く。ここでの scale は sprite() で入れたもの
    ctx.scale(1, 1);
    paintOne(ctx, kind, fake, stage, size, m, null);
    ctx.restore();
    return c;
  }
  function imgCache(kind, fake) {
    const key = `${kind}:${fake ? 'fake' : 'real'}`;
    if (!imgCaches.has(key)) {
      const im = new Image();
      im.src = bakes[key];
      imgCaches.set(key, im);
    }
    return imgCaches.get(key);
  }

  // ---- 描く（シート）----
  const H = HEAD + BAND * 2 + FOOT;
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const g = sheet.getContext('2d');
  g.fillStyle = FLOOR;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#111';
  g.font = '15px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  const TITLE = {
    A: 'A 切子面（2D で面を分けて明暗を塗る）',
    B: 'B three.js で焼いて 2D で置く（白黒は grayscale 後段）',
    C: 'C 輪郭と縁の光だけ（面の分割なし）',
  }[approach];
  g.fillText(TITLE, 12, 22);
  const bandsDef = [
    { mono: true, label: '上段：白黒（本番の方針）' },
    { mono: false, label: '下段：色（参考）' },
  ];
  const kindName = { gem: '宝石', choco: 'チョコ', curry: 'カレー', acorn: 'どんぐり' };
  const stageLabel = { 12: '遠 12px', 24: '中 24px', 64: '近 64px' };
  const cells = [];
  bandsDef.forEach((band, bi) => {
    const top = HEAD + bi * BAND;
    g.fillStyle = '#111';
    g.font = '13px IPAGothic, WenQuanYi Zen Hei, sans-serif';
    g.fillText(band.label, 12, top + 14);
    KINDS.forEach((kind, ci) => {
      g.fillStyle = '#111';
      g.textAlign = 'center';
      g.fillText(kindName[kind], LEFT + ci * CELL_W + CELL_W / 2, top + 14);
      g.textAlign = 'left';
    });
    ROWS.forEach((row, ri) => {
      const yc = top + 34 + ri * 150 + 66;
      g.fillStyle = '#111';
      g.font = '13px IPAGothic, WenQuanYi Zen Hei, sans-serif';
      g.fillText(row.label, 12, yc);
      KINDS.forEach((kind, ci) => {
        const xc = LEFT + ci * CELL_W;
        // 3 段の大きさ（近・中・遠）
        const spots = [
          { size: SIZES.near, x: xc + 42, blur: 0, label: '近 64px' },
          { size: SIZES.mid, x: xc + 104, blur: 1, label: '中 24px' },
          { size: SIZES.far, x: xc + 138, blur: 3, label: '遠 12px' },
        ];
        for (const sp of spots) {
          const spr = makeSprite(kind, row.fake, sp.size, band.mono);
          g.save();
          g.filter = sp.blur ? `blur(${sp.blur}px)` : 'none';
          g.drawImage(spr, sp.x - spr.width / 2, yc - spr.height / 2 + 4);
          g.restore();
          g.fillStyle = '#333';
          g.font = '11px IPAGothic, WenQuanYi Zen Hei, sans-serif';
          g.textAlign = 'center';
          g.fillText(sp.label, sp.x, yc + 62);
          g.textAlign = 'left';
        }
        cells.push([kind, row.fake]);
      });
    });
  });
  g.fillStyle = '#333';
  g.font = '12px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  g.fillText('行：上が本物、下が擬態（ウンコ版）。近距離の擬態は湯気の波線とハエが出る。本物は欠けと星。', 12, H - 14);
  return sheet.toDataURL('image/png');
}

// ---------- 描画コストの計測（1 回 3 秒以内・参考値） ----------
function benchCost() {
  const c = document.createElement('canvas');
  c.width = 390 * 2;
  c.height = 844 * 2;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  // 方式 A の面を生で描く相当（面 8 枚＋テーブル＋星）を 20 個／フレーム
  const P = [[0, -1], [0.72, -0.42], [0.72, 0.42], [0, 1], [-0.72, 0.42], [-0.72, -0.42]];
  const T = (x, y) => [x * 0.42, y * 0.42];
  function live(x0, y0, s) {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.scale(s, s * 0.8);
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const ia = T(a[0], a[1]);
      const ib = T(b[0], b[1]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(ib[0], ib[1]);
      ctx.lineTo(ia[0], ia[1]);
      ctx.closePath();
      ctx.fillStyle = `hsl(200, 50%, ${40 + i * 6}%)`;
      ctx.fill();
    }
    ctx.restore();
  }
  // 作り置き（同じ見本を 1 枚のキャンバスにしておき、drawImage する）
  const spr = document.createElement('canvas');
  spr.width = 80;
  spr.height = 80;
  const sctx = spr.getContext('2d');
  sctx.translate(40, 40);
  sctx.scale(32, 25.6);
  for (let i = 0; i < P.length; i++) {
    const a = P[i];
    const b = P[(i + 1) % P.length];
    sctx.beginPath();
    sctx.moveTo(a[0], a[1]);
    sctx.lineTo(b[0], b[1]);
    sctx.lineTo(T(b[0], b[1])[0], T(b[0], b[1])[1]);
    sctx.lineTo(T(a[0], a[1])[0], T(a[0], a[1])[1]);
    sctx.closePath();
    sctx.fillStyle = `hsl(200, 50%, ${40 + i * 6}%)`;
    sctx.fill();
  }
  const FRAMES = 200;
  const N = 20;
  ctx.clearRect(0, 0, 390, 844);
  let t0 = performance.now();
  for (let f = 0; f < FRAMES; f++) {
    ctx.clearRect(0, 0, 390, 844);
    for (let i = 0; i < N; i++) live(20 + (i % 5) * 70, 120 + Math.floor(i / 5) * 120, 1.2);
  }
  const liveMs = (performance.now() - t0) / FRAMES;
  t0 = performance.now();
  for (let f = 0; f < FRAMES; f++) {
    ctx.clearRect(0, 0, 390, 844);
    for (let i = 0; i < N; i++) ctx.drawImage(spr, 20 + (i % 5) * 70 - 40, 120 + Math.floor(i / 5) * 120 - 40, 80, 80);
  }
  const cachedMs = (performance.now() - t0) / FRAMES;
  return { liveMs, cachedMs, N, FRAMES };
}

// ---------- 実行 ----------
const server = await serveThree();
const port = server.address().port;
const browser = await chromium.launch();
try {
  const bakePage = await browser.newPage({ viewport: { width: 300, height: 300 } });
  await bakePage.goto(`http://127.0.0.1:${port}/bake.html`);
  await bakePage.waitForFunction(() => window.__done === true, null, { timeout: 60000 });
  const bakes = await bakePage.evaluate(() => window.__bakes);
  await bakePage.close();

  const cfg = {
    KINDS: ['gem', 'choco', 'curry', 'acorn'],
    ROWS: [
      { label: '本物', fake: false },
      { label: '擬態', fake: true },
    ],
    SIZES: { near: 64, mid: 24, far: 12 },
    FLOOR: '#d6d6d6',
    bakes,
  };
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 760, height: 740 } });
  const results = { A: null, B: null, C: null };
  for (const approach of ['A', 'B', 'C']) {
    const url = await page.evaluate(
      ({ approach, cfg, drawSource }) => {
        const drawSheets = new Function('return ' + drawSource)();
        return drawSheets({ ...cfg, approach });
      },
      { approach, cfg, drawSource: drawSheets.toString() },
    );
    const name = { A: 'A-facet.png', B: 'B-3d-bake.png', C: 'C-rim-glint.png' }[approach];
    writeFileSync(join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    results[approach] = join(OUT, name);
  }
  const bench = await page.evaluate(benchCost);
  console.log(JSON.stringify({ results, bench }, null, 2));
} finally {
  await browser.close();
  server.close();
}
