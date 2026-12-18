// 操作域（画面の下 1/4）の表示。状態 → HUD の入力（hud-model.js）→ 描画リスト（ui-layout.js の hudLayout）→ 描画（ui-draw.js の drawItems）の 3 段につなぐ。
// プレイ中だけ描く（結果画面は全画面なので、HUD は描かない）。状態は読むだけで、書き換えない。
import { hudLayout } from './ui-layout.js';
import { drawItems } from './ui-draw.js';
import { buildHudModel } from './hud-model.js';

/**
 * プレイ中の操作域を描く。結果画面（phase が 'playing' 以外）では何も描かない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').Tunables} tunables
 * @returns {void}
 */
export function drawHud(ctx, state, tunables) {
  if (state.phase !== 'playing') return;
  drawItems(ctx, hudLayout(buildHudModel(state, tunables)));
}
