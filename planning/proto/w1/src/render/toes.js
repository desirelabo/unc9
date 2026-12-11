// 画面下の自分のつま先 2 つ（濃い灰色＋白縁）。目のすぐ手前なので、ぼかしは近距離として扱う。
// つま先の間（踏む判定の中心）は空けておく。踏む範囲の楕円は step-zone.js が床に描く。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { blurForDepth } from '../core/focus.js';
import { drawSprite, registerPainter } from './sprites.js';

const TOE_SIZE = 52; // 絵の座標の基準の高さ（paintToe はこの大きさの座標で描く）
const TOE_DEPTH = 0.6; // つま先までの距離 [m]（ぼかし計算用）
const TOE_DRAW_SIZE = 36; // つま先の描く高さ [px]（今の 52px の 7 割程度）
const TOE_FILL = '#4a4a4a'; // つま先の塗り（真っ黒ではなく濃い灰色）

/** つま先の置き場所。x は画面の左右の中心、gap は中心からつま先の中心までの横の距離 [px]、y は床の基準（下端）。step-zone.js が踏む範囲の中心に使う */
export const TOE_LAYOUT = Object.freeze({ x: SCREEN.width / 2, gap: 38, y: THUMB_ZONE_TOP });

/** 片方のつま先。下端中央が原点。 */
function paintToe(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ size) {
  const k = size / TOE_SIZE;
  ctx.scale(k, k);
  ctx.fillStyle = TOE_FILL;
  ctx.strokeStyle = '#ffffff';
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
  for (const dx of [-TOE_LAYOUT.gap, TOE_LAYOUT.gap]) {
    drawSprite(ctx, { kind: 'toe', size: TOE_DRAW_SIZE, blur }, { x: TOE_LAYOUT.x + dx, y: TOE_LAYOUT.y });
  }
}
