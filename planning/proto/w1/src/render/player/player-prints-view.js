// 自分の足跡を床に描く（state.prints。core/player-prints.js が作る）。'sole'＝靴底の跡（ヘリンボーンの溝を白く抜いたインク版）、'splat'＝ウンコを踏みつぶした跡（潰れた塊＋飛沫＋後ろへの引きずり）。
// 床の物なのでぼかさない。奥ほど縦に潰す。絵は靴底の輪郭（SOLE）を単位（幅 1）にして描き、大きさ（px）は呼び出し側が決める。古さ・薄れは level と経過時間で決まる。
import { CAMERA } from '../../core/constants.js';
import { createRng } from '../../core/rand.js';
import { GRAY } from '../shared/grays.js';
import { projectOnCourse } from '../people/people.js';

const INK = '#1a1a1a';
/** 靴底の跡の単位（幅 1）の実寸 [m]（靴底の長さ＝単位の 1.7 倍＝靴の長さ 0.27m） */
const SOLE_M = 0.16;
/** 踏みつぶしの単位の実寸 [m]（塊は靴 2 つ分より大きい）／踏んだ直後に靴の手前へ重ねて強調する時間 [s] */
const SPLAT_M = 0.45;
const BURST_SECONDS = 0.6;
/** 踏みつぶしが薄れきるまでの時間 [s] */
const SPLAT_FADE = 8;
/** 靴底の輪郭（単位：幅 1、長さ約 1.7。原点は中心、+x が外側の足の側）。折れ点を滑らかな曲線でつなぐ */
const SOLE = [
  [0.1, -0.84],
  [0.34, -0.78],
  [0.48, -0.58],
  [0.5, -0.25],
  [0.42, 0.08],
  [0.38, 0.32],
  [0.38, 0.62],
  [0.22, 0.84],
  [-0.12, 0.84],
  [-0.32, 0.62],
  [-0.32, 0.32],
  [-0.28, 0.08],
  [-0.42, -0.18],
  [-0.51, -0.48],
  [-0.42, -0.74],
  [-0.2, -0.84],
];

/** 決定的な乱数（足跡の位置 z から作る。描くたびに同じ飛沫になる） @param {number} seed @returns {() => number} */
function rngOf(seed) {
  return createRng(Math.floor(seed * 1000) | 0);
}

/** 折れ点の列を、隣の中点を通る二次曲線で閉じた滑らかな輪郭にする（パスを作るだけ） @param {CanvasRenderingContext2D} ctx @param {number[][]} pts */
function smoothClosed(ctx, pts) {
  const n = pts.length;
  /** @param {number[]} a @param {number[]} b */
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m = mid(pts[n - 1], pts[0]);
  ctx.beginPath();
  ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) {
    const e = mid(pts[i], pts[(i + 1) % n]);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]);
  }
  ctx.closePath();
}

/** 靴底の輪郭のパス（k 倍） @param {CanvasRenderingContext2D} ctx @param {number} k */
function solePath(ctx, k = 1) {
  smoothClosed(
    ctx,
    SOLE.map(([x, y]) => [x * k, y * k]),
  );
}

/**
 * 靴底の跡（インク版）。ベタの靴底に、つま先のヘリンボーン・土踏まず・踵の弧の溝を床の色で抜く。汚れが落ちる（level が低い）ほど、掠れの点が増える。
 * @param {CanvasRenderingContext2D} ctx 単位（幅 1）に変換済みの描画面
 * @param {number} level 1＝はっきり
 * @param {number} seed
 */
