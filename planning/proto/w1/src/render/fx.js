// 手応えの表示（拾った点数・踏んだ暗がり・減速中の黒い帯）。ゲーム域（画面の上の部分）に描く。白黒のみ。
// 状態を読むだけで、書き換えない。出来事の時刻は core/sim.js が player に記録する（-1 はまだ）。
import { SCREEN, SLOW, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

/** 拾った点数：足元の少し上に出し、上へ浮かびながら消える */
const PICK = Object.freeze({
  seconds: 0.8,
  rise: 40, // 消えるまでに上がる距離 [px]
  y: THUMB_ZONE_TOP - 70, // 出始めの高さ [px]（つま先の少し上）
  font: 'bold 24px sans-serif',
  outline: 5, // 黒い縁取りの太さ [px]
});
/** 踏んだ暗がり：ゲーム域の下端から、この高さ [px] にかけて黒くにじむ */
const STEP = Object.freeze({ seconds: 0.5, height: 120, maxAlpha: 0.6 });
/** 減速中の黒い帯：ゲーム域の左右の端の幅 [px] */
const SLOW_BAND_WIDTH = 6;

/**
 * 出来事から経過した割合を、残りの濃さ（1 → 0）にする。まだ起きていない・続く時間を過ぎたら 0。
 * @param {number} time 経過時間 [s]
 * @param {number} at 出来事の時刻 [s]（-1 はまだ）
 * @param {number} seconds 続く時間 [s]
 * @returns {number} 0〜1
 */
function fadeOf(time, at, seconds) {
  if (at < 0) return 0;
  const age = time - at;
  if (age < 0 || age >= seconds) return 0;
  return 1 - age / seconds;
}

/**
 * 拾った点数（白抜きの太字・黒い縁取り）。上へ浮かびながら薄くなる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
function drawPickPoints(ctx, state) {
  const { time, player } = state;
  const alpha = fadeOf(time, player.pickedAt, PICK.seconds);
  if (alpha <= 0) return;
  const rise = PICK.rise * ((time - player.pickedAt) / PICK.seconds);
  const x = SCREEN.width / 2;
  const y = PICK.y - rise;
  const text = `+${player.pickedPoints}`;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = PICK.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = PICK.outline;
  ctx.strokeStyle = GRAY.black;
  ctx.fillStyle = GRAY.white;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * 踏んだ暗がり（ゲーム域の下端が黒くにじむ。周辺減光のように）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
function drawStepShade(ctx, state) {
  const alpha = fadeOf(state.time, state.player.steppedAt, STEP.seconds);
  if (alpha <= 0) return;
  const bottom = THUMB_ZONE_TOP;
  const top = bottom - STEP.height;
  const shade = ctx.createLinearGradient(0, top, 0, bottom);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, GRAY.black);
  ctx.save();
  ctx.globalAlpha = alpha * STEP.maxAlpha;
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, SCREEN.width, STEP.height);
  ctx.restore();
}

/**
 * 減速中（time が slowUntil より前）だけ、ゲーム域の左右の端に黒い細い帯を描く。残りが少ないほど薄い。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
function drawSlowBands(ctx, state) {
  const { time, player } = state;
  if (time >= player.slowUntil) return;
  const alpha = Math.min(1, (player.slowUntil - time) / SLOW.seconds);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(0, 0, SLOW_BAND_WIDTH, THUMB_ZONE_TOP);
  ctx.fillRect(SCREEN.width - SLOW_BAND_WIDTH, 0, SLOW_BAND_WIDTH, THUMB_ZONE_TOP);
  ctx.restore();
}

/**
 * 拾った点数・踏んだ暗がり・減速の帯を描く。時刻に応じて、描く／描かないが切り替わる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawFx(ctx, state) {
  drawSlowBands(ctx, state);
  drawStepShade(ctx, state);
  drawPickPoints(ctx, state);
}
