// 方式 A：Canvas 2D で有機的な人・靴を描く検討モック。
// 実行：NODE_PATH=$(npm root -g) node /home/user/unc9/planning/mocks/src/organic-2d.mjs
// 出力：mocks/organic/A-mono.png, A-color.png, closeup-A.png
// 場面は organic-scene.json（B と共有）。人の形は、ベジェ・カプセル（tapered tube）を
// 不透明の影絵として描き、そのマスクに source-atop で明暗・縁の光・霞を重ねる。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.resolve(HERE, '../organic');
const scene = JSON.parse(readFileSync(path.join(HERE, 'organic-scene.json'), 'utf8'));

const PALETTES = {
  mono: {
    ceil: [120, 120, 122],
    wall: [150, 150, 152],
    floor: [168, 168, 168],
    fog: [206, 206, 208],
    lamp: [255, 255, 255],
    coats: [[70, 70, 72], [92, 92, 94], [58, 58, 60], [110, 110, 112]],
    focusCoat: [70, 70, 72],
    hair: [30, 30, 32],
    rim: [250, 250, 252],
    shoe: [128, 128, 130],
    sole: [44, 44, 46],
    real: [236, 236, 236],
    realEdge: [255, 255, 255],
    mimic: [170, 170, 170],
    haze: 0.6,
    colorFocus: false,
  },
  color: {
    ceil: [70, 76, 84],
    wall: [96, 104, 112],
    floor: [120, 124, 126],
    fog: [150, 158, 166],
    lamp: [255, 220, 168],
    coats: [[84, 96, 112], [98, 92, 86], [76, 88, 84], [104, 100, 112]],
    focusCoat: [206, 92, 62],
    hair: [28, 26, 28],
    rim: [255, 236, 205],
    shoe: [78, 74, 72],
    sole: [30, 28, 28],
    real: [214, 196, 150],
    realEdge: [255, 240, 205],
    mimic: [150, 152, 154],
    haze: 0.7,
    colorFocus: true,
  },
};

