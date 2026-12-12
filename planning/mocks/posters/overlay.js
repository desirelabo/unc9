// 見本の描画（ブラウザ側）。mode=overlay はゲームの今の画面（base-frame.png）の右の壁に、ポスターを透視で貼る。
// mode=flat はポスター単体の絵。ゲームのコードは読むだけで変えない（import で関数を借りる）。
import { toCamera, wallsAt } from '/game/src/core/course.js';
import { project } from '/game/src/core/perspective.js';
import { STRAIGHT_COURSE, PERSON_BODY } from '/game/src/core/constants.js';
import { blurForDepth } from '/game/src/core/focus.js';
import { CONCEPTS, composeTo, frame } from './posters.js';

const params = new URLSearchParams(location.search);
const id = params.get('concept');
const mode = params.get('mode') ?? 'overlay';
const concept = CONCEPTS[id];

// 仮定：焦点は 3.6m（ゲームの実際の焦点は未確認）。目は原点（初期位置 x=0, s=0）
const FOCUS = 3.6;
const EYE = { s: 0, x: 0 };
const PX_PER_M_AT_1M = PERSON_BODY.height / 1.7; // 人の背丈 1.7m の画面の縮尺（wall-signs と同じ）
const W_M = 1.2; // 紙の幅（壁に沿う長さ）
const H_BOT = 0.6;
const H_TOP = 2.4;
const TW = 300; // 紙の素材の大きさ（px。描くのは BIG の大きさで描いてから縮める）
const TH = 450;
const BIG_W = 600; // 紙の座標（posters.js の字の大きさはこの座標で決まる）
const BIG_H = 900;
const COLS = 80; // 縦に切る数（列ごとに affine で貼る。透視の近似）
const POSTER_CENTERS = [3.6, 13]; // 壁の中心の弧長 [m]（近い紙と遠い紙）

function screenPt(s, h) {
  const x = wallsAt(STRAIGHT_COURSE, s).right;
  const c = toCamera(STRAIGHT_COURSE, EYE, s, x);
  const p = project(c.x, c.dz);
  return { sx: p.sx, sy: p.sy - ((h * PERSON_BODY.height) / 1.7) * p.scale, dz: c.dz };
}

/** 素材を画面の四角形（左上・右上・左下の 3 点）に貼る。列ごとに affine */
function drawPaper(ctx, tex, sc) {
  const sFar = sc + W_M / 2; // u=0 は奥（左側の画面端）
  for (let i = 0; i < COLS; i++) {
    const u0 = (i * TW) / COLS;
    const u1 = ((i + 1) * TW) / COLS;
    const w = u1 - u0;
    const s0 = sFar - (u0 / TW) * W_M;
    const s1 = sFar - (u1 / TW) * W_M;
    const TL = screenPt(s0, H_TOP);
    const TR = screenPt(s1, H_TOP);
    const BL = screenPt(s0, H_BOT);
    const a = (TR.sx - TL.sx) / w;
    const b = (TR.sy - TL.sy) / w;
    const c = (BL.sx - TL.sx) / TH;
    const d = (BL.sy - TL.sy) / TH;
    ctx.save();
    ctx.setTransform(2 * a, 2 * b, 2 * c, 2 * d, 2 * TL.sx, 2 * TL.sy);
    ctx.drawImage(tex, u0, 0, w + 0.6, TH, 0, 0, w + 0.6, TH);
    ctx.restore();
  }
  // 紙の縁（右下の点は s1 の末端）
  const pts = [screenPt(sFar, H_TOP), screenPt(sFar - W_M, H_TOP), screenPt(sFar - W_M, H_BOT), screenPt(sFar, H_BOT)];
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
  ctx.closePath();
  ctx.strokeStyle = '#303030';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

/** 1 枚の紙の素材を作る。紙は BIG の座標で描き、TW×TH に縮めて素材にする。層のぼかしは画面 px から紙の px に直す */
function makeTexture(sc) {
  const top = screenPt(sc, H_TOP);
  const bot = screenPt(sc, H_BOT);
  const screenH = bot.sy - top.sy; // 紙の画面上の高さ（logical px）
  const dz = top.dz;
  const toPaper = (px) => (px * BIG_H) / screenH;
  const big = document.createElement('canvas');
  big.width = BIG_W;
  big.height = BIG_H;
  const blurs = concept.layers.map((layer) => {
    if (layer.blur === 'game') return toPaper(blurForDepth(dz, FOCUS, 5));
    if (layer.blur === 'poster') return toPaper(blurForDepth(dz, FOCUS, 14));
    return 0;
  });
  composeTo(big.getContext('2d'), id, BIG_W, BIG_H, blurs);
  const tex = document.createElement('canvas');
  tex.width = TW;
  tex.height = TH;
  tex.getContext('2d').drawImage(big, 0, 0, TW, TH);
  return { tex, blurs: blurs.map((b) => b * (TH / BIG_H)), dz, screenH };
}

async function run() {
  if (!concept) throw new Error(`unknown concept ${id}`);
  if (mode === 'flat') {
    const panels = id === 'D' ? 2 : 1;
    const W = BIG_W;
    const H = BIG_H;
    const cv = document.createElement('canvas');
    cv.width = W * panels;
    cv.height = H;
    const ctx = cv.getContext('2d');
    for (let p = 0; p < panels; p++) {
      // D の右の紙は、ぼけた状態（近くの層を 6px ぼかす）。左の紙は焦点が合った状態
      const blurs = concept.layers.map((layer) => (layer.blur && p === 1 ? 6 : 0));
      composeTo(ctx, id, W, H, blurs, p * W);
      frame(ctx, W, H, p * W);
    }
    window.__result = cv.toDataURL('image/png');
    return;
  }
  const img = new Image();
  img.src = '/mock/base-frame.png';
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = 780; // 390×844 の 2 倍
  cv.height = 1688;
  const ctx = cv.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.drawImage(img, 0, 0, 390, 844);
  const info = [];
  for (const sc of POSTER_CENTERS) {
    const { tex, dz, screenH, blurs } = makeTexture(sc);
    info.push({ sc, dz: Number(dz.toFixed(2)), screenH: Number(screenH.toFixed(1)), blurs: blurs.map((b) => Number(b.toFixed(2))) });
    drawPaper(ctx, tex, sc);
  }
  window.__info = info;
  window.__result = cv.toDataURL('image/png');
}

run().catch((e) => {
  window.__error = String(e && e.stack ? e.stack : e);
});