function paintSole(ctx, level, seed) {
  const r = rngOf(seed);
  ctx.fillStyle = INK;
  solePath(ctx);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = GRAY.floor;
  ctx.lineWidth = 0.05;
  ctx.lineCap = 'round';
  for (let y = -0.74; y < -0.04; y += 0.15) {
    ctx.beginPath();
    ctx.moveTo(-0.55, y + 0.12);
    ctx.lineTo(0, y);
    ctx.lineTo(0.55, y + 0.12);
    ctx.stroke();
  }
  for (let a = 0.12; a < 0.4; a += 0.095) {
    ctx.beginPath();
    ctx.arc(0.03, 0.44, a + 0.08, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
  }
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.12);
  ctx.lineTo(0.36, 0.12);
  ctx.stroke();
  ctx.fillStyle = GRAY.floor;
  ctx.globalAlpha = 0.6;
  const worn = 24 + (1 - level) * 120;
  for (let i = 0; i < worn; i++) {
    ctx.beginPath();
    ctx.arc((r() - 0.5) * 1.1, (r() - 0.5) * 1.7, 0.008 + r() * 0.03, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 踏みつぶした跡。後ろ（手前）へ薄れて伸びる引きずり → 潰れた塊（不規則な輪郭・濃淡）→ 靴底の輪郭が薄く透ける → 飛沫 → テカり。
 * @param {CanvasRenderingContext2D} ctx 単位（幅 1）に変換済みの描画面
 * @param {number} seed
 */
function paintSplat(ctx, seed) {
  const r = rngOf(seed);
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rr = 0.72 + r() * 0.34;
    pts.push([Math.cos(a) * 0.62 * rr * 1.1, Math.sin(a) * 0.82 * rr]);
  }
  const body = ctx.createRadialGradient(-0.1, -0.15, 0.05, 0, 0, 0.9);
  body.addColorStop(0, '#0d0d0d');
  body.addColorStop(0.7, '#2a2a2a');
  body.addColorStop(1, '#4a4a4a');
  ctx.fillStyle = body;
  smoothClosed(ctx, pts);
  ctx.fill();
  const tail = ctx.createLinearGradient(0, 0.3, 0, 1.9);
  tail.addColorStop(0, 'rgba(34,34,34,0)');
  tail.addColorStop(0.25, 'rgba(34,34,34,0.8)');
  tail.addColorStop(1, 'rgba(34,34,34,0)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-0.24, 0.3);
  ctx.quadraticCurveTo(-0.34 + r() * 0.1, 1.2, -0.1, 1.9);
  ctx.lineTo(0.08, 1.9);
  ctx.quadraticCurveTo(0.34, 1.2, 0.28, 0.3);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha *= 0.35;
  ctx.strokeStyle = '#8a8a8a';
  ctx.lineWidth = 0.035;
  solePath(ctx, 0.82);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#222';
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.78 + r() * 0.7;
    const sz = 0.015 + r() * 0.05;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * d * 0.8, Math.sin(a) * d, sz, sz * (0.8 + r() * 0.6), a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-0.18, -0.28, 0.12, 0.045, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 1 つの足跡を床の上の形で描く。床の透視と同じ縦の縮み（縦 / 横 = 床の縦の縮尺 ÷ 横の縮尺 × 1/dz）にする。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../core/types.js').PrintMark} p
 * @param {{ s: { sx: number, sy: number, scale: number } }} it
 * @param {number} grow 大きさの倍率
 */
function paintMark(ctx, p, it, grow = 1) {
  const splat = p.form === 'splat';
  const unit = CAMERA.lateralScale * (splat ? SPLAT_M : SOLE_M) * it.s.scale * grow;
  const squash = (CAMERA.floorScale / CAMERA.lateralScale) * it.s.scale;
  ctx.translate(it.s.sx, it.s.sy);
  ctx.scale(1, squash);
  ctx.rotate(p.side * 0.07);
  ctx.scale(unit * p.side, unit);
  if (splat) paintSplat(ctx, p.z);
  else paintSole(ctx, p.level, p.z * 7 + p.x);
}

/**
 * 足跡を、奥から手前の順に描く（手前ほど後。ウンコの跡の上、人・壁の下）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawPrints(ctx, state) {
  const items = [];
  for (const p of state.prints ?? []) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push({ p, it });
  }
  items.sort((a, b) => b.it.dz - a.it.dz);
  for (const { p, it } of items) {
    const age = Math.max(0, state.time - p.bornAt);
    ctx.save();
    ctx.globalAlpha = p.form === 'splat' ? 0.95 - 0.4 * Math.min(1, age / SPLAT_FADE) : 0.45 + 0.5 * p.level;
    paintMark(ctx, p, it);
    ctx.restore();
  }
}

/**
 * 踏んだ直後の踏みつぶしを、靴（つま先）の手前に重ねて描く。靴の下に隠れて「べちゃっ」が見えない問題への対応。
 * 最初の 0.12 秒で 0.8→1.35 倍に広がり、BURST_SECONDS かけて薄れる（画面は揺らさない）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawSplatBurst(ctx, state) {
  for (const p of state.prints ?? []) {
    const age = state.time - p.bornAt;
    if (p.form !== 'splat' || age < 0 || age >= BURST_SECONDS) continue;
    const it = projectOnCourse(state, p.z, p.x);
    if (!it) continue;
    const open = Math.min(1, age / 0.12);
    ctx.save();
    ctx.globalAlpha = 0.92 * Math.sqrt(1 - age / BURST_SECONDS);
    paintMark(ctx, p, it, 0.8 + 0.55 * (1 - (1 - open) * (1 - open)));
    ctx.restore();
  }
}
