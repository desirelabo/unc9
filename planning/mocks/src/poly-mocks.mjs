// ローポリ（面分割の塗り）の検討モックを Canvas 2D で描き、PNG にする。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/src/poly-mocks.mjs
// 座標系：390×844 の論理 px を 2 倍（実画素 780×1688）で描く。通路は「横 a（-1 左壁〜+1 右壁）」「縦 v（-1 天井〜+1 床）」
// 「逆の奥行き w（1 が奥の突き当たり、5 が手前）」で表し、画面位置は P(a,v,w) = (195+45aw, 360+110vw)。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = '/home/user/unc9/planning/mocks/poly';

/** ブラウザ内で実行する描画本体。cfg は JSON で渡す。戻り値は PNG の data URL。 */
function browserMain(cfg) {
  const W = 390;
  const H = 844;
  const S = 2;
  const VX = 195;
  const VY = 360;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixC = (a, b, t) => [0, 1, 2].map((i) => lerp(a[i], b[i], t));
  const mulC = (a, f) => a.map((v) => clamp(v * f, 0, 255));
  const desat = (c, s) => {
    const g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return mixC([g, g, g], c, s);
  };
  const css = (c, a) =>
    a === undefined
      ? `rgb(${c.map((v) => Math.round(v)).join(',')})`
      : `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`;
  let seed = cfg.seed;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const jit = (amt) => 1 + (rnd() - 0.5) * 2 * amt;
  // 光の向き（画面の上・左上から当たる。y は下向きが正なので上は -y）
  const LT = (() => {
    const x = -0.45;
    const y = -0.89;
    const n = Math.hypot(x, y);
    return [x / n, y / n];
  })();
  const P = (a, v, w) => [VX + 45 * a * w, VY + 110 * v * w];
  const fogT = (w) => clamp((w - 1) / 4, 0, 1) * cfg.fogK;
  const pal = cfg.pal;

  const canvas = document.createElement('canvas');
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(S, 0, 0, S, 0, 0);

  function fillPoly(c, pts, color) {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  /** 面を 1 枚塗る。同じ色の細い線で継ぎ目の隙間を消す */
  function facet(c, pts, color) {
    fillPoly(c, pts, color);
    c.strokeStyle = color;
    c.lineWidth = 0.6;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    c.stroke();
  }

  /** 中心 cen から多角形の各辺へ三角形を並べる（面ごとに光の当たりで明るさを変える） */
  function fan(c, pts, cen, base, fogV, rim) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      let nx = b[1] - a[1];
      let ny = -(b[0] - a[0]);
      const mx = (a[0] + b[0]) / 2 - cen[0];
      const my = (a[1] + b[1]) / 2 - cen[1];
      if (nx * mx + ny * my < 0) {
        nx = -nx;
        ny = -ny;
      }
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const d = nx * LT[0] + ny * LT[1];
      const f = clamp(0.66 + 0.34 * d, 0.5, 1.12) * jit(0.035);
      const col = mixC(mulC(base, f), pal.fog, fogV);
      facet(c, [cen, a, b], css(col));
      if (rim && d > 0.45) {
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.strokeStyle = css(pal.rim, 0.6);
        c.lineWidth = rim;
        c.stroke();
      }
    }
  }

  function corridor(c) {
    c.fillStyle = css(pal.ceil);
    c.fillRect(0, 0, W, H);
    const ws = [];
    for (let w = 1; w < 5.0001; w += 0.25) ws.push(w);
    // 天井
    for (let i = 0; i < ws.length - 1; i++) {
      for (let j = 0; j < 4; j++) {
        const a0 = -1 + j * 0.5;
        const a1 = a0 + 0.5;
        const w0 = ws[i];
        const w1 = ws[i + 1];
        const base = mulC(pal.ceil, jit(0.03));
        facet(c, [P(a0, -1, w0), P(a1, -1, w0), P(a1, -1, w1), P(a0, -1, w1)], css(mixC(base, pal.fog, fogT((w0 + w1) / 2))));
      }
    }
    // 床（市松で 6% ほど明暗を変え、タイルの割り目を感じさせる）
    for (let i = 0; i < ws.length - 1; i++) {
      for (let j = 0; j < 4; j++) {
        const a0 = -1 + j * 0.5;
        const a1 = a0 + 0.5;
        const w0 = ws[i];
        const w1 = ws[i + 1];
        const chk = (i + j) % 2 ? 0.94 : 1;
        const base = mulC(pal.floor, chk * jit(0.02));
        facet(c, [P(a0, 1, w0), P(a1, 1, w0), P(a1, 1, w1), P(a0, 1, w1)], css(mixC(base, pal.fog, fogT((w0 + w1) / 2))));
      }
    }
    // 左右の壁（上から 4 帯。下の帯は幅木で暗くする）
    for (const side of [-1, 1]) {
      const sf = side < 0 ? 0.92 : 1.0;
      for (let i = 0; i < ws.length - 1; i++) {
        for (let j = 0; j < 4; j++) {
          const v0 = -1 + j * 0.5;
          const v1 = v0 + 0.5;
          const w0 = ws[i];
          const w1 = ws[i + 1];
          const band = v0 >= 0.5 ? 0.78 : v0 >= 0 ? 0.92 : 1.04;
          const base = mulC(pal.wall, sf * band * jit(0.03));
          facet(c, [P(side, v0, w0), P(side, v1, w0), P(side, v1, w1), P(side, v0, w1)], css(mixC(base, pal.fog, fogT((w0 + w1) / 2))));
        }
      }
    }
    // 床の照明の映り込み（天井照明の真下に薄く明るい楕円）
    for (const wc of cfg.lights) {
      const [x, y] = P(0, 1, wc + 0.25);
      c.save();
      c.globalAlpha = 0.18;
      c.fillStyle = css(pal.light);
      c.beginPath();
      c.ellipse(x, y, 30 * (wc + 0.25), 9 * (wc + 0.25), 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // 天井照明（細長い面）
    for (const wc of cfg.lights) {
      facet(c, [P(-0.3, -1, wc), P(0.3, -1, wc), P(0.3, -1, wc + 0.5), P(-0.3, -1, wc + 0.5)], css(pal.light));
    }
    // 突き当たりの壁
    facet(c, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], css(pal.far));
  }

  /** 人 1 人を、ぼかす前の絵として描く（胴は 9 角形、頭は 10 角形。面ごとに明暗） */
  function personLayer(p) {
    const off = document.createElement('canvas');
    off.width = W * S;
    off.height = H * S;
    const c = off.getContext('2d');
    c.setTransform(S, 0, 0, S, 0, 0);
    const T = (x, y) => [p.fx + x * p.h, p.fy + y * p.h];
    const F = p.fogT;
    const cl = desat(p.cloth, p.sat);
    const sk = desat(p.skin, p.sat);
    const hr = desat(p.hair, p.sat);
    // 足元の接地影（面で描く）
    const sh = [];
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2;
      sh.push(T(0.16 * Math.cos(t), 0.02 * Math.sin(t)));
    }
    fillPoly(c, sh, 'rgba(0,0,0,0.25)');
    // 胴（角丸の筒を 12 角形で近似。肩幅 0.24h）
    const body = [
      [-0.1, -0.855], [0.1, -0.855], [0.125, -0.8], [0.13, -0.55], [0.12, -0.3], [0.135, -0.05],
      [0.1, 0], [-0.1, 0], [-0.135, -0.05], [-0.12, -0.3], [-0.13, -0.55], [-0.125, -0.8],
    ].map(([x, y]) => T(x, y));
    fan(c, body, T(0, -0.45), cl, F, 1.1);
    // 頭（10 角形）と髪（上半分の弧）
    const headC = T(0, -0.925);
    const head = [];
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2;
      head.push([headC[0] + 0.075 * h(p) * Math.cos(t), headC[1] + 0.075 * h(p) * Math.sin(t)]);
    }
    fan(c, head, headC, sk, F, 0.9);
    const hairArc = [];
    for (let i = 0; i <= 6; i++) {
      const t = Math.PI * 0.92 + (i / 6) * Math.PI * 1.16;
      hairArc.push([headC[0] + 0.082 * h(p) * Math.cos(t), headC[1] + 0.082 * h(p) * Math.sin(t)]);
    }
    fan(c, hairArc, headC, hr, F, 0);
    return off;
  }
  const h = (p) => p.h;

  function drawPersonAt(p) {
    const off = personLayer(p);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = p.blur > 0 ? `blur(${(p.blur * S).toFixed(2)}px)` : 'none';
    ctx.drawImage(off, 0, 0);
    ctx.restore();
  }

  // 靴（上から見た形。足先が上、かかとが下。左右は鏡像だが光の向きは同じ）
  const SP = [[0, 0], [-12, 4], [-21, 20], [-23, 48], [-20, 86], [-17, 112], [-9, 128], [0, 131], [9, 128], [17, 112], [20, 86], [21, 48], [18, 20], [11, 4]];
  function shoe(c, tx, ty, mirror, o) {
    const mx = (x) => tx + (mirror ? -x : x);
    const my = (y) => ty + y;
    const cen = [mx(0), my(64)];
    if (o.ao) {
      c.save();
      c.globalAlpha = 0.28;
      c.fillStyle = '#000';
      c.beginPath();
      c.ellipse(mx(4), my(72), 26, 70, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    if (o.sole) fillPoly(c, SP.map(([x, y]) => [mx(x * 1.08), my(64 + (y - 64) * 1.02)]), css(pal.sole));
    const up = SP.map(([x, y]) => [mx(x * 0.92), my(64 + (y - 64) * 0.95)]);
    fan(c, up, cen, pal.shoe, 0, o.rim ? 1.2 : 0);
    c.strokeStyle = css(pal.lace);
    c.lineWidth = 1.2;
    c.beginPath();
    for (const y of [40, 52, 64]) {
      c.moveTo(mx(-6), my(y));
      c.lineTo(mx(6), my(y));
    }
    c.stroke();
  }

  if (cfg.kind === 'scene') {
    corridor(ctx);
    const people = cfg.persons
      .map((p) => {
        const w = p.w;
        return {
          fx: VX + 45 * p.a * w,
          fy: VY + 110 * w,
          h: 117 * w,
          cloth: p.cloth,
          skin: p.skin,
          hair: p.hair,
          sat: p.sat,
          fogT: fogT(w),
          // 焦点（cfg.focusZ m）からの距離で決まるぼけ。逆距離は w/8（奥行き 8m/w）
          blur: Math.min(12, cfg.strength * Math.abs(w / 8 - 1 / cfg.focusZ)),
          w,
        };
      })
      .sort((x, y) => x.w - y.w);
    for (const p of people) drawPersonAt(p);
    // 周辺の落ち（露出の設計）
    ctx.setTransform(S, 0, 0, S, 0, 0);
    const g = ctx.createRadialGradient(195, 430, 120, 195, 430, 520);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${cfg.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    shoe(ctx, 150, 700, false, cfg.shoeOpts);
    shoe(ctx, 240, 700, true, cfg.shoeOpts);
  } else {
    // 靴の 3 段階と、人のぼかし 0/3/6px の比較シート
    ctx.fillStyle = css(pal.floor);
    ctx.fillRect(0, 0, W, H);
    const rows = [
      ['V1 facets only', {}],
      ['V2 + sole band + rim', { sole: true, rim: true }],
      ['V3 + contact shadow', { sole: true, rim: true, ao: true }],
    ];
    rows.forEach(([label, o], i) => {
      const ty = 50 + i * 178;
      ctx.fillStyle = '#222';
      ctx.font = '13px sans-serif';
      ctx.fillText(label, 14, ty - 22);
      shoe(ctx, 90, ty, false, o);
      shoe(ctx, 230, ty, true, o);
    });
    ctx.fillStyle = '#222';
    ctx.font = '13px sans-serif';
    ctx.fillText('person blur 0 / 3 / 6 px', 14, 585);
    [0, 3, 6].forEach((b, i) => {
      const x = 80 + i * 115;
      drawPersonAt({ fx: x, fy: 800, h: 200, cloth: [120, 120, 120], skin: [178, 178, 178], hair: [60, 60, 60], sat: 0, fogT: 0, blur: b });
    });
  }
  return canvas.toDataURL('image/png');
}

const MONO_PERSONS = [
  { a: -0.1, w: 1.15, cloth: [130, 130, 130], skin: [178, 178, 178], hair: [60, 60, 60], sat: 0 },
  { a: -0.35, w: 1.3, cloth: [100, 100, 100], skin: [178, 178, 178], hair: [50, 50, 50], sat: 0 },
  { a: 0.55, w: 1.6, cloth: [150, 150, 150], skin: [178, 178, 178], hair: [70, 70, 70], sat: 0 },
  { a: 0.25, w: 2.0, cloth: [110, 110, 110], skin: [178, 178, 178], hair: [40, 40, 40], sat: 0 },
  { a: -0.55, w: 2.7, cloth: [90, 90, 90], skin: [178, 178, 178], hair: [60, 60, 60], sat: 0 },
];

const MONO = {
  kind: 'scene',
  seed: 11,
  fogK: 0.5,
  lights: [1.2, 2.4, 3.6, 4.8],
  strength: 40,
  focusZ: 4,
  vignette: 0.25,
  pal: {
    ceil: [200, 200, 200], wall: [176, 176, 176], floor: [222, 222, 222], light: [250, 250, 250],
    far: [150, 150, 150], fog: [214, 214, 214], shoe: [150, 150, 150], sole: [70, 70, 70],
    lace: [40, 40, 40], rim: [255, 255, 255],
  },
  persons: MONO_PERSONS,
  shoeOpts: { sole: true, rim: true, ao: true },
};

const COLOR = {
  ...MONO,
  fogK: 0.6,
  pal: {
    ceil: [150, 158, 168], wall: [128, 136, 146], floor: [200, 200, 194], light: [252, 242, 218],
    far: [112, 120, 130], fog: [168, 176, 186], shoe: [84, 86, 96], sole: [36, 38, 46],
    lace: [22, 22, 26], rim: [255, 226, 176],
  },
  persons: [
    { a: -0.1, w: 1.15, cloth: [120, 112, 140], skin: [214, 176, 150], hair: [50, 40, 38], sat: 0.22 },
    { a: -0.35, w: 1.3, cloth: [70, 92, 124], skin: [214, 176, 150], hair: [50, 40, 38], sat: 0.22 },
    { a: 0.55, w: 1.6, cloth: [96, 84, 72], skin: [214, 176, 150], hair: [50, 40, 38], sat: 0.22 },
    // ピントが合った人だけ彩度を上げる（焦点は w=2.0 の人）
    { a: 0.25, w: 2.0, cloth: [222, 104, 72], skin: [218, 178, 150], hair: [48, 40, 38], sat: 1 },
    { a: -0.55, w: 2.7, cloth: [88, 104, 112], skin: [214, 176, 150], hair: [50, 40, 38], sat: 0.22 },
  ],
};

const SHEET = { ...MONO, kind: 'sheet' };

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent('<html><body></body></html>');
  const jobs = [
    ['mock-A-mono-corridor.png', MONO],
    ['mock-B-color-corridor.png', COLOR],
    ['mock-C-shoes-people-sheet.png', SHEET],
  ];
  for (const [name, cfg] of jobs) {
    const url = await page.evaluate(`(${browserMain.toString()})(${JSON.stringify({ ...cfg, seed: cfg.seed ?? 3 })})`);
    writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.join(OUT, name));
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
