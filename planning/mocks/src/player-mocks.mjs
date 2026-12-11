// 自分（一人称の足元）の図柄の案 5 種を Canvas 2D で描いて PNG にする（W1 の図柄検討）。
// 射影は試作の実値に合わせる：地平線 185px、床の縮尺 448（z=1m で y=633）、横の縮尺 95。
// 白黒基調。床は明るい灰色、道の両側は濃い灰色。足元の踏む範囲（薄い楕円）は step-zone.js と同じ式。
// 出力: planning/mocks/player/P1.png〜P5.png, P5b.png（歩行の足 B）, sheet.png（一覧）, sheet-position.png（足元の位置の比較）
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/player-mocks.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'player');
mkdirSync(OUT, { recursive: true });

/** ブラウザの中で動く描画（自己完結。Node 側の変数を使わない） */
function drawAll() {
  const W = 390, H = 422, OY = 422; // 画面の下半分（y 422〜844）
  const HY = 185, FS = 448, LS = 95, WALL = 2.4, CX = 195, GAP = 44, SHOE_S = 1.0;
  const FONT = "'IPAGothic','WenQuanYi Zen Hei',sans-serif";
  const C = { floor: '#dedede', floorLine: '#c2c2c2', wall: '#3a3a3a', wallEdge: '#9a9a9a', self: '#4a4a4a', hi: '#8f8f8f', sole: '#1e1e1e', pant: '#2e2e2e', dark: '#111111', hand: '#9b9b9b' };
  const zAt = (y) => FS / (y - HY);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

  /** 床・道の両側の壁・床の線・落とし物（画面座標で描く。ctx は setTransform 済み） */
  function scene(ctx) {
    ctx.fillStyle = C.floor; ctx.fillRect(0, OY, W, H);
    ctx.strokeStyle = C.floorLine; ctx.lineWidth = 1;
    for (const z of [0.68, 0.8, 1, 1.25, 1.6, 2, 2.6, 3.4, 4.5, 6, 8, 11, 15, 22]) {
      const y = HY + FS / z; if (y < OY) continue;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (const X of [-1.2, -0.6, 0, 0.6, 1.2]) {
      ctx.beginPath(); ctx.moveTo(CX + LS * X / 0.68, HY + FS / 0.68); ctx.lineTo(CX + LS * X / 30, HY + FS / 30); ctx.stroke();
    }
    const zs = []; for (let i = 0; i <= 60; i++) zs.push(0.6 * Math.pow(60, i / 60));
    for (const side of [-1, 1]) {
      const edge = () => { ctx.beginPath(); zs.forEach((z, i) => { const x = CX + side * LS * WALL / z, y = HY + FS / z; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); };
      edge();
      ctx.lineTo(side < 0 ? -400 : 800, HY); ctx.lineTo(side < 0 ? -400 : 800, 1400); ctx.closePath();
      ctx.fillStyle = C.wall; ctx.fill();
      edge(); ctx.strokeStyle = C.wallEdge; ctx.lineWidth = 2; ctx.stroke();
    }
    // 落とし物（踏む・よける対象の見え方を見るための目印）
    const dx = CX + LS * 0.9 / 1.5, dy = HY + FS / 1.5;
    ctx.fillStyle = '#555555'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(dx - 13, dy - 7, 26, 14); ctx.fill(); ctx.stroke();
  }

  /** 踏む範囲の薄い楕円（step-zone.js と同じ式：半径 0.25m を 1m の床の縮尺で、縦を 0.6 に潰す） */
  function stepZone(ctx, Y) {
    const rx = LS * 0.25 / zAt(Y), ry = rx * 0.6;
    ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = C.dark; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(CX, Y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  /** 靴（上から見た形。つま先は奥＝画面の上）。紐・ロゴ・意匠は描かない */
  function shoePath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-20, 40);
    ctx.bezierCurveTo(-23, 0, -25, -26, -12, -38);
    ctx.quadraticCurveTo(0, -48, 12, -38);
    ctx.bezierCurveTo(25, -26, 23, 0, 20, 40);
    ctx.quadraticCurveTo(0, 47, -20, 40);
    ctx.closePath();
  }
  function shoe(ctx, cx, y, s, o = {}) {
    ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
    shoePath(ctx);
    if (o.shadow) { ctx.fillStyle = o.shadow; ctx.fill(); ctx.restore(); return; }
    ctx.fillStyle = C.self; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 / s; ctx.stroke();
    if (o.detail) {
      ctx.strokeStyle = C.sole; ctx.lineWidth = 2 / s;           // 甲の折れ目
      ctx.beginPath(); ctx.moveTo(-15, -4); ctx.quadraticCurveTo(0, -14, 15, -4); ctx.stroke();
      ctx.fillStyle = C.hi; ctx.beginPath(); ctx.ellipse(-4, -31, 6, 3.5, -0.2, 0, Math.PI * 2); ctx.fill(); // つま先の反射
      ctx.strokeStyle = C.sole; ctx.lineWidth = 3 / s;           // 底の縁
      ctx.beginPath(); ctx.moveTo(-17, 37); ctx.quadraticCurveTo(0, 44, 17, 37); ctx.stroke();
    }
    ctx.restore();
  }
  function label(ctx, text) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = C.dark; ctx.font = `bold 13px ${FONT}`; ctx.textBaseline = 'middle';
    ctx.fillText(text, 8, 11); ctx.restore();
  }
  const begin = (ctx) => { ctx.setTransform(1, 0, 0, 1, 0, -OY); };

  // ---- P1 見下ろした靴先（足元のみ、ぼかし 3px）----
  function p1(ctx, Y) {
    begin(ctx); scene(ctx); stepZone(ctx, Y);
    ctx.filter = 'blur(1.2px)';
    shoe(ctx, CX - GAP, Y, SHOE_S, { detail: true });
    shoe(ctx, CX + GAP, Y, SHOE_S, { detail: true });
    ctx.filter = 'none';
  }
  // ---- P2 足元＋脛（ズボンの裾から上へ、画面上端で切れる）----
  function p2(ctx, Y) {
    begin(ctx); scene(ctx); stepZone(ctx, Y);
    ctx.filter = 'blur(1.2px)';
    for (const cx of [CX - GAP, CX + GAP]) {
      ctx.fillStyle = C.pant;
      ctx.beginPath();
      ctx.moveTo(cx - 16, Y - 36); ctx.lineTo(cx - 14, OY); ctx.lineTo(cx + 14, OY); ctx.lineTo(cx + 16, Y - 36); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4d4d4d'; ctx.lineWidth = 2;   // 折り目の光
      ctx.beginPath(); ctx.moveTo(cx + 2, Y - 36); ctx.lineTo(cx + 1, OY); ctx.stroke();
    }
    shoe(ctx, CX - GAP, Y, SHOE_S, { detail: true });
    shoe(ctx, CX + GAP, Y, SHOE_S, { detail: true });
    ctx.filter = 'none';
  }
  // ---- P3 手にしたカメラ（レンズの焦点目盛り。足は見えない）----
  function p3(ctx, Y) {
    begin(ctx); scene(ctx); stepZone(ctx, Y);
    ctx.filter = 'blur(1.2px)';
    // 両手（側面のだいたいの形）
    for (const x of [CX - 92, CX + 92]) {
      ctx.fillStyle = C.hand; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, 806, 30, 44, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // 本体
    ctx.fillStyle = '#222222'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(CX - 84, 748, 168, 110); ctx.fill(); ctx.stroke();
    // レンズ（外枠・ガラス・反射）
    ctx.beginPath(); ctx.arc(CX, 800, 40, 0, Math.PI * 2); ctx.fillStyle = '#111111'; ctx.fill();
    ctx.strokeStyle = '#bbbbbb'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, 800, 28, 0, Math.PI * 2); ctx.fillStyle = '#3c3c3c'; ctx.fill();
    ctx.beginPath(); ctx.arc(CX - 9, 791, 6, 0, Math.PI * 2); ctx.fillStyle = '#9a9a9a'; ctx.fill();
    // 焦点の目盛り（外の弧に刻み。ピントの位置を指す白い印）
    ctx.strokeStyle = '#dddddd'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(CX, 800, 56, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    for (let i = 0; i <= 4; i++) {
      const a = Math.PI * (1.1 + 0.8 * i / 4);
      ctx.beginPath(); ctx.moveTo(CX + 50 * Math.cos(a), 800 + 50 * Math.sin(a)); ctx.lineTo(CX + 60 * Math.cos(a), 800 + 60 * Math.sin(a)); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    const pa = Math.PI * 1.55; // 指している位置（今のピント）
    ctx.beginPath(); ctx.arc(CX + 56 * Math.cos(pa), 800 + 56 * Math.sin(pa), 4, 0, Math.PI * 2); ctx.fill();
    ctx.filter = 'none';
  }
  // ---- P4 床に落ちる自分の影（体は描かず、影だけ。奥から手前へ伸びる）----
  function p4(ctx, Y) {
    begin(ctx); scene(ctx); stepZone(ctx, Y);
    ctx.filter = 'blur(3px)';
    for (const cx of [CX - GAP, CX + GAP]) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.moveTo(cx - 17, Y - 10); ctx.lineTo(cx - 21, H + OY + 4); ctx.lineTo(cx + 21, H + OY + 4); ctx.lineTo(cx + 17, Y - 10); ctx.closePath(); ctx.fill();
      shoe(ctx, cx, Y + 6, SHOE_S * 1.08, { shadow: 'rgba(0,0,0,0.42)' });
    }
    ctx.filter = 'none';
  }
  // ---- P5 歩行の足（A: 左が前、B: 右が前。前の足は地面、後ろの足は少し浮いて奥）----
  function p5(ctx, Y, leadLeft) {
    begin(ctx); scene(ctx);
    const leadX = leadLeft ? CX - GAP : CX + GAP, trailX = leadLeft ? CX + GAP : CX - GAP;
    stepZone(ctx, Y);
    ctx.filter = 'blur(1.2px)';
    // 後ろの足：浮いているので影は小さく、足は少し上（奥）
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(trailX, Y + 2, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.85; shoe(ctx, trailX, Y - 30, SHOE_S * 0.9, {}); ctx.globalAlpha = 1;
    // 前の足：地面に着いていて、手前（下）
    shoe(ctx, leadX, Y + 8, SHOE_S * 1.04, { detail: true });
    ctx.filter = 'none';
    // 動きの線（後ろの足の下）
    ctx.strokeStyle = 'rgba(17,17,17,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(trailX - 26, Y + 6); ctx.lineTo(trailX - 34, Y + 14); ctx.moveTo(trailX + 26, Y + 6); ctx.lineTo(trailX + 34, Y + 14); ctx.stroke();
  }

  const painters = {
    P1: (c, Y) => p1(c, Y),
    P2: (c, Y) => p2(c, Y),
    P3: (c, Y) => p3(c, Y),
    P4: (c, Y) => p4(c, Y),
    P5: (c, Y) => p5(c, Y, true),
    P5b: (c, Y) => p5(c, Y, false),
  };
  const NAMES = {
    P1: 'P1 見下ろした靴先', P2: 'P2 足元＋脛', P3: 'P3 手にしたカメラ', P4: 'P4 床に落ちる影',
    P5: 'P5 歩行の足（A: 左が前）', P5b: 'P5b 歩行の足（B: 右が前）',
  };

  /** 1 枚（足元の y を指定、ラベルは任意） */
  function panel(key, Y, withLabel) {
    const c = mk(); const ctx = c.getContext('2d');
    painters[key](ctx, Y);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (withLabel) label(ctx, NAMES[key]);
    return c;
  }
  const res = {};
  // 単体（足元 y=700＝画面下から 144px）
  for (const k of Object.keys(painters)) res[k] = panel(k, 700, true).toDataURL('image/png');

  // 一覧 sheet（3 列 × 2 段）
  const cells = ['P1', 'P2', 'P3', 'P4', 'P5', 'P5b'];
  const sheet = (items, cols, cellW, cellH, title) => {
    const rows = Math.ceil(items.length / cols), pad = 12, head = 34;
    const s = document.createElement('canvas');
    s.width = cols * (cellW + pad) + pad; s.height = head + rows * (cellH + pad) + pad;
    const g = s.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s.width, s.height);
    g.fillStyle = C.dark; g.font = `bold 16px ${FONT}`; g.textBaseline = 'middle'; g.fillText(title, pad, 17);
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (cellW + pad), y = head + Math.floor(i / cols) * (cellH + pad);
      g.drawImage(it, x, y, cellW, cellH);
      g.strokeStyle = '#999999'; g.lineWidth = 1; g.strokeRect(x - 0.5, y - 0.5, cellW + 1, cellH + 1);
    });
    return s.toDataURL('image/png');
  };
  res.sheet = sheet(cells.map((k) => panel(k, 700, true)), 3, W, H, 'W1 自分の図柄 案 P1〜P5（足元 y=700、画面下から 144px、下半分の切り出し）');

  // 位置の比較（足元 y=644 と 764 の 2 つ。画面下から 200px と 80px）
  const rowsKeys = ['P1', 'P2', 'P3', 'P4', 'P5'];
  const small = [];
  for (const k of rowsKeys) for (const Y of [644, 764]) small.push(panel(k, Y, true));
  const scale = 0.6, sw = Math.round(W * scale), sh = Math.round(H * scale);
  const sc = document.createElement('canvas'); sc.width = 2 * (sw + 12) + 12; sc.height = 34 + rowsKeys.length * (sh + 12) + 12;
  const sg = sc.getContext('2d'); sg.fillStyle = '#ffffff'; sg.fillRect(0, 0, sc.width, sc.height);
  sg.fillStyle = C.dark; sg.font = `bold 16px ${FONT}`; sg.textBaseline = 'middle';
  sg.fillText('足元の位置：左 y=644（下から 200px）、右 y=764（下から 80px）', 12, 17);
  small.forEach((p, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 12 + col * (sw + 12), y = 34 + row * (sh + 12);
    sg.drawImage(p, x, y, sw, sh); sg.strokeStyle = '#999999'; sg.strokeRect(x - 0.5, y - 0.5, sw + 1, sh + 1);
  });
  res.position = sc.toDataURL('image/png');
  return res;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0"></body></html>');
  const out = await page.evaluate(drawAll);
  const files = { P1: 'P1.png', P2: 'P2.png', P3: 'P3.png', P4: 'P4.png', P5: 'P5.png', P5b: 'P5b.png', sheet: 'sheet.png', position: 'sheet-position.png' };
  for (const [key, name] of Object.entries(files)) {
    writeFileSync(join(OUT, name), Buffer.from(out[key].split(',')[1], 'base64'));
    console.log('wrote', join(OUT, name));
  }
} finally {
  await browser.close();
}
