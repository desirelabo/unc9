// W1「ピント」A2：結晶の見本の版 2（内側の光・回転のきらめき・縁の光と床の映り込み）。検討用。ゲーム本体は触らない。
// 出力：planning/mocks/crystal/A2-inner-light.png（前回 A と A2 の静止の比較。上段が白黒、下段が色（参考））
//       planning/mocks/crystal/A2-spin-strip.png（回転 8 コマ×本物 4 種、近 64px。白黒と色）
// 回転は、面の向きを角度 θ で回した簡略の 3D 形（推測の近似。three.js は使わない）。
// 併せて、遠 12px の本物と擬態の平均明るさの差と、作り置きの枚数・メモリの見積もり（DPR 1・2）を出す。
// 使い方: node planning/mocks/src/crystal-mocks-a2.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'crystal');
mkdirSync(OUT, { recursive: true });

// ---------- ページ内で動く描画（この関数だけを page.evaluate に送る） ----------
function drawAll(cfg) {
  const { KINDS, KINDNAME, FLOOR, FRAMES } = cfg;
  const TAU = Math.PI * 2;
  const F13 = '13px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  const F11 = '11px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  const F15 = '15px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  const F12 = '12px IPAGothic, WenQuanYi Zen Hei, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const V = norm([0, -0.3, 1]); // 見る向き（少し上から）
  const L = norm([-0.77, -0.48, 0.48]); // 光の向き（左上・手前）
  const TILT = 0.22; // 手前ほど画面で下に寄せる
  // 色の表（前回 A と同じ。擬態は明暗の範囲を 25% 寄せる）
  const KIND = {
    gem: { h: 200, s: 0.5, lo: 0.35, hi: 0.98 },
    choco: { h: 24, s: 0.35, lo: 0.1, hi: 0.5 },
    curry: { h: 38, s: 0.6, lo: 0.3, hi: 0.85 },
    acorn: { h: 28, s: 0.4, lo: 0.2, hi: 0.7 },
  };
  // 形（簡略）：rings は [y, 半径] の列。N は面の数、off は向きのずれ
  const SOLID = {
    gem: { N: 6, off: 0, rings: [[-1, 0], [0, 0.72], [1, 0]] },
    choco: { N: 4, off: Math.PI / 4, rings: [[-0.5, 0.8], [0.5, 0.8]] },
    curry: { N: 10, off: 0, rings: [[-0.38, 0.4], [0, 0.92], [0.38, 0.4]] },
    acorn: { N: 8, off: 0, rings: [[-0.7, 0.3], [-0.1, 0.62], [0.5, 0.55], [0.95, 0.2]] },
  };
  // 前回 A の外形（2D）と内側の寸法（前回の見本のまま）
  const OUTLINE = {
    gem: [[0, -1], [0.72, -0.42], [0.72, 0.42], [0, 1], [-0.72, 0.42], [-0.72, -0.42]],
    choco: [[-0.8, -0.5], [-0.5, -0.72], [0.5, -0.72], [0.8, -0.5], [0.8, 0.5], [0.5, 0.72], [-0.5, 0.72], [-0.8, 0.5]],
    curry: Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU), Math.sin((i / 10) * TAU) * 0.62]),
    acorn: Array.from({ length: 8 }, (_, i) => [0.62 * Math.cos((i / 8) * TAU), 0.85 * Math.sin((i / 8) * TAU) + 0.25]),
  };
  const INNER_A = { gem: 0.42, choco: 0.55, curry: 0.35, acorn: 0.4 };
  const TO_LIGHT_A = (() => {
    const n = Math.hypot(-0.55, -0.85);
    return [-0.55 / n, -0.85 / n];
  })();

  function rangeOf(kind, fake) {
    const k = KIND[kind];
    if (!fake) return [k.lo, k.hi];
    const m = (k.lo + k.hi) / 2;
    return [lerp(k.lo, m, 0.25), lerp(k.hi, m, 0.25)];
  }
  function colorOf(kind, fake, mono, v) {
    const [lo, hi] = rangeOf(kind, fake);
    const x = lerp(lo, hi, v);
    const k = KIND[kind];
    const s = mono ? 0 : fake ? k.s * 0.5 : k.s;
    return `hsl(${k.h}, ${Math.round(s * 100)}%, ${Math.round(12 + 80 * x)}%)`;
  }
  function polyPath(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }
  function proj(p) {
    return [p[0], p[1] + TILT * p[2]];
  }
  // 凸包（輪郭）
  function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [];
    const up = [];
    for (const q of p) {
      while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
      lo.push(q);
    }
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
      up.push(q);
    }
    up.pop();
    lo.pop();
    return lo.concat(up);
  }
  // 角度 θ で回した形：面（3D の点と法線）、奥の面、輪郭
  function build(kind, theta) {
    const S = SOLID[kind];
    const P = (i, j) => {
      const [y, r] = S.rings[i];
      const a = S.off + (TAU * j) / S.N + theta;
      return [r * Math.sin(a), y, r * Math.cos(a)];
    };
    const faces = [];
    for (let i = 0; i < S.rings.length - 1; i++) {
      for (let j = 0; j < S.N; j++) {
        const j2 = (j + 1) % S.N;
        const [y0, r0] = S.rings[i];
        const [y1, r1] = S.rings[i + 1];
        const am = S.off + (TAU * (j + 0.5)) / S.N + theta;
        const d = [Math.sin(am), 0, Math.cos(am)];
        const u = [Math.cos(am), 0, -Math.sin(am)];
        const T = [(r1 - r0) * d[0], y1 - y0, (r1 - r0) * d[2]];
        let n = norm(cross(u, T));
        if (dot(n, d) < 0) n = [-n[0], -n[1], -n[2]];
        faces.push({ pts: [P(i, j), P(i, j2), P(i + 1, j2), P(i + 1, j)], n, side: true });
      }
    }
    const ringPts = (i) => Array.from({ length: S.N }, (_, j) => P(i, j));
    const last = S.rings.length - 1;
    if (S.rings[0][1] > 0) faces.push({ pts: ringPts(0), n: [0, -1, 0], side: false });
    if (S.rings[last][1] > 0) faces.push({ pts: ringPts(last), n: [0, 1, 0], side: false });
    let mi = 0;
    S.rings.forEach((rg, i) => {
      if (rg[1] > S.rings[mi][1]) mi = i;
    });
    const innerPts = Array.from({ length: S.N }, (_, j) => {
      const a = S.off + (TAU * (j + 0.5)) / S.N + theta;
      const r = S.rings[mi][1] * 0.45;
      return proj([r * Math.sin(a), S.rings[mi][0], r * Math.cos(a)]);
    });
    const sil = [];
    for (let i = 0; i < S.rings.length; i++) for (let j = 0; j < S.N; j++) sil.push(proj(P(i, j)));
    return { faces, innerPts, sil: hull(sil) };
  }

  // ---- 前回 A（切子面）の部品（前回の見本と同じ作り） ----
  function starAt(ctx, x, y, r, alpha) {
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
  function eyeWindowA(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(40,40,40,0.85)';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    for (const x of [-0.35, 0, 0.35]) {
      ctx.moveTo(x, -0.95);
      ctx.bezierCurveTo(x + 0.12, -1.2, x - 0.12, -1.35, x, -1.6);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,20,20,0.9)';
    ctx.beginPath();
    ctx.ellipse(0.62, -0.55, 0.08, 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function chipA(ctx, kind) {
    ctx.save();
    ctx.fillStyle = FLOOR;
    const p = OUTLINE.gem[1];
    ctx.beginPath();
    ctx.moveTo(p[0] * 0.9, p[1] * 0.9 - 0.02);
    ctx.lineTo(p[0] * 1.05, p[1] * 1.05 + 0.05);
    ctx.lineTo(p[0] * 1.05 - 0.2, p[1] * 1.05 + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function drawFacetA(ctx, kind, fake, stage, size, mono) {
    const P = OUTLINE[kind];
    const ins = INNER_A[kind];
    const lw = 2 / size;
    const tables = P.map(([x, y]) => [x * ins, y * ins]);
    const Q = 4;
    const facet = (t) => Math.round(t * Q) / Q;
    if (stage === 'far') {
      polyPath(ctx, P);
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
      const bright = 0.5 + 0.5 * ((mx / nl) * TO_LIGHT_A[0] + (my / nl) * TO_LIGHT_A[1]);
      polyPath(ctx, [a, b, ib, ia]);
      ctx.fillStyle = colorOf(kind, fake, mono, facet(bright));
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
    }
    polyPath(ctx, tables);
    ctx.fillStyle = colorOf(kind, fake, mono, fake ? 0.6 : 0.95);
    ctx.fill();
    polyPath(ctx, P);
    ctx.strokeStyle = colorOf(kind, fake, mono, 0.05);
    ctx.lineWidth = lw;
    ctx.stroke();
    if (!fake) starAt(ctx, -0.32, -0.42, 0.26, 0.95);
    else {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(0.35, 0.4, 0.22, 0.12, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (stage === 'near') {
      if (fake) eyeWindowA(ctx);
      else chipA(ctx, kind);
    }
  }

  // ---- A2：内側の光・回転のきらめき・縁の光と床の映り込み ----
  // 遠（far）も中（mid）と同じ細部を描く（12px に縮めたときの平均明るさを測るため）。近（near）だけ窓（擬態）か欠け（本物）
  function paintA2(ctx, kind, fake, stage, mono, theta, k) {
    const B = build(kind, theta);
    const vis = B.faces.filter((f) => dot(f.n, V) > 0);
    const lw = 1.2 / k;
    // 床への映り込み（床に淡い光のにじみ）
    const gl = ctx.createRadialGradient(0, 1.1, 0, 0, 1.1, 1.0);
    gl.addColorStop(0, 'rgba(255,255,255,0.5)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.ellipse(0, 1.1, 1.0, 0.2, 0, 0, TAU);
    ctx.fill();
    // 面（光の向きで 4 段）。同時に、光に一番向いた面を覚える（きらめき）
    let best = null;
    let bestD = -2;
    let bestC = null;
    for (const f of vis) {
      const d = dot(f.n, L);
      const pp = f.pts.map(proj);
      if (d > bestD) {
        bestD = d;
        best = f;
        bestC = [pp.reduce((s, p) => s + p[0], 0) / pp.length, pp.reduce((s, p) => s + p[1], 0) / pp.length];
      }
      const v = Math.round(clamp((d + 1) / 2, 0, 1) * 4) / 4;
      polyPath(ctx, pp);
      ctx.fillStyle = colorOf(kind, fake, mono, v);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
    }
    // きらめき：光に向いた一面だけ白く光る（向きが合った間だけ。0〜1 で強さ）
    const glint = best && bestD > 0.55 ? clamp((bestD - 0.55) / 0.3, 0, 1) : 0;
    if (glint > 0) {
      polyPath(ctx, best.pts.map(proj));
      ctx.fillStyle = `rgba(255,255,255,${glint})`;
      ctx.fill();
    }
    // 内側の光（輪郭の内側だけ）
    ctx.save();
    polyPath(ctx, B.sil);
    ctx.clip();
    // 屈折で中心に集まる光
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.8);
    core.addColorStop(0, 'rgba(255,255,255,0.5)');
    core.addColorStop(0.35, 'rgba(255,255,255,0.2)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.fillRect(-1.5, -1.5, 3, 3);
    // 光の筋（光に当たる面から中心へ）
    ctx.lineCap = 'round';
    for (const f of vis) {
      const d = dot(f.n, L);
      if (d < 0.2) continue;
      const pp = f.pts.map(proj);
      const cx = pp.reduce((s, p) => s + p[0], 0) / pp.length;
      const cy = pp.reduce((s, p) => s + p[1], 0) / pp.length;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx * 0.15, cy * 0.15);
      ctx.strokeStyle = `rgba(255,255,255,${0.25 * clamp(d, 0, 1)})`;
      ctx.lineWidth = 2.2 / k;
      ctx.stroke();
    }
    // 奥の面（内部に薄く透けて見える面）
    polyPath(ctx, B.innerPts);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = lw;
    ctx.stroke();
    // 面の境に沿う明るい線（光が当たる辺）
    for (const f of vis) {
      if (!f.side) continue;
      const d = dot(f.n, L);
      if (d <= 0.3) continue;
      const a = proj(f.pts[0]);
      const b = proj(f.pts[1]);
      const c = proj(f.pts[3]);
      ctx.strokeStyle = `rgba(255,255,255,${clamp(0.4 + 0.5 * d, 0, 1)})`;
      ctx.lineWidth = 1.6 / k;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.stroke();
    }
    ctx.restore();
    // 縁の光（輪郭のうち、光の向きに出ている部分は強く、ほかは淡く）
    const H = B.sil;
    for (let i = 0; i < H.length; i++) {
      const a = H[i];
      const b = H[(i + 1) % H.length];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const c = (m[0] * L[0] + m[1] * L[1]) / (Math.hypot(m[0], m[1]) || 1);
      const lit = c > 0.2;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = lit ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = (lit ? 2 : 1) / k;
      ctx.stroke();
    }
    // 近距離だけの見分け（本物は欠け、擬態は曇り・湯気・ハエ）
    if (stage === 'near') {
      if (!fake) {
        let p = H[0];
        for (const q of H) if (q[0] + q[1] < p[0] + p[1]) p = q;
        ctx.fillStyle = FLOOR;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(p[0] + 0.22, p[1]);
        ctx.lineTo(p[0], p[1] + 0.22);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.save();
        polyPath(ctx, H);
        ctx.clip();
        ctx.fillStyle = 'rgba(110,110,110,0.28)';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(40,40,40,0.85)';
        ctx.lineWidth = 0.07;
        ctx.beginPath();
        for (const x of [-0.35, 0, 0.35]) {
          ctx.moveTo(x, -1.0);
          ctx.bezierCurveTo(x + 0.12, -1.25, x - 0.12, -1.4, x, -1.7);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(20,20,20,0.9)';
        ctx.beginPath();
        ctx.ellipse(0.62, -0.45, 0.08, 0.06, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    // きらめきの星（光に向いた面の真ん中）
    if (glint > 0.5 && bestC) starAt(ctx, bestC[0], bestC[1], 0.28, glint);
  }

  // 1 つの見本を作る。approach は 'A'（前回）か 'A2'。size は px（表示と同じ単位）。dpr は画素の倍率
  function makeSprite(approach, kind, fake, size, mono, theta, dpr) {
    const w = 2 * Math.ceil(size * 0.95 * dpr);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = w;
    const ctx = c.getContext('2d');
    ctx.translate(w / 2, w / 2);
    const k = (size / 2) * dpr;
    const stage = size >= 48 ? 'near' : size >= 16 ? 'mid' : 'far';
    if (approach === 'A') {
      ctx.scale(k, k * 0.8);
      drawFacetA(ctx, kind, fake, stage, size * dpr, mono);
    } else {
      ctx.scale(k, k);
      paintA2(ctx, kind, fake, stage, mono, theta, k);
    }
    return c;
  }

  // 遠 12px（床を含む 12×12 の平均明るさ、白黒。0〜255）
  function meanLum(approach, kind, fake) {
    const W = 12;
    const spr = makeSprite(approach, kind, fake, 12, true, 0, 1);
    const ox = (W - spr.width) / 2;
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = W;
    const bx = bg.getContext('2d');
    bx.fillStyle = FLOOR;
    bx.fillRect(0, 0, W, W);
    bx.drawImage(spr, ox, ox);
    const px = bx.getImageData(0, 0, W, W).data;
    let s = 0;
    for (let i = 0; i < W * W; i++) s += 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    return s / (W * W);
  }

  // 作り置きの枚数とメモリ（種類×本物/擬態×コマ×大きさ。ぼけは大きさごとに 1 種）
  function memBench(dpr) {
    const t0 = performance.now();
    let bytes = 0;
    let n = 0;
    for (const kind of KINDS)
      for (const fake of [false, true])
        for (let f = 0; f < FRAMES; f++)
          for (const size of [64, 24, 12]) {
            const c = makeSprite('A2', kind, fake, size, true, (f * TAU) / FRAMES, dpr);
            bytes += c.width * c.height * 4;
            n++;
          }
    return { dpr, count: n, MB: Math.round((bytes / 1048576) * 10) / 10, buildMs: Math.round(performance.now() - t0) };
  }

  // 1 フレームの描画（作り置きを 20 個 drawImage）の参考値
  function drawBench() {
    const spr = [];
    for (const kind of KINDS) spr.push(makeSprite('A2', kind, false, 24, true, 0, 2));
    const c = document.createElement('canvas');
    c.width = 390 * 2;
    c.height = 844 * 2;
    const ctx = c.getContext('2d');
    ctx.scale(2, 2);
    const N = 20;
    const RUNS = 200;
    const t0 = performance.now();
    for (let r = 0; r < RUNS; r++) {
      ctx.clearRect(0, 0, 390, 844);
      for (let i = 0; i < N; i++) {
        const s = spr[i % 4];
        ctx.drawImage(s, 20 + (i % 5) * 70 - s.width / 4, 120 + Math.floor(i / 5) * 120 - s.height / 4, s.width / 2, s.height / 2);
      }
    }
    return { N, RUNS, msPerFrame: Math.round(((performance.now() - t0) / RUNS) * 1000) / 1000 };
  }

  // ---- シート：前回 A と A2 の比較（静止） ----
  function compareSheet() {
    const W = 760;
    const HEAD = 40;
    const SEC = 26;
    const BAND = 300;
    const FOOT = 170;
    const CELL_W = 160;
    const LEFT = 100;
    const H = HEAD + 2 * (SEC + 2 * BAND) + FOOT;
    const sheet = document.createElement('canvas');
    sheet.width = W;
    sheet.height = H;
    const g = sheet.getContext('2d');
    g.fillStyle = FLOOR;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#111';
    g.font = F15;
    g.fillText('A（前回）と A2（内側の光・回転・縁の光と床の映り込み）の比較（静止）', 12, 24);
    const bands = [
      { mono: true, label: '上段：白黒（本番の方針）' },
      { mono: false, label: '下段：色（参考）' },
    ];
    const approaches = [
      { id: 'A', title: 'A（前回）切子面' },
      { id: 'A2', title: 'A2（今回）内側の光・縁の光・床の映り込み' },
    ];
    const stageLabel = ['近 64px', '中 24px', '遠 12px'];
    let y = HEAD;
    for (const ap of approaches) {
      g.fillStyle = '#111';
      g.font = F13;
      g.fillText(ap.title, 12, y + 16);
      y += SEC;
      for (const band of bands) {
        const top = y;
        g.fillStyle = '#111';
        g.font = F13;
        g.fillText(band.label, 12, top + 14);
        KINDS.forEach((kind, ci) => {
          g.textAlign = 'center';
          g.fillText(KINDNAME[kind], LEFT + ci * CELL_W + CELL_W / 2, top + 14);
          g.textAlign = 'left';
        });
        ['本物', '擬態'].forEach((rowLabel, ri) => {
          const fake = ri === 1;
          const yc = top + 34 + ri * 130 + 60;
          g.fillStyle = '#111';
          g.font = F13;
          g.fillText(rowLabel, 12, yc);
          KINDS.forEach((kind, ci) => {
            const xc = LEFT + ci * CELL_W;
            const spots = [
              { size: 64, x: xc + 42, blur: 0 },
              { size: 24, x: xc + 104, blur: 1 },
              { size: 12, x: xc + 138, blur: 3 },
            ];
            spots.forEach((sp, si) => {
              const spr = makeSprite(ap.id, kind, fake, sp.size, band.mono, 0, 1);
              g.save();
              g.filter = sp.blur ? `blur(${sp.blur}px)` : 'none';
              g.drawImage(spr, sp.x - spr.width / 2, yc - spr.height / 2 + 4);
              g.restore();
              g.fillStyle = '#333';
              g.font = F11;
              g.textAlign = 'center';
              g.fillText(stageLabel[si], sp.x, yc + 62);
              g.textAlign = 'left';
            });
          });
        });
        y += BAND;
      }
    }
    // 数値（遠 12px の本物と擬態の平均明るさの差）
    const rows = [];
    for (const ap of ['A', 'A2']) {
      const d = KINDS.map((kind) => {
        const r = meanLum(ap, kind, false);
        const f = meanLum(ap, kind, true);
        return { kind, real: r, fake: f, diff: r - f };
      });
      rows.push({ approach: ap, d, avgDiff: d.reduce((s, x) => s + x.diff, 0) / d.length });
    }
    g.fillStyle = '#111';
    g.font = F13;
    g.fillText('遠 12px の平均明るさ（白黒・床を含む 12×12・0〜255）。差 = 本物 − 擬態', 12, y + 22);
    let ty = y + 44;
    for (const r of rows) {
      g.font = F12;
      const txt = r.d.map((x) => `${KINDNAME[x.kind]} ${x.diff >= 0 ? '+' : ''}${x.diff.toFixed(1)}`).join('  ');
      g.fillText(`${r.approach}：${txt}  ／ 平均 ${r.avgDiff >= 0 ? '+' : ''}${r.avgDiff.toFixed(1)}`, 12, ty);
      ty += 20;
    }
    g.fillStyle = '#333';
    g.font = F12;
    g.fillText('行：上が本物、下が擬態（ウンコ版）。近距離の擬態は曇り・湯気の波線・ハエが出る。本物は欠け。', 12, ty + 14);
    g.fillText('遠 12px の数値は、表示の「ぼけ」を掛ける前の値（床の映り込みを含む）。', 12, ty + 34);
    return { url: sheet.toDataURL('image/png'), rows };
  }

  // ---- シート：回転 8 コマ×本物 4 種（近 64px） ----
  function stripSheet() {
    const W = 840;
    const HEAD = 44;
    const BAND_H = 30 + 4 * 96;
    const LEFT = 110;
    const CELL = 88;
    const H = HEAD + 2 * BAND_H + 40;
    const sheet = document.createElement('canvas');
    sheet.width = W;
    sheet.height = H;
    const g = sheet.getContext('2d');
    g.fillStyle = FLOOR;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#111';
    g.font = F15;
    g.fillText('A2 回転のきらめき（1 周 8 コマ、45° ずつ。近 64px。本物 4 種）', 12, 26);
    const bands = [
      { mono: true, label: '白黒' },
      { mono: false, label: '色（参考）' },
    ];
    let top = HEAD;
    for (const band of bands) {
      g.fillStyle = '#111';
      g.font = F13;
      g.fillText(band.label, 12, top + 14);
      for (let f = 0; f < FRAMES; f++) {
        g.textAlign = 'center';
        g.font = F11;
        g.fillStyle = '#333';
        g.fillText(`${Math.round((f * 360) / FRAMES)}°`, LEFT + f * CELL + CELL / 2, top + 14);
        g.textAlign = 'left';
      }
      KINDS.forEach((kind, ri) => {
        const yc = top + 30 + ri * 96 + 48;
        g.fillStyle = '#111';
        g.font = F13;
        g.fillText(KINDNAME[kind], 12, yc + 4);
        for (let f = 0; f < FRAMES; f++) {
          const spr = makeSprite('A2', kind, false, 64, band.mono, (f * TAU) / FRAMES, 1);
          const cx = LEFT + f * CELL + CELL / 2;
          g.drawImage(spr, cx - spr.width / 2, yc - spr.height / 2 + 4);
        }
      });
      top += BAND_H;
    }
    g.fillStyle = '#333';
    g.font = F12;
    g.fillText('1 周 4〜6 秒なら、1 コマは約 0.5〜0.75 秒。きらめきは、光に向いた一面だけが白くなる（推測の近似）。', 12, H - 14);
    return sheet.toDataURL('image/png');
  }

  // 回転の 8 コマで、きらめきの出るコマを数える（確認用）
  function glintFrames() {
    const out = {};
    for (const kind of KINDS) {
      out[kind] = [];
      for (let f = 0; f < FRAMES; f++) {
        const B = build(kind, (f * TAU) / FRAMES);
        let bestD = -2;
        for (const fc of B.faces) if (dot(fc.n, V) > 0) bestD = Math.max(bestD, dot(fc.n, L));
        out[kind].push(bestD > 0.55 ? 1 : 0);
      }
    }
    return out;
  }

  const cmp = compareSheet();
  const strip = stripSheet();
  return {
    compare: cmp.url,
    strip,
    metrics: cmp.rows,
    glintFrames: glintFrames(),
    mem: [memBench(1), memBench(2)],
    draw: drawBench(),
  };
}

// ---------- 実行 ----------
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 860, height: 960 } });
  const res = await page.evaluate(drawAll, {
    KINDS: ['gem', 'choco', 'curry', 'acorn'],
    KINDNAME: { gem: '宝石', choco: 'チョコ', curry: 'カレー', acorn: 'どんぐり' },
    FLOOR: '#d6d6d6',
    FRAMES: 8,
  });
  const compareFile = join(OUT, 'A2-inner-light.png');
  const stripFile = join(OUT, 'A2-spin-strip.png');
  writeFileSync(compareFile, Buffer.from(res.compare.split(',')[1], 'base64'));
  writeFileSync(stripFile, Buffer.from(res.strip.split(',')[1], 'base64'));
  console.log(JSON.stringify({ compareFile, stripFile, metrics: res.metrics, glintFrames: res.glintFrames, mem: res.mem, draw: res.draw }, null, 2));
} finally {
  await browser.close();
}
