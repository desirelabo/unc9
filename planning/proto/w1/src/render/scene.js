// 一人称の場面（床 → 足跡 → 人 → つま先の順に重ねる）。
import { drawFloor } from './floor.js';
import { drawPeople } from './people.js';
import { drawToes } from './toes.js';
import { drawTrail } from './trail.js';

/**
 * 状態を読むだけで、書き換えない（開発中は凍結された状態が渡される）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawScene(ctx, state, tunables) {
  drawFloor(ctx, state.player.x, state.player.z);
  drawTrail(ctx, state, tunables);
  drawPeople(ctx, state, tunables);
  drawToes(ctx, state, tunables);
  ctx.filter = 'none';
}
