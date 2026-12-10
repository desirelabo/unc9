// 画面下の自分のつま先2つ（黒＋白縁）。目のすぐ手前なので、ぼかしは近距離として扱う。
import { THUMB_ZONE_TOP } from '../core/constants.js';
import { blurForDepth } from '../core/focus.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter } from './sprites.js';

const TOE_SIZE = 52; // つま先の高さ [px]（絵の大きさの基準）
const TOE_DEPTH = 0.6; // つま先までの距離 [m]（ぼかし計算用）

/** 片方のつま先。下端中央が原点。 */
function paintToe(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ size) {
  const k = size / TOE_SIZE;
  ctx.scale(k, k);
  ctx.fillStyle = GRAY.black;
  ctx.strokeStyle = GRAY.white;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.quadraticCurveTo(-26, -48, 0, -52);
  ctx.quadraticCurveTo(26, -48, 26, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

registerPainter('toe', {
  bounds: (size) => ({
    l: 28 * (size / TOE_SIZE),
    r: 28 * (size / TOE_SIZE),
    u: 54 * (size / TOE_SIZE),
    d: 2,
  }),
  paint: paintToe,
});

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawToes(ctx, state, tunables) {
  const blur = Math.round(blurForDepth(TOE_DEPTH, state.player.focus, tunables.blurStrength));
  for (const dx of [-38, 38]) {
    drawSprite(ctx, { kind: 'toe', size: TOE_SIZE, blur }, { x: 195 + dx, y: THUMB_ZONE_TOP });
  }
}
