// 画面の重ね順を 1 か所にまとめる（main.js はここを呼ぶだけ）。scene・post の上に、fx → 案内 → 指名 → HUD → 結果 → カウントの順。
import { drawFx } from './fx.js';
import { drawTutorial } from './tutorial.js';
import { drawDesignate } from './designate.js';
import { drawHud } from './hud.js';
import { drawResult } from './result.js';
import { drawItems } from './ui-draw.js';
import { countdownLayout } from './ui-layout-countdown.js';

/**
 * ゲーム画面の上に載る層をすべて描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').WorldState} state
 * @param {import('../core/types.js').Tunables} tunables
 * @param {number | null} [countLeft]  開始カウントの残り秒（null ＝ カウント中ではない）
 */
export function drawScreens(ctx, state, tunables, countLeft = null) {
  const playing = state.phase === 'playing';
  if (playing) drawFx(ctx, state);
  if (playing && countLeft === null) drawTutorial(ctx, state);
  if (playing) drawDesignate(ctx, state, tunables);
  drawHud(ctx, state, tunables);
  if (state.phase === 'result') drawResult(ctx, state, tunables);
  if (countLeft !== null) drawItems(ctx, countdownLayout(countLeft));
}
