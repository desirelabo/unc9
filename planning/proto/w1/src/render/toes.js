// 画面下の自分のつま先2つ（黒＋白縁）。目のすぐ手前なので、ぼかしは近距離として扱う。
import { THUMB_ZONE_TOP } from '../core/constants.js';
import { blurForDepth } from '../core/focus.js';
import { GRAY } from './floor.js';
import { setBlur } from './people.js';

const TOE_DEPTH = 0.6; // つま先までの距離 [m]（ぼかし計算用）

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawToes(ctx, state, tunables) {
  setBlur(ctx, Math.round(blurForDepth(TOE_DEPTH, state.player.focus, tunables.blurStrength)));
  ctx.fillStyle = GRAY.black;
  ctx.strokeStyle = GRAY.white;
  ctx.lineWidth = 4;
  for (const dx of [-38, 38]) {
    const x = 195 + dx;
    ctx.beginPath();
    ctx.moveTo(x - 26, THUMB_ZONE_TOP);
    ctx.quadraticCurveTo(x - 26, THUMB_ZONE_TOP - 48, x, THUMB_ZONE_TOP - 52);
    ctx.quadraticCurveTo(x + 26, THUMB_ZONE_TOP - 48, x + 26, THUMB_ZONE_TOP);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  setBlur(ctx, 0);
}