/** ブラウザ内で実行する描画本体。戻り値は PNG の data URL。 */
function browserMain({ scene, pal, mode, dpr }) {
  const S = dpr;
  const W = scene.W;
  const H = scene.H;
  const F = scene.f;
  const HZ = scene.horizon;
  const CAM = scene.camH;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const mul = (a, k) => a.map((v) => clamp(v * k, 0, 255));
  const css = (c, al) => (al === undefined ? `rgb(${c.map(Math.round).join(',')})` : `rgba(${c.map(Math.round).join(',')},${al})`);
  const proj = (X, Y, Z) => [W / 2 + (F * X) / Z, HZ + (F * (CAM - Y)) / Z];
  const fogA = (z) => clamp((z - 2.2) / 9, 0, 1) * pal.haze;
  const fogC = (c, z) => mix(c, pal.fog, fogA(z));

  const make = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const main = make(W * S, H * S);
  const ctx = main.getContext('2d');
  const tmp = make(W * S, H * S);
  const tctx = tmp.getContext('2d');
  const tmp2 = make(W * S, H * S);
  const t2ctx = tmp2.getContext('2d');
  const base = () => ctx.setTransform(S, 0, 0, S, 0, 0);

  /** 点列を滑らかな閉曲線で結ぶ（辺の中点を通る二次ベジェ） */
  function smoothPath(c, pts) {
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]);
    c.beginPath();
    c.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    c.closePath();
  }

  /** 両端の半径が違う「カプセル」（テーパーの付いた棒）。手足・首に使う */
  function tube(c, a, b, ra, rb) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1e-6;
    const nx = -dy / L;
    const ny = dx / L;
    const ang = Math.atan2(dy, dx);
    c.beginPath();
    c.moveTo(a[0] + nx * ra, a[1] + ny * ra);
    c.lineTo(b[0] + nx * rb, b[1] + ny * rb);
    c.arc(b[0], b[1], rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
    c.lineTo(a[0] - nx * ra, a[1] - ny * ra);
    c.arc(a[0], a[1], ra, ang - Math.PI / 2, ang + Math.PI / 2, true);
    c.closePath();
    c.fill();
  }

  /** 二関節の IK（膝の向きは side で決める） */
  function ik(hip, tgt, L1, L2, side) {
    let dx = tgt[0] - hip[0];
    let dy = tgt[1] - hip[1];
    let d = Math.hypot(dx, dy);
    d = clamp(d, 0.05, L1 + L2 - 0.001);
    const base = Math.atan2(dy, dx);
    const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    return [hip[0] + L1 * Math.cos(base + side * a), hip[1] + L1 * Math.sin(base + side * a)];
  }

  /** 人の骨格（メートル単位、足元が原点、y は上向き）。h は身長 */
  function skeleton(p) {
    const k = p.h / 1.72;
    const ph = p.gait;
    const sw = Math.sin(ph);
    const sw2 = Math.sin(ph + Math.PI);
    const lift = (s) => 0.04 * Math.max(0, s);
    const hipL = [-0.085 * k, 0.9 * k];
    const hipR = [0.085 * k, 0.9 * k];
    // 歩幅は小さく（前後の動きは正面からは見えないので、横の揺れと片足の持ち上げだけで示す）
    const ankL = [-0.09 * k + 0.02 * sw, 0.06 + lift(sw)];
    const ankR = [0.09 * k + 0.02 * sw2, 0.06 + lift(sw2)];
    const kneeL = ik(hipL, ankL, 0.44 * k, 0.42 * k, -1);
    const kneeR = ik(hipR, ankR, 0.44 * k, 0.42 * k, -1);
    const shL = [-0.19 * k, 1.36 * k];
    const shR = [0.19 * k, 1.36 * k];
    const armSwL = 0.22 * sw2;
    const armSwR = 0.22 * sw;
    const elL = [shL[0] - 0.02 + 0.27 * k * Math.sin(-0.14 + armSwL), shL[1] - 0.27 * k * Math.cos(-0.14 + armSwL)];
    const elR = [shR[0] + 0.02 + 0.27 * k * Math.sin(0.14 + armSwR), shR[1] - 0.27 * k * Math.cos(0.14 + armSwR)];
    const wrL = [elL[0] + 0.22 * k * Math.sin(armSwL * 0.5 - 0.05), elL[1] - 0.22 * k * Math.cos(armSwL * 0.5 - 0.05)];
    const wrR = [elR[0] + 0.22 * k * Math.sin(armSwR * 0.5 + 0.05), elR[1] - 0.22 * k * Math.cos(armSwR * 0.5 + 0.05)];
    return { k, hipL, hipR, ankL, ankR, kneeL, kneeR, shL, shR, elL, elR, wrL, wrR };
  }

  /** 人の影絵（既定は不透明の黒）。c の座標はメートル */
  function silhouette(c, p, s, color = '#000') {
    const k = s.k;
    const fill = () => {
      c.fill();
    };
    c.fillStyle = color;
    // 胴（肩の丸み・くびれ・腰）
    const torso = [
      [-0.17 * k, 1.4 * k], [-0.06 * k, 1.5 * k], [0.06 * k, 1.5 * k], [0.17 * k, 1.4 * k],
      [0.205 * k, 1.25 * k], [0.165 * k, 1.05 * k], [0.19 * k, 0.9 * k], [0.12 * k, 0.84 * k],
      [-0.12 * k, 0.84 * k], [-0.19 * k, 0.9 * k], [-0.165 * k, 1.05 * k], [-0.205 * k, 1.25 * k],
    ];
    smoothPath(c, torso);
    fill();
    if (p.coat) {
      const coat = [
        [-0.18 * k, 1.1 * k], [-0.2 * k, 0.8 * k], [-0.23 * k, 0.5 * k], [-0.22 * k, 0.45 * k],
        [0.22 * k, 0.45 * k], [0.23 * k, 0.5 * k], [0.2 * k, 0.8 * k], [0.18 * k, 1.1 * k],
      ];
      smoothPath(c, coat);
      fill();
    }
    // 首と頭（頭は楕円。顔は描かない）
    tube(c, [0, 1.46 * k], [0, 1.57 * k], 0.05 * k, 0.045 * k);
    c.beginPath();
    c.ellipse(0, 1.63 * k, 0.088 * k, 0.112 * k, 0, 0, Math.PI * 2);
    fill();
    // 腕
    tube(c, s.shL, s.elL, 0.058 * k, 0.046 * k);
    tube(c, s.elL, s.wrL, 0.046 * k, 0.036 * k);
    tube(c, s.shR, s.elR, 0.058 * k, 0.046 * k);
    tube(c, s.elR, s.wrR, 0.046 * k, 0.036 * k);
    // 脚（コートが長いときは裾の下だけ見える）
    tube(c, s.hipL, s.kneeL, 0.075 * k, 0.055 * k);
    tube(c, s.kneeL, s.ankL, 0.055 * k, 0.04 * k);
    tube(c, s.hipR, s.kneeR, 0.075 * k, 0.055 * k);
    tube(c, s.kneeR, s.ankR, 0.055 * k, 0.04 * k);
    // 足先（床に着く小さな楕円。前へ少し出す）
    c.beginPath();
    c.ellipse(s.ankL[0] + 0.012 * k, 0.03 * k, 0.058 * k, 0.03 * k, 0, 0, Math.PI * 2);
    fill();
    c.beginPath();
    c.ellipse(s.ankR[0] + 0.012 * k, 0.03 * k, 0.058 * k, 0.03 * k, 0, 0, Math.PI * 2);
    fill();
  }

  /** 1 人分の描画（まず tmp に描き、霞・縁の光を重ねてから main へぼかして置く） */
  function drawPerson(p, focusZ, opts = {}) {
    const z = p.z;
    const kz = F / z;
    const [sx, sy] = opts.at ?? proj(p.x, 0, z);
    const scale = opts.kScale ?? kz;
    const s = skeleton(p);
    const isFocus = !!p.focus;
    let coatC = pal.coats[(parseInt(p.id.slice(1), 10) - 1) % pal.coats.length];
    if (isFocus && pal.colorFocus) coatC = pal.focusCoat;
    if (isFocus && !pal.colorFocus) coatC = pal.coats[0];
    if (!isFocus && pal.colorFocus) coatC = mix(coatC, [120, 120, 124], 0.35);
    const bodyC = p.coat ? coatC : mix(coatC, [120, 120, 124], 0.25);
    // 1) 影絵
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, tmp.width, tmp.height);
    tctx.setTransform(S * scale, 0, 0, -S * scale, S * sx, S * sy);
    silhouette(tctx, p, s);
    // 2) 明暗（光は左上から）
    tctx.fillStyle = (() => {
      const g = tctx.createLinearGradient(-0.22, 0, 0.22, 0);
      g.addColorStop(0, css(mul(bodyC, 1.3)));
      g.addColorStop(0.5, css(bodyC));
      g.addColorStop(1, css(mul(bodyC, 0.5)));
      return g;
    })();
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillRect(-1, -1, 2, 4);
    // 足元の接地の暗がり（胴の下ほど暗い）
    const gAO = tctx.createLinearGradient(0, 0, 0, 0.7);
    gAO.addColorStop(0, 'rgba(0,0,0,0.5)');
    gAO.addColorStop(1, 'rgba(0,0,0,0)');
    tctx.fillStyle = gAO;
    tctx.fillRect(-1, 0, 2, 0.7);
    // 胸の柔らかい面（丸み）
    const gC = tctx.createRadialGradient(-0.05, 1.22 * s.k, 0.01, -0.05, 1.22 * s.k, 0.22 * s.k);
    gC.addColorStop(0, 'rgba(255,255,255,0.16)');
    gC.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = gC;
    tctx.fillRect(-0.3, 0.5, 0.6, 1.3);
    // 髪（頭の上半分）
    tctx.fillStyle = css(pal.hair);
    tctx.beginPath();
    tctx.ellipse(0, 1.64 * s.k, 0.094 * s.k, 0.118 * s.k, 0, Math.PI * 1.02, Math.PI * 1.98);
    tctx.fill();
    // 3) 縁の光（左上の縁だけ）：影絵を右下にずらして欠けた所を縁にする
    t2ctx.setTransform(1, 0, 0, 1, 0, 0);
    t2ctx.clearRect(0, 0, tmp2.width, tmp2.height);
    t2ctx.setTransform(S * scale, 0, 0, -S * scale, S * sx, S * sy);
    t2ctx.setTransform(S * scale, 0, 0, -S * scale, S * sx, S * sy);
    silhouette(t2ctx, p, s, css(pal.rim, 0.8));
    t2ctx.globalCompositeOperation = 'destination-out';
    // 右下へ 0.014m・下へ 0.012m ずらした影絵で差し引く（上と左の縁だけ残る）
    t2ctx.translate(0.014, -0.012);
    silhouette(t2ctx, p, s, '#000');
    t2ctx.globalCompositeOperation = 'source-over';
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.globalCompositeOperation = 'source-over';
    tctx.drawImage(tmp2, 0, 0);
    // 4) 空気遠近（奥ほど霞の色へ）
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = css(pal.fog, fogA(z));
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    tctx.globalCompositeOperation = 'source-over';
    // 5) 焦点の外れ：距離に応じてぼかす（焦点の人は 0）
    const blur = opts.blur ?? clamp(Math.abs(z - focusZ) * 1.6, 0, 7);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = blur > 0.05 ? `blur(${(blur * S).toFixed(2)}px)` : 'none';
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  }

  /** 靴（上から見た形を床に置く。自分の足なのでぼかさない）。opts.at と opts.k は近景用 */
  function drawShoe(sh, opts = {}) {
    const [sx, sy] = opts.at ?? proj(sh.x, 0, sh.z);
    const k = opts.k ?? 300;
    // 上から見た靴：かかと（手前・下）は細く角があり、つま先（奥・上）は広く平らめに丸い
    const outline = [
      [-0.04, 0.0], [0.04, 0.0], [0.05, 0.05], [0.06, 0.12], [0.066, 0.18], [0.064, 0.23],
      [0.05, 0.27], [0.02, 0.285], [-0.02, 0.285], [-0.05, 0.27], [-0.064, 0.23], [-0.066, 0.18],
      [-0.06, 0.12], [-0.05, 0.05],
    ];
    const upper = outline.map(([x, y]) => [x * 0.86, 0.035 + y * 0.9]);
    // 足首の開口（かかと側の暗い楕円）
    const opening = [[-0.03, 0.03], [0.03, 0.03], [0.03, 0.075], [-0.03, 0.075]];
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, tmp.width, tmp.height);
    tctx.setTransform(S * k, 0, 0, -S * k, S * sx, S * sy);
    tctx.fillStyle = '#000';
    smoothPath(tctx, outline);
    tctx.fill();
    tctx.globalCompositeOperation = 'source-atop';
    // 靴底の帯（外周）
    tctx.fillStyle = css(pal.sole);
    tctx.fillRect(-0.2, -0.1, 0.4, 0.5);
    tctx.globalCompositeOperation = 'source-over';
    // 甲（内側）：光の当たる左上を明るく
    const g = tctx.createLinearGradient(-0.07, 0, 0.07, 0.2);
    g.addColorStop(0, css(mul(pal.shoe, 1.25)));
    g.addColorStop(0.6, css(pal.shoe));
    g.addColorStop(1, css(mul(pal.shoe, 0.6)));
    tctx.fillStyle = g;
    smoothPath(tctx, upper);
    tctx.fill();
    // つま先の丸みの面（明るい面）
    const gt = tctx.createRadialGradient(-0.02, 0.2, 0.005, 0, 0.2, 0.07);
    gt.addColorStop(0, 'rgba(255,255,255,0.22)');
    gt.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = gt;
    smoothPath(tctx, upper);
    tctx.fill();
    // 足首の開口（かかと側の暗い陰。これで靴の向きが読める）
    const gOp = tctx.createRadialGradient(0, 0.05, 0.005, 0, 0.05, 0.05);
    gOp.addColorStop(0, css(mul(pal.sole, 0.6), 1));
    gOp.addColorStop(1, css(pal.shoe, 1));
    tctx.fillStyle = gOp;
    tctx.beginPath();
    tctx.ellipse(0, 0.06, 0.042, 0.03, 0, 0, Math.PI * 2);
    tctx.fill();
    // 紐の曲線（中央の細い弧、甲の上だけ）
    tctx.strokeStyle = css(mul(pal.shoe, 0.5));
    tctx.lineWidth = 0.009;
    tctx.lineCap = 'round';
    for (const y of [0.14, 0.175, 0.21]) {
      tctx.beginPath();
      tctx.moveTo(-0.03, y);
      tctx.quadraticCurveTo(0, y + 0.01, 0.03, y);
      tctx.stroke();
    }
    // つま先の縫い目（甲とつま先の境）
    tctx.strokeStyle = css(mul(pal.shoe, 0.7));
    tctx.lineWidth = 0.007;
    tctx.beginPath();
    tctx.moveTo(-0.05, 0.245);
    tctx.quadraticCurveTo(0, 0.262, 0.05, 0.245);
    tctx.stroke();
    // 縁の光（左上の縁）
    t2ctx.setTransform(1, 0, 0, 1, 0, 0);
    t2ctx.clearRect(0, 0, tmp2.width, tmp2.height);
    t2ctx.setTransform(S * k, 0, 0, -S * k, S * sx, S * sy);
    t2ctx.fillStyle = css(pal.rim, 0.85);
    smoothPath(t2ctx, outline);
    t2ctx.fill();
    t2ctx.globalCompositeOperation = 'destination-out';
    t2ctx.setTransform(S * k, 0, 0, -S * k, S * sx, S * sy);
    t2ctx.translate(0.012, -0.01);
    smoothPath(t2ctx, outline);
    t2ctx.fill();
    t2ctx.globalCompositeOperation = 'source-over';
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.drawImage(tmp2, 0, 0);
    // 靴を主画面へ（ぼかさない）
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  }

  /** 床の物（本物は縁の光と接地の影がある。擬態物は平らで影が無い） */
  function drawItem(it) {
    const [sx, sy] = proj(it.x, 0, it.z);
    const k = F / it.z;
    const pw = 0.12;
    const ph = 0.085;
    const rr = [[-pw, -ph], [pw, -ph], [pw, ph], [-pw, ph]];
    ctx.save();
    ctx.setTransform(S * k, 0, 0, S * k * 0.55, S * sx, S * sy);
    if (it.kind === 'real') {
      // 接地の影
      const g = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 0.19);
      g.addColorStop(0, 'rgba(0,0,0,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0.015, -0.01, 0.18, 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(pal.real);
      smoothPath(ctx, rr.map(([x, y]) => [x * 0.9, y * 0.9]).concat([]));
      ctx.fill();
      ctx.strokeStyle = css(pal.realEdge, 0.9);
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      ctx.moveTo(-pw * 0.9, ph * 0.9);
      ctx.lineTo(pw * 0.9, ph * 0.9);
      ctx.stroke();
    } else {
      // 擬態物：床と似た明るさの平らな形。影も縁の光も無い
      ctx.fillStyle = css(pal.mimic, 0.82);
      smoothPath(ctx, rr.map(([x, y]) => [x * 0.95, y * 0.95]));
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- 近景（人と靴を大きく。比較用） ----
  if (mode === 'closeup') {
    base();
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, css(mul(pal.ceil, 0.6)));
    bg.addColorStop(1, css(pal.floor));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const focus = scene.people.find((p) => p.focus);
    // 左：焦点の人（ぼかし 0）。右：同じ形の別の人を焦点外（ぼかし 3px）
    drawPerson({ ...focus, z: scene.focusZ }, scene.focusZ, { at: [W * 0.3, H * 0.62], kScale: 330, blur: 0 });
    drawPerson({ ...focus, id: 'p4', focus: false, coat: 1, gait: 1.0, z: 9.0 }, scene.focusZ, { at: [W * 0.75, H * 0.62], kScale: 330, blur: 3 });
    // 下：自分の靴（近景）
    drawShoe({ x: 0, z: 0 }, { at: [W * 0.36, H * 0.93], k: 900 });
    drawShoe({ x: 0, z: 0 }, { at: [W * 0.64, H * 0.93], k: 900 });
    return main.toDataURL('image/png');
  }

  // ---- 背景 ----
  base();
  const ceilG = ctx.createLinearGradient(0, 0, 0, HZ);
  ceilG.addColorStop(0, css(mul(pal.ceil, 0.7)));
  ceilG.addColorStop(1, css(fogC(pal.ceil, 14)));
  ctx.fillStyle = ceilG;
  ctx.fillRect(0, 0, W, H);

  const far = scene.farZ;
  const near = 0.4;
  const C = scene.ceil;
  const WX = scene.wallX;
  // 左右の壁（奥ほど霞む。下の帯は幅木で一段暗い）
  for (const side of [-1, 1]) {
    const wc = fogC(pal.wall, 3);
    const a = proj(side * WX, C, near);
    const b = proj(side * WX, C, far);
    const pts = [proj(side * WX, C, near), proj(side * WX, 0, near), proj(side * WX, 0, far), proj(side * WX, C, far)];
    const g = ctx.createLinearGradient(side < 0 ? 0 : W, 0, side < 0 ? b[0] : b[0], 0);
    g.addColorStop(0, css(mul(pal.wall, 1.05)));
    g.addColorStop(1, css(fogC(pal.wall, far)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    pts.slice(1).forEach((p) => ctx.lineTo(...p));
    ctx.closePath();
    ctx.fill();
    // 幅木（下の帯）と、その上の縁の線
    const plinth = [proj(side * WX, 0.9, near), proj(side * WX, 0, near), proj(side * WX, 0, far), proj(side * WX, 0.9, far)];
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(...plinth[0]);
    plinth.slice(1).forEach((p) => ctx.lineTo(...p));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(pal.rim, 0.22);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(...proj(side * WX, 0.9, near));
    ctx.lineTo(...proj(side * WX, 0.9, far));
    ctx.stroke();
    void a;
    void b;
    void wc;
  }
  // 天井
  const ceilPts = [proj(-WX, C, near), proj(WX, C, near), proj(WX, C, far), proj(-WX, C, far)];
  ctx.fillStyle = ceilG;
  ctx.beginPath();
  ctx.moveTo(...ceilPts[0]);
  ceilPts.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fill();
  // 床（奥ほど霞、タイルの割り目は薄い線だけ）
  const floorPts = [proj(-WX, 0, near), proj(WX, 0, near), proj(WX, 0, far), proj(-WX, 0, far)];
  const fg = ctx.createLinearGradient(0, HZ, 0, H);
  fg.addColorStop(0, css(fogC(pal.floor, far)));
  fg.addColorStop(1, css(mul(pal.floor, 0.96)));
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(...floorPts[0]);
  floorPts.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(pal.rim, 0.06);
  ctx.lineWidth = 1;
  for (let z = 0.8; z <= far; z += 0.7) {
    ctx.beginPath();
    ctx.moveTo(...proj(-WX, 0, z));
    ctx.lineTo(...proj(WX, 0, z));
    ctx.stroke();
  }
  // 照明の映り込み（床に薄い楕円）
  for (const lz of scene.lamps) {
    const [x, y] = proj(0, 0, lz);
    const r = (F * 1.2) / lz;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.2);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, css(pal.lamp, 0.22));
    g.addColorStop(1, css(pal.lamp, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // 天井照明（発光の面。外側へにじむ光）
  for (const lz of scene.lamps) {
    const pts = [proj(-0.24, C, lz - 0.45), proj(0.24, C, lz - 0.45), proj(0.24, C, lz + 0.45), proj(-0.24, C, lz + 0.45)];
    const kk = F / lz;
    ctx.save();
    ctx.shadowColor = css(pal.lamp, 0.9);
    ctx.shadowBlur = clamp(26 * (kk / 200), 6, 40) * S;
    ctx.fillStyle = css(mix(pal.lamp, [255, 255, 255], 0.5));
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    pts.slice(1).forEach((p) => ctx.lineTo(...p));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 接地の影（人・靴）と、床の物
  for (const it of scene.items) drawItem(it);

  // 人（奥から手前へ）
  const people = [...scene.people].sort((a, b) => b.z - a.z);
  for (const p of people) {
    const [sx, sy] = proj(p.x, 0, p.z);
    const k = F / p.z;
    ctx.save();
    ctx.setTransform(S, 0, 0, S, 0, 0);
    // 影のグラデーションは移動後の座標（原点が足元）で作る
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.3 * k);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.translate(sx, sy);
    ctx.scale(1, 0.2);
    ctx.beginPath();
    ctx.arc(0, 0, 0.3 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawPerson(p, scene.focusZ);
  }

  // 自分の靴
  for (const sh of scene.shoes) drawShoe(sh);

  // 周辺減光（中央へ視線を寄せる）
  base();
  const vg = ctx.createRadialGradient(W / 2, H * 0.45, 140, W / 2, H * 0.45, 560);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  return main.toDataURL('image/png');
}

const variants = [
  { name: 'A-mono', pal: 'mono', mode: 'scene' },
  { name: 'A-color', pal: 'color', mode: 'scene' },
  { name: 'closeup-A', pal: 'mono', mode: 'closeup' },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const v of variants) {
      const page = await browser.newPage({ viewport: { width: scene.W, height: scene.H }, deviceScaleFactor: 1 });
      const dataUrl = await page.evaluate(browserMain, { scene, pal: PALETTES[v.pal], mode: v.mode, dpr: 2 });
      writeFileSync(path.join(OUT, `${v.name}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log('wrote', path.join(OUT, `${v.name}.png`));
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
