// 操作域（画面の下 1/4）の右寄りに描く、レンズのピントリングを横から見た姿。白黒のみ。
// 溝の位置は −ln(焦点) × ringPxPerEfold を溝の間隔で割った余りでずれるので、
// 指で下へ動かして焦点が近くなると、溝も指と同じ向きに流れる。
import { FOCUS, SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

/** リングの形 [px]：左端・幅・角の丸み・上下の範囲（操作域の余白 24px を残す）・溝の間隔・上下の端で溝が薄くなる幅 */
export const RING = Object.freeze({
  left: 330,
  width: 44,
  radius: 14,
  top: THUMB_ZONE_TOP + 24,
  bottom: SCREEN.height - 24,
  spacing: 7,
  fade: 24,
});

/** 目盛り（1・2・4・8m）。線はリングの左側に短く、文字はその左 */
const TICKS = Object.freeze([1, 2, 4, 8]);
const TICK = Object.freeze({ lineFrom: 12, lineTo: 4, textRight: 16, minGap: 8 });

/**
 * 焦点距離を高さへ変換する。距離の対数に比例し、FOCUS.min が下端、FOCUS.max が上端。
 * @param {number} focus [m]
 * @returns {number} y [px]
 */
export function focusY(focus) {
  const f = Math.min(FOCUS.max, Math.max(FOCUS.min, focus));
  const t = Math.log(f / FOCUS.min) / Math.log(FOCUS.max / FOCUS.min);
  return RING.bottom - t * (RING.bottom - RING.top);
}

/**
 * 溝の位置の基準からのずれ [px]（0 以上 spacing 未満）。焦点が e 分の 1 になると ringPxPerEfold だけ下へずれる。
 * @param {number} focus [m]
 * @returns {number}
 */
function grooveOffset(focus) {
  const f = Math.min(FOCUS.max, Math.max(FOCUS.min, focus));
  const raw = -Math.log(f) * FOCUS.ringPxPerEfold;
  return ((raw % RING.spacing) + RING.spacing) % RING.spacing;
}

/**
 * 溝の縦位置（上から下へ並べた配列）。帯の上下の範囲に収まる。
 * @param {number} focus [m]
 * @returns {number[]} y [px]
 */
export function ringGrooves(focus) {
  const ys = [];
  for (let y = RING.top + grooveOffset(focus); y <= RING.bottom; y += RING.spacing) ys.push(y);
  return ys;
}

/**
 * 帯の body（左右が暗く中央が明るい円筒の陰影）
 * @param {CanvasRenderingContext2D} ctx
 */
function drawRingBody(ctx) {
  const grad = ctx.createLinearGradient(RING.left, 0, RING.left + RING.width, 0);
  grad.addColorStop(0, GRAY.crowdLine);
  grad.addColorStop(0.35, GRAY.light);
  grad.addColorStop(0.5, GRAY.white);
  grad.addColorStop(0.65, GRAY.light);
  grad.addColorStop(1, GRAY.crowdLine);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(RING.left, RING.top, RING.width, RING.bottom - RING.top, RING.radius);
  ctx.fill();
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * 溝の濃さ（0.15〜1）。帯の上下の端に近いほど薄く、円筒の奥へ回り込む見え方になる。
 * @param {number} y [px]
 * @returns {number}
 */
function grooveAlpha(y) {
  const edge = Math.min(y - RING.top, RING.bottom - y);
  return Math.min(1, Math.max(0.15, edge / RING.fade));
}

/**
 * 滑り止めの溝。黒い線の下に白い線を 1px ずらして重ね、くぼみに見せる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} focus [m]
 */
function drawGrooves(ctx, focus) {
  const x0 = RING.left + 8;
  const x1 = RING.left + RING.width - 8;
  ctx.lineWidth = 1.5;
  for (const y of ringGrooves(focus)) {
    ctx.globalAlpha = grooveAlpha(y);
    ctx.strokeStyle = GRAY.black;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    ctx.strokeStyle = GRAY.white;
    ctx.beginPath();
    ctx.moveTo(x0, y + 1.2);
    ctx.lineTo(x1, y + 1.2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * 目盛りの線と数字（リングの左側）。今の焦点の数字と重なるときは数字だけ省く（線は残す）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} focus [m]
 */
function drawTicks(ctx, focus) {
  const markY = focusY(focus);
  ctx.font = '11px sans-serif';
  ctx.fillStyle = GRAY.sole;
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const d of TICKS) {
    const y = focusY(d);
    ctx.beginPath();
    ctx.moveTo(RING.left - TICK.lineFrom, y);
    ctx.lineTo(RING.left - TICK.lineTo, y);
    ctx.stroke();
    if (Math.abs(y - markY) >= TICK.minGap) ctx.fillText(`${d}m`, RING.left - TICK.textRight, y);
  }
}

/**
 * ピントリング一式（帯・溝・目盛り）。状態を読むだけで、書き換えない。▶ と今の焦点の数字は hud.js が描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} focus 今の焦点距離 [m]
 */
export function drawFocusRing(ctx, focus) {
  drawRingBody(ctx);
  drawGrooves(ctx, focus);
  drawTicks(ctx, focus);
}
