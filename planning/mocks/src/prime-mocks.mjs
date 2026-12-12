// 素数の模様（ブレスト案）の検討モックを Canvas 2D で描き、PNG にする。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/src/prime-mocks.mjs
// 座標：通路の描画は 390×844 の論理 px（透視投影：VX=195, VY=330, 焦点距離 F=260）。実画素は論理 px の 2 倍（S=2）。
// 模様の見本は Canvas の手続き描画。床・壁・人の模様は「素数 p による剰余（mod p）」で明暗を決める。
// 数式の参考はメモ（planning/prime-patterns-w1.md）を見よ。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = '/home/user/unc9/planning/mocks/prime';
mkdirSync(OUT, { recursive: true });

/** ブラウザ内で実行する描画本体。job.kind で場面を選ぶ。戻り値は { url, metrics? }。 */
function browserMain(job) {
  const S = 2;
  const F = 260;
  const VX = 195;
  const VY = 330;
  const HW = 2.2;
  const EYE = 1.6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const H = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const css = (c, a) =>
    a === undefined
      ? `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`
      : `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  const isPrime = (n) => {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
    return true;
  };
  const nextPrime = (n) => {
    let m = n + 1;
    while (!isPrime(m)) m++;
    return m;
  };
  const rng = (seed) => {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  };
  const mkCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.round(w * S);
    c.height = Math.round(h * S);
    const x = c.getContext('2d');
    x.setTransform(S, 0, 0, S, 0, 0);
    return { c, x };
  };
  const label = (ctx, text, x, y, size, color, align) => {
    ctx.font = `${size}px IPAGothic, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
  };

  // ------------------------------------------------------------
  // 1. 模様の見本シート（9 手法）
  // ------------------------------------------------------------
  function ulam(ctx, x, y, w, h) {
    const R = 16;
    const G = 2 * R + 1;
    const cs = Math.min(w, h) / G;
    const ox = x + (w - G * cs) / 2;
    const oy = y + (h - G * cs) / 2;
    const plot = (gx, gy, n) => {
      if (!isPrime(n)) return;
      ctx.fillStyle = '#e9e4d6';
      ctx.fillRect(ox + (gx + R) * cs + cs * 0.12, oy + (gy + R) * cs + cs * 0.12, cs * 0.76, cs * 0.76);
    };
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    let gx = 0;
    let gy = 0;
    let n = 1;
    let step = 1;
    let d = 0;
    plot(0, 0, 1);
    outer: while (true) {
      for (let rep = 0; rep < 2; rep++) {
        for (let s = 0; s < step; s++) {
          gx += dirs[d][0];
          gy += dirs[d][1];
          n++;
          if (Math.abs(gx) > R || Math.abs(gy) > R) break outer;
          plot(gx, gy, n);
        }
        d = (d + 1) % 4;
      }
      step++;
    }
  }

  function sacks(ctx, x, y, w, h) {
    const N = 2600;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const k = ((Math.min(w, h) / 2) * 0.94) / Math.sqrt(N);
    for (let n = 2; n <= N; n++) {
      const r = k * Math.sqrt(n);
      const th = 2 * Math.PI * Math.sqrt(n);
      const px = cx + r * Math.cos(th);
      const py = cy + r * Math.sin(th);
      if (isPrime(n)) {
        ctx.fillStyle = '#e9e4d6';
        ctx.beginPath();
        ctx.arc(px, py, 1.05, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(160,170,176,0.10)';
        ctx.fillRect(px, py, 0.8, 0.8);
      }
    }
  }

  function modp(ctx, x, y, w, h) {
    const p = 23;
    const cs = Math.min(w, h) / p;
    const ox = x + (w - p * cs) / 2;
    const oy = y + (h - p * cs) / 2;
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) {
        const v = (i * j) % p;
        const t = v / (p - 1);
        const g = Math.round(28 + t * 205);
        ctx.fillStyle = `rgb(${g},${g},${Math.round(g * 0.97)})`;
        ctx.fillRect(ox + i * cs, oy + j * cs, cs + 0.3, cs + 0.3);
      }
    }
  }

  function sieve(ctx, x, y, w, h) {
    const cols = 12;
    const rows = 10;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const n = r * cols + c + 1;
        let color;
        if (n === 1) color = '#ffffff';
        else if (isPrime(n)) color = '#f2ead8';
        else {
          let spf = 2;
          while (n % spf !== 0) spf++;
          color = { 2: '#1c2024', 3: '#33393e', 5: '#4d555b', 7: '#6a7278', 11: '#8c9398' }[spf] || '#8c9398';
        }
        ctx.fillStyle = color;
        ctx.fillRect(x + c * cw + 1, y + r * ch + 1, cw - 2, ch - 2);
      }
    }
  }

  function superpose(ctx, x, y, w, h) {
    const periods = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
    const rh = h / periods.length;
    periods.forEach((p, k) => {
      for (let i = 0; i < w; i++) {
        const v = 0.5 + 0.5 * Math.cos((2 * Math.PI * i) / p);
        const g = Math.round(20 + 150 * Math.pow(v, 2));
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(x + i, y + k * rh + 1, 1.05, rh - 2);
      }
    });
  }

  function star(ctx, x, y, w, h) {
    const p = 13;
    const q = 5;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.44;
    const pt = (i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / p;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    ctx.strokeStyle = 'rgba(233,228,214,0.85)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < p; i++) {
      const a = pt(i);
      const b = pt((i + q) % p);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
  }

  function ford(ctx, x, y, w, h) {
    const s = Math.min(w - 24, h - 30);
    const ox = x + (w - s) / 2;
    const base = y + h - 14;
    for (let q = 1; q <= 9; q++) {
      for (let p = 0; p <= q; p++) {
        let g = q;
        let a = p;
        while (a) {
          [g, a] = [a, g % a];
        }
        if (g !== 1) continue;
        const r = 1 / (2 * q * q);
        const cx = ox + (p / q) * s;
        const cy = base - r * s;
        ctx.strokeStyle = isPrime(q) ? 'rgba(242,234,216,0.92)' : 'rgba(110,118,124,0.75)';
        ctx.lineWidth = isPrime(q) ? 1.0 : 0.6;
        ctx.beginPath();
        ctx.arc(cx, cy, r * s, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function gauss(ctx, x, y, w, h) {
    const R = 10;
    const G = 2 * R + 1;
    const cs = Math.min(w, h) / G;
    const ox = x + (w - G * cs) / 2 + cs / 2;
    const oy = y + (h - G * cs) / 2 + cs / 2;
    for (let a = -R; a <= R; a++) {
      for (let b = -R; b <= R; b++) {
        let kind = null;
        if (a === 0 && b === 0) kind = null;
        else if (a === 0 || b === 0) {
          const m = Math.abs(a + b);
          if (isPrime(m) && m % 4 === 3) kind = 'inert';
        } else if (isPrime(a * a + b * b)) kind = 'split';
        if (!kind) continue;
        ctx.fillStyle = kind === 'split' ? '#f2ead8' : '#8fa3ad';
        ctx.beginPath();
        ctx.arc(ox + (a + R) * cs, oy + (R - b) * cs, kind === 'split' ? cs * 0.26 : cs * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function sunflower(ctx, x, y, w, h) {
    const N = 720;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const c = ((Math.min(w, h) / 2) * 0.95) / Math.sqrt(N);
    const ga = 2.39996323;
    for (let n = 1; n <= N; n++) {
      const r = c * Math.sqrt(n);
      const th = n * ga;
      const px = cx + r * Math.cos(th);
      const py = cy + r * Math.sin(th);
      if (isPrime(n)) {
        ctx.fillStyle = '#f2ead8';
        ctx.beginPath();
        ctx.arc(px, py, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(120,130,136,0.55)';
        ctx.beginPath();
        ctx.arc(px, py, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function sheet() {
    const cellW = 290;
    const artH = 228;
    const cellH = artH + 34;
    const gap = 16;
    const padX = 24;
    const top = 64;
    const W = padX * 2 + cellW * 3 + gap * 2;
    const Hh = top + cellH * 3 + gap * 2 + 28;
    const { c, x } = mkCanvas(W, Hh);
    x.fillStyle = '#15171a';
    x.fillRect(0, 0, W, Hh);
    label(x, '素数から作れる模様の見本（手法ごとに 1 マス）', padX, 36, 18, '#e9e4d6');
    label(x, 'Canvas 2D の手続き描画。実物の模様は背景の明るさ・密度を下げて使う', padX, 54, 12, '#8c9398');
    const cells = [
      ['ウラムの螺旋（素数は明るい点）', ulam],
      ['サックスの螺旋（素数は曲線に並ぶ）', sacks],
      ['素数の剰余の格子（mod 23 の掛け算）', modp],
      ['ふるいの層（2・3・5・7 で消えた数）', sieve],
      ['互いに素な周期の重ね合わせ', superpose],
      ['星形多角形 {13/5}', star],
      ['フォード円（分母が素数のものは明るい）', ford],
      ['ガウス素数の格子（4 回対称）', gauss],
      ['ひまわり配置（素数番号を明るく）', sunflower],
    ];
    cells.forEach(([name, fn], i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx0 = padX + col * (cellW + gap);
      const cy0 = top + row * (cellH + gap);
      x.fillStyle = '#1d2024';
      x.fillRect(cx0, cy0, cellW, artH);
      x.save();
      x.beginPath();
      x.rect(cx0, cy0, cellW, artH);
      x.clip();
      fn(x, cx0 + 2, cy0 + 2, cellW - 4, artH - 4);
      x.restore();
      label(x, name, cx0, cy0 + artH + 20, 13, '#d8d4c8');
    });
    label(x, '白黒の見本。床・壁に使うときは明暗の幅を 1/3 以下に絞る。', padX, Hh - 12, 12, '#8c9398');
    return c.toDataURL('image/png');
  }

  // ------------------------------------------------------------
  // 2. 通路（一人称の透視投影）
  // ------------------------------------------------------------
  const GAPS = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53];

  function corridor(ctx, cfg, ox, oy, sc) {
    const T = cfg.pal;
    const R = S * sc;
    const P = (X, Y, Z) => [VX + (F * X) / Z, VY + (F * Y) / Z];
    const fogT = (Z) => clamp((Z - 3) / 18, 0, 1) * cfg.fogK;
    const shade = (hex, Z, k) => mix(H(hex).map((v) => v * k), H(T.fog), fogT(Z));
    const path = (c, pts) => {
      c.beginPath();
      pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.closePath();
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, 390 * sc, 844 * sc);
    ctx.clip();
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);
    ctx.fillStyle = T.ceil;
    ctx.fillRect(0, 0, 390, 844);

    // 床（幅 1.1 m × 奥行き 0.6 m の格子。明暗は mod p）
    const zs = [];
    for (let z = 0.8; z < 26; z += 0.6) zs.push(z);
    const xs = [-HW, -1.1, 0, 1.1, HW];
    for (let k = 0; k < zs.length - 1; k++) {
      for (let i = 0; i < 4; i++) {
        const Z0 = zs[k];
        const Z1 = zs[k + 1];
        const v = ((i * k + i + k) % cfg.p) / (cfg.p - 1);
        const kk = 1 + cfg.floorAmp * (2 * v - 1);
        path(ctx, [P(xs[i], EYE, Z0), P(xs[i + 1], EYE, Z0), P(xs[i + 1], EYE, Z1), P(xs[i], EYE, Z1)]);
        ctx.fillStyle = css(shade(T.floor, (Z0 + Z1) / 2, kk));
        ctx.fill();
      }
    }

    // 天井（照明の列の間隔を素数の差で決める）
    const lightZ = [];
    let zc = 1.6;
    GAPS.slice(1).forEach((g) => {
      lightZ.push(zc);
      zc += 0.3 * g;
    });

    // 壁（継ぎ目の間隔を素数の差で決める。明暗は mod p）
    const wallZ = [0.8];
    GAPS.forEach((g) => wallZ.push(wallZ[wallZ.length - 1] + 0.14 * g));
    for (let j = 0; j < wallZ.length - 1; j++) {
      const Za = wallZ[j];
      const Zb = wallZ[j + 1];
      if (Za > 26) break;
      const v = (j % cfg.p) / (cfg.p - 1);
      const kk = 1 + cfg.wallAmp * (2 * v - 1);
      for (const side of [-1, 1]) {
        const X = side * HW;
        path(ctx, [P(X, -EYE, Za), P(X, EYE, Za), P(X, EYE, Zb), P(X, -EYE, Zb)]);
        ctx.fillStyle = css(shade(T.wall, (Za + Zb) / 2, kk * (side < 0 ? 1 : 0.93)));
        ctx.fill();
      }
    }

    // 照明（光の床だまりと天井の照明）
    lightZ.forEach((zl) => {
      if (zl > 25) return;
      const zm = zl + 0.3;
      const [gx, gy] = P(0, EYE, zl + 0.15);
      const s = F / zl;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.scale(1, 0.28);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.6 * s);
      rg.addColorStop(0, css(H(T.light), cfg.floorGlow));
      rg.addColorStop(1, css(H(T.light), 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 0.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      path(ctx, [P(-0.42, -EYE, zl), P(0.42, -EYE, zl), P(0.42, -EYE, zm), P(-0.42, -EYE, zm)]);
      ctx.fillStyle = css(shade(T.light, zl, 1));
      ctx.fill();
    });

    // 床の物と人（奥から順に描く。ピントの外れた物は焼き込みと同じ考えで、ぼかしを掛けて描く）
    const layer = (item) => {
      const b = item.blur;
      const M = 4 + 3 * b;
      const [x0, y0, x1, y1] = item.box;
      const X0 = x0 - M;
      const Y0 = y0 - M;
      const W = x1 - x0 + 2 * M;
      const Hh = y1 - y0 + 2 * M;
      const off = document.createElement('canvas');
      off.width = Math.ceil(W * R);
      off.height = Math.ceil(Hh * R);
      const oc = off.getContext('2d');
      oc.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R);
      item.fn(oc);
      ctx.save();
      ctx.filter = b > 0.05 ? `blur(${(b * R).toFixed(2)}px)` : 'none';
      ctx.drawImage(off, X0, Y0, W, Hh);
      ctx.restore();
    };
    const items = [];
    const blurOf = (Z) => (cfg.K * Math.abs(1 / Z - 1 / cfg.zf));

    // 擬態物（床の上の暗い塊。光沢の線だけ置く）
    {
      const Z = 3.1;
      const [mx, my] = P(0.42, EYE, Z);
      const s = F / Z;
      items.push({
        Z,
        blur: blurOf(Z),
        box: [mx - 0.26 * s, my - 0.3 * s, mx + 0.26 * s, my + 0.12 * s],
        fn: (c) => {
          c.fillStyle = css(shade(T.mimic, Z, 1));
          c.beginPath();
          c.ellipse(mx, my - 0.02 * s, 0.24 * s, 0.1 * s, 0, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.ellipse(mx, my - 0.1 * s, 0.17 * s, 0.12 * s, 0, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.ellipse(mx, my - 0.19 * s, 0.09 * s, 0.07 * s, 0, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = css(shade(T.mimicHi, Z, 1));
          c.lineWidth = Math.max(0.5, 0.025 * s);
          c.beginPath();
          c.ellipse(mx, my - 0.12 * s, 0.13 * s, 0.07 * s, 0, Math.PI * 1.1, Math.PI * 1.6);
          c.stroke();
        },
      });
    }

    // 本物の落とし物（薄い財布。模様は任意：縁の光と星形で「本物」の手がかりを置く案）
    {
      const Z = 3.7;
      const X = -0.45;
      const pts = [P(X - 0.09, EYE, Z - 0.055), P(X + 0.09, EYE, Z - 0.055), P(X + 0.09, EYE, Z + 0.055), P(X - 0.09, EYE, Z + 0.055)];
      const [cx, cy] = P(X, EYE, Z);
      const s = F / Z;
      items.push({
        Z,
        blur: blurOf(Z),
        box: [pts[0][0], pts[0][1] - 4, pts[1][0], pts[2][1] + 2],
        fn: (c) => {
          path(c, pts);
          c.fillStyle = css(shade(T.real, Z, 1));
          c.fill();
          c.strokeStyle = css(shade(T.rim, Z, 1));
          c.lineWidth = Math.max(0.6, 0.012 * s);
          c.stroke();
          if (cfg.emblem) {
            const r = 0.05 * s;
            const q = (i) => [cx + r * Math.cos(-Math.PI / 2 + (2 * Math.PI * i) / 5 * 2), cy + 0.5 * r * Math.sin(-Math.PI / 2 + (2 * Math.PI * i) / 5 * 2)];
            c.strokeStyle = css(shade(T.realLine, Z, 1));
            c.lineWidth = Math.max(0.5, 0.008 * s);
            c.beginPath();
            for (let i = 0; i < 5; i++) {
              const a = q(i);
              const b = q((i + 2) % 5);
              c.moveTo(a[0], a[1]);
              c.lineTo(b[0], b[1]);
            }
            c.stroke();
          }
        },
      });
    }

    // 人（群衆と犯人は同じ規則：服の模様の素数だけ乱数で決める）
    const rnd = rng(cfg.seed);
    const people = [];
    for (let i = 0; i < cfg.nPeople; i++) {
      people.push({
        X: (rnd() * 2 - 1) * 1.7,
        Z: 4.4 + rnd() * 11,
        coat: T.coats[Math.floor(rnd() * T.coats.length)],
        p: cfg.coatPrimes[Math.floor(rnd() * cfg.coatPrimes.length)],
        focus: false,
      });
    }
    people.push({ X: -1.25, Z: 2.1, coat: T.coats[0], p: cfg.coatPrimes[2 % cfg.coatPrimes.length], focus: false });
    people.push({ X: 1.35, Z: 2.6, coat: T.coats[2], p: cfg.coatPrimes[1 % cfg.coatPrimes.length], focus: false });
    people.push({ X: 0.05, Z: cfg.zf, coat: T.focusCoat, p: cfg.coatPrimes[0], focus: true });
    people.forEach((pe) => {
      const { X, Z, coat, p, focus } = pe;
      const s = F / Z;
      const a = P(X - 0.21, -0.16, Z);
      const b = P(X + 0.21, EYE, Z);
      items.push({
        Z,
        blur: focus ? 0 : blurOf(Z),
        box: [a[0], a[1], b[0], b[1]],
        fn: (c) => {
          const body = [[-0.21, 0.25], [0.21, 0.25], [0.18, 0.95], [0.13, EYE], [-0.13, EYE], [-0.18, 0.95]].map(([dx, dy]) => P(X + dx, dy, Z));
          const L = P(X - 0.21, 0.6, Z)[0];
          const Rr = P(X + 0.21, 0.6, Z)[0];
          const base = focus ? T.focusCoat : coat;
          const g = c.createLinearGradient(L, 0, Rr, 0);
          g.addColorStop(0, css(shade(base, Z, 0.78)));
          g.addColorStop(0.5, css(shade(base, Z, 1.06)));
          g.addColorStop(1, css(shade(base, Z, 0.7)));
          path(c, body);
          c.fillStyle = g;
          c.fill();
          // 服の模様（p 由来の間隔）
          const sp = 0.01 * p + 0.02;
          c.save();
          path(c, body);
          c.clip();
          c.strokeStyle = css(shade(T.pattern, Z, 1));
          c.globalAlpha = focus ? 0.9 : 0.7;
          c.lineWidth = Math.max(0.5, 0.009 * s);
          c.beginPath();
          if (p % 4 === 1) {
            for (let u = -0.22; u <= 0.22; u += sp) {
              const q1 = P(X + u, 0.2, Z);
              const q2 = P(X + u, 1.7, Z);
              c.moveTo(q1[0], q1[1]);
              c.lineTo(q2[0], q2[1]);
            }
            for (let v = 0.2; v <= 1.6; v += sp) {
              const q1 = P(X - 0.25, v, Z);
              const q2 = P(X + 0.25, v, Z);
              c.moveTo(q1[0], q1[1]);
              c.lineTo(q2[0], q2[1]);
            }
          } else {
            for (let u = -0.9; u <= 0.9; u += sp) {
              const q1 = P(X + u, 0.2, Z);
              const q2 = P(X + u + 0.8, 1.7, Z);
              c.moveTo(q1[0], q1[1]);
              c.lineTo(q2[0], q2[1]);
            }
          }
          c.stroke();
          c.restore();
          // 縁の光（上から当たる光の側）
          c.strokeStyle = css(T.rim, focus ? 0.6 : 0.3);
          c.lineWidth = Math.max(0.6, 0.02 * s);
          c.beginPath();
          c.moveTo(body[5][0], body[5][1]);
          c.lineTo(body[0][0], body[0][1]);
          c.stroke();
          // 頭
          const hc = P(X, -0.06, Z);
          const r = 0.115 * s;
          c.fillStyle = css(shade(T.hair, Z, 1));
          c.beginPath();
          c.ellipse(hc[0], hc[1] - 0.2 * r, r * 1.04, r * 0.92, 0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = css(shade(T.skin, Z, 1));
          c.beginPath();
          c.ellipse(hc[0], hc[1] + 0.12 * r, r * 0.84, r * 0.95, 0, 0, Math.PI * 2);
          c.fill();
        },
      });
    });

    items.sort((A, B) => B.Z - A.Z);
    items.forEach(layer);

    // 前ぼけの柱（画面の左端をかすめる）
    {
      const Z = 0.9;
      const a = P(-0.7, -EYE, Z);
      const b = P(-0.5, EYE, Z);
      layer({
        Z,
        blur: cfg.pillarBlur,
        box: [a[0], -40, b[0], 880],
        fn: (c) => {
          path(c, [P(-0.7, -EYE, Z), P(-0.5, -EYE, Z), P(-0.5, EYE, Z), P(-0.7, EYE, Z)]);
          c.fillStyle = css(shade(T.wall, Z, 0.85));
          c.fill();
        },
      });
    }

    // 周辺減光
    const vg = ctx.createRadialGradient(195, 400, 120, 195, 420, 470);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${cfg.vignette})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, 390, 844);
    ctx.restore();
  }

  const MONO = {
    ceil: '#262626', floor: '#5b5b5b', wall: '#7d7d7d', light: '#fbfbfb', mimic: '#1d1d1d', mimicHi: '#6c6c6c',
    real: '#dedede', realLine: '#2a2a2a', skin: '#a8a8a8', hair: '#202020', pattern: '#1c1c1c', rim: '#ffffff',
    fog: '#8c8c8c', coats: ['#4b4b4b', '#696969', '#3d3d3d', '#7f7f7f'], focusCoat: '#9a9a9a',
  };
  const COLOR = {
    ceil: '#252b2d', floor: '#4f5856', wall: '#6f7877', light: '#f5e2b8', mimic: '#3a2d25', mimicHi: '#7a6453',
    real: '#d7933f', realLine: '#6b3f18', skin: '#c49a82', hair: '#2b2420', pattern: '#2d3536', rim: '#e6f3f1',
    fog: '#5f6a69', coats: ['#5a6874', '#6d625a', '#5c6b60', '#737886'], focusCoat: '#2f6d8c',
  };
  const BASE = { seed: 20261212, nPeople: 14, zf: 5.2, K: 9, fogK: 0.7, floorGlow: 0.35, pillarBlur: 5, vignette: 0.35 };

  function corridorJob(kind, variant, p, emblem) {
    const pal = variant === 'mono' ? MONO : COLOR;
    const cfg = {
      ...BASE,
      pal,
      p,
      coatPrimes: kind === 'stage' ? [p, nextPrime(2 * p)] : [5, 7, 11, 13],
      floorAmp: variant === 'mono' ? 0.1 : 0.08,
      wallAmp: 0.05,
      emblem,
    };
    return cfg;
  }

  function corridorSheet(cfgMono, cfgColor) {
    const W = 390 * 2 + 3 * 24;
    const Hh = 844 + 96;
    const { c, x } = mkCanvas(W, Hh);
    x.fillStyle = '#101214';
    x.fillRect(0, 0, W, Hh);
    corridor(x, cfgMono, 24, 56, 1);
    corridor(x, cfgColor, 24 + 390 + 24, 56, 1);
    label(x, '白黒（素数 7 の床、5・7・11・13 の服）', 24, 40, 14, '#d8d4c8');
    label(x, '低彩度＋差し色（本物の財布だけ暖色）', 24 + 390 + 24, 40, 14, '#d8d4c8');
    return c.toDataURL('image/png');
  }

  // ------------------------------------------------------------
  // 3. ステージごとの素数（床の mod p、服の素数）
  // ------------------------------------------------------------
  function stages() {
    const ps = [2, 3, 5, 7, 11];
    const pw = 195;
    const ph = 422;
    const W = 24 * 2 + ps.length * pw + (ps.length - 1) * 12;
    const Hh = 110 + ph;
    const { c, x } = mkCanvas(W, Hh);
    x.fillStyle = '#101214';
    x.fillRect(0, 0, W, Hh);
    label(x, 'ステージごとに素数を変える（床の mod p と服の模様の素数）', 24, 36, 18, '#e9e4d6');
    label(x, '床の mod p・服の素数（p, 次の素数の 2 倍先）。同じ配置の通路', 24, 56, 12, '#8c9398');
    ps.forEach((p, i) => {
      const ox = 24 + i * (pw + 12);
      const cfg = corridorJob('stage', 'color', p, false);
      corridor(x, cfg, ox, 80, 0.5);
      label(x, `p = ${p}（服 ${cfg.coatPrimes.join('・')}）`, ox, 80 + ph + 22, 13, '#d8d4c8');
    });
    return c.toDataURL('image/png');
  }

  // ------------------------------------------------------------
  // 4. ぼけ・見やすさの検査（実画素で評価。CSS の 2 倍）
  // ------------------------------------------------------------
  function defocusTest() {
    const blurs = [0, 1, 2, 4, 6, 8];
    const cell = 60;
    const cd = cell * S;
    const gap = 12;
    const left = 214;
    const W = left + blurs.length * (cell + gap) + 20;
    const Hh = 52 + 3 * (cell + 40) + 10;
    const { c, x } = mkCanvas(W, Hh);
    x.fillStyle = '#15171a';
    x.fillRect(0, 0, W, Hh);
    label(x, 'ぼけによる見え方の検査（数値は下のメモ用）', 16, 26, 16, '#e9e4d6');
    label(x, 'ぼかし量は実画素。上から、細い模様・粗い模様・床の物（擬態物と本物）', 16, 44, 12, '#8c9398');
    const rows = [];
    // 行 1：細かい剰余の格子（1 実画素単位）
    {
      const t = document.createElement('canvas');
      t.width = cd;
      t.height = cd;
      const tc = t.getContext('2d');
      const im = tc.createImageData(cd, cd);
      for (let yy = 0; yy < cd; yy++) {
        for (let xx = 0; xx < cd; xx++) {
          const v = ((xx * yy) % 13) / 12;
          const g = 70 + 130 * v;
          const k = (yy * cd + xx) * 4;
          im.data[k] = g;
          im.data[k + 1] = g;
          im.data[k + 2] = g;
          im.data[k + 3] = 255;
        }
      }
      tc.putImageData(im, 0, 0);
      rows.push({ name: '細かい剰余の格子 mod 13', src: t });
    }
    // 行 2：粗い剰余の格子（8 実画素単位）
    {
      const t = document.createElement('canvas');
      t.width = cd;
      t.height = cd;
      const tc = t.getContext('2d');
      const im = tc.createImageData(cd, cd);
      for (let yy = 0; yy < cd; yy++) {
        for (let xx = 0; xx < cd; xx++) {
          const v = (((xx >> 3) * (yy >> 3)) % 13) / 12;
          const g = 70 + 130 * v;
          const k = (yy * cd + xx) * 4;
          im.data[k] = g;
          im.data[k + 1] = g;
          im.data[k + 2] = g;
          im.data[k + 3] = 255;
        }
      }
      tc.putImageData(im, 0, 0);
      rows.push({ name: '粗い剰余の格子 mod 13（8 px）', src: t });
    }
    // 行 3：床（中間の灰）＋擬態物（暗い塊）＋本物（明るい板）
    {
      const t = document.createElement('canvas');
      t.width = cd;
      t.height = cd;
      const tc = t.getContext('2d');
      tc.fillStyle = 'rgb(120,120,120)';
      tc.fillRect(0, 0, cd, cd);
      tc.fillStyle = 'rgb(38,38,38)';
      tc.beginPath();
      tc.ellipse(cd * 0.5, cd * 0.56, cd * 0.3, cd * 0.13, 0, 0, Math.PI * 2);
      tc.fill();
      tc.beginPath();
      tc.ellipse(cd * 0.5, cd * 0.4, cd * 0.2, cd * 0.15, 0, 0, Math.PI * 2);
      tc.fill();
      tc.fillStyle = 'rgb(220,220,220)';
      tc.fillRect(cd * 0.08, cd * 0.7, cd * 0.3, cd * 0.2);
      rows.push({ name: '床（中間の灰）＋擬態物＋本物', src: t, probe: true });
    }
    const metrics = [];
    rows.forEach((row, r) => {
      const y0 = 70 + r * (cell + 40);
      label(x, row.name, 16, y0 + cell / 2 + 4, 13, '#d8d4c8');
      blurs.forEach((b, i) => {
        const bx = left + i * (cell + gap);
        // ぼかし（実画素）を掛けた結果を、同じ寸法の作業キャンバスで取り出す
        const work = document.createElement('canvas');
        work.width = cd;
        work.height = cd;
        const wc = work.getContext('2d');
        wc.filter = b > 0 ? `blur(${b}px)` : 'none';
        wc.drawImage(row.src, 0, 0);
        x.drawImage(work, bx, y0, cell, cell);
        const data = wc.getImageData(0, 0, cd, cd).data;
        let s1 = 0;
        let s2 = 0;
        const n = cd * cd;
        for (let k = 0; k < data.length; k += 4) {
          const L = data[k];
          s1 += L;
          s2 += L * L;
        }
        const mean = s1 / n;
        const sd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
        const rec = { row: row.name, blur: b, mean: +mean.toFixed(1), sd: +sd.toFixed(1) };
        if (row.probe) {
          const at = (px, py) => {
            const k = (Math.round(py) * cd + Math.round(px)) * 4;
            return data[k];
          };
          rec.mimicMinusFloor = +(at(cd * 0.5, cd * 0.5) - at(cd * 0.05, cd * 0.95)).toFixed(1);
          rec.realMinusFloor = +(at(cd * 0.2, cd * 0.8) - at(cd * 0.05, cd * 0.95)).toFixed(1);
        }
        metrics.push(rec);
        label(x, `${b}px`, bx + cell / 2, y0 + cell + 14, 11, '#8c9398', 'center');
      });
    });
    return { url: c.toDataURL('image/png'), metrics };
  }

  // ------------------------------------------------------------
  if (job.kind === 'sheet') return { url: sheet() };
  if (job.kind === 'corridor-pair') {
    const mono = corridorJob('corr', 'mono', 7, false);
    const color = corridorJob('corr', 'color', 7, true);
    return { url: corridorSheet(mono, color) };
  }
  if (job.kind === 'corridor-one') {
    const isColor = job.variant === 'color';
    const cfg = corridorJob('corr', job.variant, 7, isColor);
    const { c, x } = mkCanvas(390 + 48, 844 + 96);
    x.fillStyle = '#101214';
    x.fillRect(0, 0, 390 + 48, 844 + 96);
    corridor(x, cfg, 24, 56, 1);
    label(x, isColor ? '低彩度＋差し色（財布だけ暖色）' : '白黒（床は mod 7、服は素数 5・7・11・13）', 24, 40, 14, '#d8d4c8');
    return { url: c.toDataURL('image/png') };
  }
  if (job.kind === 'stages') return { url: stages() };
  if (job.kind === 'defocus') return defocusTest();
  throw new Error('unknown job ' + job.kind);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
await page.setContent('<html><body style="margin:0;background:#000"></body></html>');

const jobs = [
  { kind: 'sheet', file: 'prime-01-pattern-sheet.png' },
  { kind: 'corridor-one', variant: 'mono', file: 'prime-02-corridor-mono.png' },
  { kind: 'corridor-one', variant: 'color', file: 'prime-03-corridor-color.png' },
  { kind: 'stages', file: 'prime-04-stages-by-prime.png' },
  { kind: 'defocus', file: 'prime-05-defocus-readability.png' },
];

const report = {};
for (const job of jobs) {
  const r = await page.evaluate(browserMain, job);
  const b64 = r.url.split(',')[1];
  writeFileSync(`${OUT}/${job.file}`, Buffer.from(b64, 'base64'));
  if (r.metrics) report[job.file] = r.metrics;
  console.log('wrote', `${OUT}/${job.file}`);
}
if (Object.keys(report).length) {
  writeFileSync(`${OUT}/defocus-metrics.json`, JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
}
await browser.close();
