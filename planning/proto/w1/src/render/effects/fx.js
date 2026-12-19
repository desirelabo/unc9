// 手応えの表示（踏んだ飛沫・拾った瞬間の宝石と線）。足元の周りだけに描き、画面全体は揺らさない。状態を読むだけで書き換えない。
import { SCREEN } from '../../core/constants.js';
import { footSpot } from '../player/toes.js';
import { GEM_BIG } from '../board/dot-art.js';
import { artDots, drawDotText, paintDots } from '../board/dot-paint.js';
import { UI_COLOR } from '../ui/ui-tokens.js';

/** 続く時間 [s] */
export const FX_SECONDS = Object.freeze({ splash: 0.7, rays: 0.4, pick: 0.8 });
const [DROPS, RAYS] = [9, 7];
const GEM = artDots(GEM_BIG);

/** 速く出て静かに止まる @param {number} p */
const easeOut = (p) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;

/** 出来事からの秒（まだ・終わったなら -1） @param {number} time @param {number} at @param {number} seconds */
export function ageWithin(time, at, seconds) {
  const age = time - at;
  return at >= 0 && age >= 0 && age < seconds ? age : -1;
}

/** 踏んだ飛沫：足元から扇形に散って薄れる @param {CanvasRenderingContext2D} ctx @param {number} age @param {number} y 足元 */
function drawSplash(ctx, age, y) {
  const r = 34 + easeOut(age / 0.5) * 34;
  ctx.save();
  ctx.globalAlpha = 1 - age / FX_SECONDS.splash;
  ctx.fillStyle = UI_COLOR.ink;
  for (let i = 0; i < DROPS; i++) {
    const a = -2.9 + i * 0.34;
    ctx.beginPath();
    ctx.arc(SCREEN.width / 2 + Math.cos(a) * r, y + 17 + Math.sin(a) * r * 0.8, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 拾った瞬間の短い線 @param {CanvasRenderingContext2D} ctx @param {number} age @param {number} y */
function drawRays(ctx, age, y) {
  if (age >= FX_SECONDS.rays) return;
  const r = 42 + easeOut(age / FX_SECONDS.rays) * 18;
  ctx.save();
  ctx.strokeStyle = UI_COLOR.paper;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < RAYS; i++) {
    const a = -2.8 + i * 0.42;
    const [cx, sy] = [Math.cos(a), Math.sin(a)];
    ctx.moveTo(SCREEN.width / 2 + cx * r, y + sy * r);
    ctx.lineTo(SCREEN.width / 2 + cx * (r + 9), y + sy * (r + 9));
  }
  ctx.stroke();
  ctx.restore();
}

/** 拾った宝石と点数が、上へ浮かんで薄れる @param {CanvasRenderingContext2D} ctx @param {number} age @param {number} y @param {number} points */
function drawPicked(ctx, age, y, points) {
  const p = age / FX_SECONDS.pick;
  const at = { y: y - 55 - easeOut(p) * 46, d: 1.5, halo: UI_COLOR.paper };
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - p) * 1.6);
  paintDots(ctx, GEM, { ...at, x: 188, align: 'right' });
  drawDotText(ctx, `+${points}`, { ...at, x: 196, align: 'left' });
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
export function drawFx(ctx, { time, player }) {
  const { y } = footSpot(player);
  const stepped = ageWithin(time, player.steppedAt, FX_SECONDS.splash);
  if (stepped >= 0) drawSplash(ctx, stepped, y);
  const picked = ageWithin(time, player.pickedAt, FX_SECONDS.pick);
  if (picked < 0) return;
  drawRays(ctx, picked, y);
  drawPicked(ctx, picked, y, player.pickedPoints);
}
