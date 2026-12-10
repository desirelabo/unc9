// 【T19 担当】操作域（画面の下 1/4）の表示。現在は案内の文字だけの仮実装。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

/**
 * 状態を読むだけで、書き換えない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} _state
 * @param {import('../core/types.js').Tunables} _tunables
 */
export function drawHud(ctx, _state, _tunables) {
  ctx.fillStyle = GRAY.white;
  ctx.fillRect(0, THUMB_ZONE_TOP, SCREEN.width, SCREEN.height - THUMB_ZONE_TOP);
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(0, THUMB_ZONE_TOP, SCREEN.width, 1.5);
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('上下＝焦点／左右＝よける／タップ＝指名', SCREEN.width / 2, THUMB_ZONE_TOP + 105);
}
