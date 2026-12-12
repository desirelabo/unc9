// 素数の「ノイズ」案（壁紙・床）を、今のゲーム画面（base-game.png：#frame を 2 倍で撮ったもの）の上に描き、
// 案ごとの PNG と数値（metrics.json）を出す。ゲームのコードは読むだけで変えない。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/prime-noise/noise-mocks.mjs
// 幾何：消失点 (390, 376) px（2 倍画像）、焦点 F=520 px、目の高さ 1.6m、壁は左右 ±1.7m、壁の高さ 1.96m（画像から合わせた近似）。
// 人の群れ・説明カードの位置は手で除外（簡易）。暗い物（擬態物など）は模様を載せない。
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const require = createRequire('/home/user/unc9/planning/proto/w1/package.json');
const { chromium } = require('playwright');
const DIR = '/home/user/unc9/planning/mocks/prime-noise';
const BASE = `${DIR}/base-game.png`;

/** ブラウザ内の計算。kind: 'A'|'B'|'C'|'D'、A: 振れ幅（階調 0〜255）、wantPng: 画像を返すか */
function browserMain({ dataUrl, kinds, amps, label }) {
  const F = 520, VX = 390, VY = 376, EYE = 1.6, HALF = 1.7, XMIN = -1.04, HT = 1.96, GAME_H = 1266;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sieve = (n) => { const p = new Uint8Array(n + 1).fill(1); p[0] = p[1] = 0; for (let i = 2; i * i <= n; i++) if (p[i]) for (let j = i * i; j <= n; j += i) p[j] = 0; return p; };
  const PN = 3000, isP = sieve(PN), primes = [], pi = new Int32Array(PN + 1);
  for (let n = 0; n <= PN; n++) { if (isP[n]) primes.push(n); pi[n] = primes.length; }
  const isPrime = (n) => n >= 0 && n <= PN && isP[n] === 1;
  const w = (Z) => (Z <= 4 ? 1 : Math.max(0.35, 1 - (0.65 * (Z - 4)) / 16));
  const lodOf = (px) => clamp((px - 1) / 1.5, 0, 1);
  // 1 から始めるウラムの螺旋（中心 (0,0)）。15×15 の格子に入れる
  const ulam = (() => {
    const m = new Map(); let x = 0, y = 0, n = 1; m.set('0,0', 1);
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]]; let len = 1, d = 0;
    while (n < 225) { for (let rep = 0; rep < 2 && n < 225; rep++) { const [dx, dy] = dirs[d % 4]; for (let s = 0; s < len && n < 225; s++) { x += dx; y += dy; n++; m.set(`${x},${y}`, n); } d++; } len++; }
    const g = new Int32Array(225);
    for (let b = 0; b < 15; b++) for (let a = 0; a < 15; a++) g[b * 15 + a] = m.get(`${a - 7},${b - 7}`);
    return g;
  })();
  const mod = (a, n) => ((a % n) + n) % n;

  // 画素の分類：床 or 壁（左右）。戻り値 null は模様を載せない所
  const classify = (u, v) => {
    const dz = v - VY; if (dz <= 0) return null;
    const Zf = (F * EYE) / dz; const Xf = ((u - VX) * Zf) / F;
    if (Xf >= XMIN && Xf <= HALF) return { surf: 'floor', X: Xf, Z: Zf, px: null };
    if (u === VX) return null;
    const Zw = (HALF * F) / Math.abs(u - VX);
    const h = EYE - (dz * Zw) / F;
    if (h < 0 || h > HT) return null;
    return { surf: 'wall', Z: Zw, s: Zw, h };
  };

  // 案ごとの模様。戻り値 { d（階調の増減）, px（もっとも細かい単位の画面上の幅）}
  const patt = (kind, g, A) => {
    if (kind === 'A') { // 壁の縦縞：境目は 0.04m × 素数（幅は素数の差）。奇数・偶数の縞で ±A
      if (g.surf !== 'wall' || g.s / 0.04 > PN) return null;
      const k = pi[Math.floor(g.s / 0.04)];
      const cur = primes[Math.max(0, k - 1)], nxt = primes[k] ?? cur + 2;
      const width = 0.04 * (nxt - cur);
      return { d: k % 2 ? -A : A, px: (width * 884) / (g.Z * g.Z) };
    }
    if (kind === 'B') { // 床のタイル 0.6m×1.1m。(i·j + i + 2j) mod 7 を −A〜+A に
      if (g.surf !== 'floor') return null;
      const i = Math.floor(g.X / 0.6), j = Math.floor(g.Z / 1.1);
      const k = mod(i * j + i + 2 * j, 7);
      return { d: A * (k / 3 - 1), px: Math.min((0.6 * F) / g.Z, (1.1 * 832) / (g.Z * g.Z)) };
    }
    if (kind === 'C') { // 0.6m の帯（床は 5 列）。帯の番号が素数なら +A、他は −A/4（平均がほぼ 0）
      if (g.surf === 'floor') {
        const n = Math.floor(g.Z / 0.6), i = Math.floor((g.X - XMIN) / 0.6);
        const idx = n * 5 + i + 1;
        return { d: isPrime(idx) ? A : -A / 4, px: (0.6 * 832) / (g.Z * g.Z) };
      }
      const n = Math.floor(g.s / 0.6);
      return { d: isPrime(n * 5 + 3) ? A : -A / 4, px: (0.6 * 884) / (g.Z * g.Z) };
    }
    if (kind === 'D') { // 壁のウラムの螺旋：0.45m の繰り返し、0.03m の点。素数の点は −A、他は +0.27A（平均 0）
      if (g.surf !== 'wall') return null;
      const a = Math.floor(mod(g.s, 0.45) / 0.03), b = Math.floor(mod(g.h, 0.45) / 0.03);
      const n = ulam[b * 15 + a];
      return { d: isPrime(n) ? -A : 0.27 * A, px: Math.min((0.03 * 884) / (g.Z * g.Z), (0.03 * F) / g.Z) };
    }
    return null;
  };

  const std = (arr) => { if (!arr.length) return 0; let m = 0; for (const x of arr) m += x; m /= arr.length; let s = 0; for (const x of arr) s += (x - m) * (x - m); return Math.sqrt(s / arr.length); };
  const pct = (arr, q) => { const a = Float64Array.from(arr).sort(); return a.length ? a[Math.floor(q * (a.length - 1))] : 0; };
  const mean = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0);
  const excluded = (u, v) => (u >= 270 && u < 480 && v >= 380 && v < 680) || (u >= 130 && u < 650 && v >= 915 && v < 1220);
  const OBJ = [ { name: '擬態物（奥）', x0: 442, x1: 476, y0: 654, y1: 672 }, { name: '擬態物（手前）', x0: 482, x1: 528, y0: 766, y1: 790 } ];

  return (async () => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const W = img.width, H = img.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
    const base = cx.getImageData(0, 0, W, H).data;
    const L0 = (u, v) => base[(v * W + u) * 4];
    // 物の画素（暗い）と、模様を載せる候補の画素
    const cand = [];
    for (let v = VY; v < GAME_H; v++) for (let u = 0; u < W; u++) {
      if (excluded(u, v) || L0(u, v) < 140) continue;
      const g = classify(u, v); if (g) cand.push([u, v, g]);
    }
    const ringOf = (o) => {
      const r = [];
      for (let v = o.y0 - 14; v < o.y1 + 14; v++) for (let u = o.x0 - 14; u < o.x1 + 14; u++) {
        if (u >= o.x0 && u < o.x1 && v >= o.y0 && v < o.y1) continue;
        if (u < 0 || v < 0 || u >= W || v >= H) continue;
        if (L0(u, v) < 140) continue; r.push([u, v]);
      }
      return r;
    };
    const objStat = (o, data, ring) => {
      const inside = []; for (let v = o.y0; v < o.y1; v++) for (let u = o.x0; u < o.x1; u++) inside.push(data[(v * W + u) * 4]);
      const rv = ring.map(([u, v]) => data[(v * W + u) * 4]);
      const objM = mean(inside), ringM = mean(rv), p05 = pct(rv, 0.05);
      return { objMean: +objM.toFixed(1), ringMean: +ringM.toFixed(1), ringP05: +p05.toFixed(1), sepMean: +((ringM - objM) / ringM).toFixed(3), sepWorst: +((p05 - objM) / p05).toFixed(3) };
    };
    const rings = OBJ.map(ringOf);

    const compute = (kind, A) => {
      const t0 = performance.now();
      const d = new Float32Array(W * H), mask = new Uint8Array(W * H);
      const lodHist = [0, 0, 0];
      for (const [u, v, g] of cand) {
        const p = patt(kind, g, A); if (!p) continue;
        const lod = lodOf(p.px), wd = w(g.Z);
        const val = p.d * lod * wd;
        d[v * W + u] = val; mask[v * W + u] = 1;
        if (p.px < 1) lodHist[0]++; else if (p.px < 2.5) lodHist[1]++; else lodHist[2]++;
      }
      return { d, mask, lodHist, ms: performance.now() - t0 };
    };
    const composite = (d, mask) => {
      const out = new Uint8ClampedArray(base);
      for (let i = 0; i < W * H; i++) if (mask[i]) for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(base[i * 4 + c] + d[i], 0, 255);
      return out;
    };
    const blurred = (data, sigma) => {
      const a = document.createElement('canvas'); a.width = W; a.height = H;
      a.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), W, H), 0, 0);
      const b = document.createElement('canvas'); b.width = W; b.height = H;
      const g = b.getContext('2d'); g.filter = `blur(${sigma}px)`; g.drawImage(a, 0, 0);
      return g.getImageData(0, 0, W, H).data;
    };
    const deltaBlurred = (d, mask, sigma) => {
      const src = new Uint8ClampedArray(W * H * 4);
      for (let i = 0; i < W * H; i++) { const x = clamp(128 + d[i], 0, 255); src[i * 4] = src[i * 4 + 1] = src[i * 4 + 2] = x; src[i * 4 + 3] = 255; }
      const b = blurred(src, sigma); const vals = [];
      for (let i = 0; i < W * H; i++) if (mask[i]) vals.push(b[i * 4] - 128);
      return +std(vals).toFixed(2);
    };

    const metricsFor = (kind, A, d, mask, lodHist, ms) => {
      const vals = []; let mn = 1e9, mx = -1e9;
      for (let i = 0; i < W * H; i++) if (mask[i]) { vals.push(d[i]); mn = Math.min(mn, d[i]); mx = Math.max(mx, d[i]); }
      const n = lodHist.reduce((a, b) => a + b, 0) || 1;
      const sig = [0, 2, 4, 8];
      const object = {};
      OBJ.forEach((o, k) => {
        const baseSt = objStat(o, base, rings[k]);
        const comp = composite(d, mask);
        const after = objStat(o, comp, rings[k]);
        const blurs = sig.map((s) => {
          const bb = blurred(base, s), bc = blurred(comp, s);
          const st = objStat(o, bc, rings[k]); const sb = objStat(o, bb, rings[k]);
          return { sigmaPx2x: s, sepMeanAfter: st.sepMean, sepWorstAfter: st.sepWorst, sepWorstBase: sb.sepWorst };
        });
        object[o.name] = { base: { sepMean: baseSt.sepMean, sepWorst: baseSt.sepWorst, objMean: baseSt.objMean, ringMean: baseSt.ringMean }, after: { sepMean: after.sepMean, sepWorst: after.sepWorst, ringP05: after.ringP05 }, blur: blurs };
      });
      const patternResidual = sig.map((s) => ({ sigmaPx2x: s, residualStdLevels: deltaBlurred(d, mask, s) }));
      return {
        kind, A,
        patternedPixels: vals.length,
        stdLevels: +std(vals).toFixed(2),
        meanShiftLevels: +mean(vals).toFixed(2),
        minLevels: +mn.toFixed(1), maxLevels: +mx.toFixed(1),
        lodShare: { faded_lt1px: +(lodHist[0] / n).toFixed(3), partial_1to2_5px: +(lodHist[1] / n).toFixed(3), full_ge2_5px: +(lodHist[2] / n).toFixed(3) },
        overlayComputeMs: +ms.toFixed(1),
        object, patternResidual,
      };
    };

    const out = { W, H, baseMeanFloor: null, results: {} };
    // 床・壁の基準の明るさ（模様なしの平均、手前寄り）
    const fl = [], wl = [];
    for (const [u, v, g] of cand) (g.surf === 'floor' ? fl : wl).push(L0(u, v));
    out.baseMeanFloor = +mean(fl).toFixed(1); out.baseMeanWall = +mean(wl).toFixed(1);
    out.objectBaseNote = 'objMean は暗い物の平均、ringMean は周囲の床（物の外 14px）の平均';
    for (const kind of kinds) {
      const res = { byAmplitude: {} };
      for (const A of amps) { const r = compute(kind, A); res.byAmplitude[A] = metricsFor(kind, A, r.d, r.mask, r.lodHist, r.ms); }
      // 画像は標準の振れ幅（amps[0]）
      const r = compute(kind, amps[0]);
      const comp = composite(r.d, r.mask);
      const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g2 = c2.getContext('2d'); g2.putImageData(new ImageData(comp, W, H), 0, 0);
      g2.fillStyle = 'rgba(255,255,255,0.92)'; g2.fillRect(10, 10, 760, 56);
      g2.strokeStyle = '#222'; g2.lineWidth = 2; g2.strokeRect(10, 10, 760, 56);
      g2.fillStyle = '#111'; g2.font = '24px IPAGothic, sans-serif'; g2.textBaseline = 'middle';
      g2.fillText(label[kind], 24, 38);
      res.png = c2.toDataURL('image/png');
      out.results[kind] = res;
    }
    return out;
  })();
}

const dataUrl = 'data:image/png;base64,' + readFileSync(BASE).toString('base64');
const LABEL = {
  A: '案A 壁紙：素数の間隔の縞（A=10）',
  B: '案B 床：i·j mod 7 のタイル（A=10）',
  C: '案C 床・壁：素数番目の帯だけ明るい（A=10）',
  D: '案D 壁：ウラムの螺旋（A=10）',
};
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const bodySrc = browserMain.toString();
  const out = await page.evaluate(
    (args) => {
      const f = eval('(' + args.src + ')');
      return f(args);
    },
    { src: bodySrc, dataUrl, kinds: ['A', 'B', 'C', 'D'], amps: [10, 6, 16], label: LABEL },
  );
  for (const [k, r] of Object.entries(out.results)) {
    writeFileSync(`${DIR}/prime-noise-${k}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
    delete r.png;
  }
  writeFileSync(`${DIR}/metrics.json`, JSON.stringify(out, null, 2));
  console.log('ok', Object.keys(out.results));
} finally {
  await browser.close();
}
