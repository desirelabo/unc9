// 【T2 担当】一人称の場面（床・群衆・跡・つま先）。現在は床だけの仮実装。
import { drawFloor } from './floor.js';

/**
 * 状態を読むだけで、書き換えない（開発中は凍結された状態が渡される）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} _state
 * @param {import('../core/types.js').Tunables} _tunables
 */
export function drawScene(ctx, _state, _tunables) {
  drawFloor(ctx);
}
