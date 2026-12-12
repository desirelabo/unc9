// 拾ったときの手応えのモック（3 枚）。白黒の試作の配色に合わせ、Canvas 2D で描いて PNG にする。
// 1: 拾った瞬間（床の輪・きらめき・周りを暗く・画面の縁の光・拾った物の絵が浮く）
// 2: HUD の所持欄へ飛ぶ途中（点数の数字が数え上がる）
// 3: ラウンド後の一覧（結果画面の白地に、拾った物の種類ごとの内訳）
// 使い方: NODE_PATH=$(npm root -g) node planning/mocks/src/pickup-mocks.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'pickup');
mkdirSync(OUT, { recursive: true });

// 描画は page.evaluate に渡すので、関数の中だけで完結させる（外の変数を使わない）
function drawAll(cfg) {
  const { W, H, GZ, HOR, S } = cfg;
  const TAU = Math.PI * 2;
  const FONT = "'IPAGothic', 'WenQuanYi Zen Hei', sans-serif";
  const TONE = { gem: '#a6a6a6', choco: '#4a4a4a', curry: '#5e5e5e', acorn: '#747474' };
  const NAME = { gem: '宝石', choco: 'チョコ', curry: 'カレー', acorn: 'どんぐり' };
  const PTS = { gem: 30, choco: 15, curry: 20, acorn: 10 };
  const KINDS = ['gem', 'choco', 'curry', 'acorn'];
  const proj = (x, dz) => ({ sx: 195 + (x * 95) / dz, sy: HOR + 448 / dz });

  function shape(ctx, k) {
    ctx.beginPath();
    if (k === 'gem') {
      ctx.moveTo(0, -6); ctx.lineTo(5, -2); ctx.lineTo(4, 4); ctx.lineTo(0, 6); ctx.lineTo(-4, 4); ctx.lineTo(-5, -2); ctx.closePath();
    } else if (k === 'choco') {
      ctx.roundRect(-6, -4, 12, 8, 2);
    } else if (k === 'curry') {
      ctx.ellipse(0, 1, 6, 4, 0, 0, TAU);
    } else {
      ctx.ellipse(0, 2, 4, 5, 0, 0, TAU);
      ctx.roundRect(-5, -5, 10, 3.5, 1.5);
    }
  }
  // 床の物の絵（item.js と同じ形。縦を 0.6 に潰す）。u は横の倍率、glow で自己発光を足す
  function icon(ctx, k, cx, cy, u, squash, glow = 0, alpha = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    if (glow) { ctx.shadowColor = 'rgba(255,255,255,0.95)'; ctx.shadowBlur = glow; }
    ctx.scale(u, u * squash);
    shape(ctx, k);
    ctx.fillStyle = TONE[k];
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = k === 'choco' ? '#8c8c8c' : '#e8e8e8';
    ctx.ellipse(-2, -2.5, 1.8, 1, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function star(ctx, x, y, r, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 6;
    const s = r * 0.2;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + s, y - s, x + r, y);
    ctx.quadraticCurveTo(x + s, y + s, x, y + r);
    ctx.quadraticCurveTo(x - s, y + s, x - r, y);
    ctx.quadraticCurveTo(x - s, y - s, x, y - r);
    ctx.fill();
    ctx.restore();
  }
  function outlined(ctx, text, x, y, font, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#111';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  // 床と壁と群衆（奥行きの手がかり）。focus は焦点距離 [m]。群衆はピントのずれでぼかす
  function scene(ctx, focus) {
    ctx.fillStyle = '#c4c4c4';
    ctx.fillRect(0, 0, W, HOR);
    ctx.fillStyle = '#f4f4f4';
    for (const d of [2.2, 3.6, 6, 11]) ctx.fillRect(195 - 60 / d, HOR - 240 / d, 120 / d, 6 / d);
    const L0 = proj(-2.7, 0.5), L1 = proj(-2.7, 40), R0 = proj(3.3, 0.5), R1 = proj(3.3, 40);
    const top = (x, d) => [proj(x, d).sx, HOR - 392 / d];
    const poly = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    poly([top(-2.7, 0.5), [L0.sx, L0.sy], [L1.sx, L1.sy], top(-2.7, 40)], '#b0b0b0');
    poly([top(3.3, 0.5), [R0.sx, R0.sy], [R1.sx, R1.sy], top(3.3, 40)], '#b0b0b0');
    poly([[L0.sx, L0.sy], [R0.sx, R0.sy], [R1.sx, R1.sy], [L1.sx, L1.sy]], '#d6d6d6');
    ctx.strokeStyle = '#bdbdbd';
    for (const d of [1.0, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22]) {
      const a = proj(-2.7, d), b = proj(3.3, d);
      ctx.lineWidth = Math.max(0.5, 2 / d);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    // 点字ブロック（左の壁沿い）
    poly([proj(-2.4, 0.5), proj(-2.1, 0.5), proj(-2.1, 40), proj(-2.4, 40)].map((p) => [p.sx, p.sy]), '#9a9a9a');
    // 群衆（遠いほど小さく、ピントから外れるほどぼける）
    const crowd = [[0.4, 9, '#8c8c8c'], [-1.1, 6.5, '#a0a0a0'], [1.6, 5.0, '#8c8c8c'], [-0.3, 3.4, '#a0a0a0'], [1.9, 2.9, '#8c8c8c'], [-1.9, 2.5, '#7a7a7a']];
    for (const [x, dz, col] of crowd) {
      const p = proj(x, dz);
      const w = 84 / dz, h = 330 / dz;
      const b = Math.min(12, Math.abs(1 / dz - 1 / focus) * 5);
      ctx.save();
      ctx.filter = `blur(${b.toFixed(1)}px)`;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(p.sx - w / 2, p.sy - h * 0.78, w, h * 0.78, 10 / dz); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy - h * 0.9, w * 0.2, h * 0.09, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 周りに落ちている物（擬態物。遠景なので形だけ）
    icon(ctx, 'choco', proj(0.9, 2.3).sx, proj(0.9, 2.3).sy, 4 / 2.3, 0.6, 0, 0.9);
    icon(ctx, 'choco', proj(-0.2, 4.5).sx, proj(-0.2, 4.5).sy, 4 / 4.5, 0.6, 0, 0.9);
  }
  function dim(ctx, cx, cy, a) {
    const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, 300);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, GZ);
  }
  function edgeLight(ctx, a) {
    const g = ctx.createRadialGradient(195, 300, 150, 195, 330, 480);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, `rgba(255,255,255,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, GZ);
  }
  // HUD の操作域（白地・上の黒線）。所持欄は 4 種類の枠。active は今の受け取り先、counts は拾った数
  function band(ctx, o) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, GZ, W, H - GZ);
    ctx.fillStyle = '#111';
    ctx.fillRect(0, GZ, W, 1.5);
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#111';
    ctx.fillText(`点数 ${o.points}`, 20, 676);
    KINDS.forEach((k, i) => {
      const x = 20 + i * 74, y = 690, w = 66, h = 62;
      const n = (o.counts && o.counts[k]) || 0;
      if (n > 0) {
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(x, y, w, h);
        icon(ctx, k, x + 33, y + 26, 2.4, 1, 0);
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#111';
        ctx.fillText(`×${n}`, x + w - 4, y + h - 5);
      } else {
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#8c8c8c';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        ctx.setLineDash([]);
      }
      if (o.active === k) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
      }
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#111';
      ctx.fillText(`${NAME[k]} ${PTS[k]}`, x + w / 2, y + h + 14);
    });
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6e6e6e';
    ctx.fillText('なぞる＝足を動かす／リング＝ピント', 20, H - 20);
  }

  // 1: 拾った瞬間（拾ってから約 0.1 秒）
  function pickMoment(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    const dz = 1.15; // 近距離（窓や欠けが読める大きさ）で拾った
    const f = proj(0.0, dz);
    const cx = f.sx, cy = f.sy;
    const p = 0.13; // 拾ってからの割合（0.8 秒のうち約 0.1 秒）
    scene(ctx, 1.15);
    dim(ctx, cx, cy, 0.5 - p * 0.5);
    // 床の輪（透視で平たい楕円が広がる）
    const rx = 30 + 70 * p;
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3 * (1 - p) + 1;
    ctx.globalAlpha = 0.9 * (1 - p) + 0.1;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * 0.6, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    // 拾った物の絵（自己発光・わずかに浮いて、少し大きくなる）
    icon(ctx, 'gem', cx, cy - 6 - p * 20, 4.6 * (1 + p * 0.3), 0.6, 18, 1);
    // きらめき
    star(ctx, cx - 44, cy - 40, 9, 0.95);
    star(ctx, cx + 52, cy - 56, 12, 0.9);
    star(ctx, cx + 30, cy + 8, 5, 0.85);
    star(ctx, cx - 66, cy + 2, 6, 0.7);
    star(ctx, cx + 4, cy - 84, 7, 0.6);
    // 画面の縁の光（画面は揺らさない）
    edgeLight(ctx, 0.35);
    // +N（白抜き・黒い縁取り。上へ少し浮く）
    outlined(ctx, '+30', cx, 548 - p * 40, 'bold 26px ' + FONT, 1 - p * 0.4);
    band(ctx, { points: 30, counts: { gem: 1 }, active: 'gem' });
  }

  // 2: HUD の所持欄へ飛ぶ途中（飛び始めてから約 0.35 秒）
  function flyToHud(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    const dz = 1.15;
    const f = proj(0.0, dz);
    scene(ctx, 1.15);
    dim(ctx, f.sx, f.sy, 0.12);
    const P0 = [f.sx, f.sy - 6], C = [78, 440], P1 = [53, 721];
    const at = (t) => [
      (1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * C[0] + t * t * P1[0],
      (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * C[1] + t * t * P1[1],
    ];
    const t = 0.5;
    // 残像（後ろほど薄く小さい）
    [0.3, 0.2, 0.1].forEach((dt, i) => {
      const [x, y] = at(t - dt);
      icon(ctx, 'gem', x, y, (4.6 * (1 - dt)) * (1 - i * 0.05), 0.6, 0, 0.25 - i * 0.07);
    });
    const [x, y] = at(t);
    icon(ctx, 'gem', x, y, 4.6 * (1 - 0.5 * t), 0.6 + 0.4 * (1 - t), 18, 1);
    // 行き先の枠（近づくと光が強くなる）
    ctx.save();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.5 + 0.5 * t;
    ctx.strokeRect(20 - 5, 690 - 5, 66 + 10, 62 + 10);
    ctx.restore();
    band(ctx, { points: 38, counts: {}, active: 'gem' });
    // 数字は 30 → 45 へ数え上がる途中（HUD の数字を少し大きく）
    ctx.save();
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(16, 662, 120, 22);
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#111';
    ctx.fillText('点数 38', 20, 678);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#6e6e6e';
    ctx.fillText('→ 45', 84, 678);
    ctx.restore();
  }

  // 3: ラウンド後の一覧（結果画面の白地。下の操作域は残る）
  function roundResult(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, GZ);
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '22px sans-serif';
    ctx.fillText('点数 75', 195, 150);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('追いついた', 195, 222);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#6e6e6e';
    ctx.fillText('拾った物', 195, 296);
    const rows = [
      ['gem', 1, 'いま拾った'],
      ['curry', 1, ''],
      ['choco', 1, ''],
      ['acorn', 1, ''],
    ];
    rows.forEach(([k, n, tag], i) => {
      const y = 330 + i * 44;
      if (tag) {
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(40, y - 20, 310, 40);
      }
      icon(ctx, k, 72, y, 2.6, 1, 0);
      ctx.textAlign = 'left';
      ctx.font = '18px sans-serif';
      ctx.fillStyle = '#111';
      ctx.fillText(NAME[k], 100, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#6e6e6e';
      ctx.font = '16px sans-serif';
      ctx.fillText(`×${n}`, 230, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#111';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`${PTS[k] * n}`, 330, y);
      if (tag) {
        ctx.textAlign = 'left';
        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#111';
        ctx.fillText(tag, 100, y + 13);
      }
    });
    ctx.fillStyle = '#111';
    ctx.fillRect(40, 508, 310, 1.5);
    ctx.textAlign = 'right';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('合計 75', 350, 536);
    ctx.textAlign = 'center';
    ctx.font = '20px sans-serif';
    ctx.fillText('タップでもう一度', 195, 590);
    // 下の操作域（所持欄はラウンド内の数をそのまま残す）
    band(ctx, { points: 75, counts: { gem: 1, curry: 1, choco: 1, acorn: 1 }, active: null });
  }

  pickMoment(document.getElementById('m1'));
  flyToHud(document.getElementById('m2'));
  roundResult(document.getElementById('m3'));
}

const CFG = { W: 390, H: 844, GZ: 633, HOR: 185, S: 2 };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
await page.setContent(
  `<!doctype html><body style="margin:0;background:#fff">` +
    [1, 2, 3].map((i) => `<canvas id="m${i}" width="${CFG.W * CFG.S}" height="${CFG.H * CFG.S}"></canvas>`).join('') +
    `</body>`,
);
await page.evaluate(drawAll, CFG);
const names = { m1: 'pickup-moment.png', m2: 'fly-to-hud.png', m3: 'round-result.png' };
for (const [id, file] of Object.entries(names)) {
  const url = await page.$eval(`#${id}`, (c) => c.toDataURL('image/png'));
  writeFileSync(join(OUT, file), Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', join(OUT, file));
}
await browser.close();
