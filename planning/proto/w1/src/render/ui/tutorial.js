// 最初の 5 秒の操作案内。配置（introLayout）の描画リストを描くだけで、状態は書き換えない。
// 時刻 0〜4 秒は濃く、4〜5 秒は薄くなり、5 秒以降は何も描かない（配置の側が決める）。
import { drawItems } from './ui-draw.js';
import { introLayout } from './ui-layout.js';

/**
 * 最初の 5 秒の操作案内を描く（プレイ中だけ。結果画面では何も描かない）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawTutorial(ctx, state) {
  if (state.phase !== 'playing') return;
  const items = introLayout(state.time);
  if (items.length > 0) drawItems(ctx, items); // 5 秒以降は空。何も描かないときは ctx の状態にも触らない
}
