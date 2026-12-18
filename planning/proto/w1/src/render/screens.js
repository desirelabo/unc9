// 画面の重ね順を 1 か所にまとめる（main.js はここを呼ぶだけ）。結果の間は、scene の代わりに reveal.js の drawReveal を呼ぶ。scene・post の上に、fx → 案内 → 指名 → HUD → 結果 → カウントの順。
import { drawFx } from './effects/fx.js';
import { drawTutorial } from './ui/tutorial.js';
import { drawDesignate } from './designate/designate-view.js';
import { drawHud } from './ui/hud.js';
import { drawResult } from './result/result.js';
import { revealActive, revealPlan } from './result/reveal.js';
import { drawItems } from './ui/ui-draw.js';
import { countdownLayout } from './ui/ui-layout-countdown.js';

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
  // 種明かしの間は結果カードを出さない（reveal.js が画面に顔を出す）。出すときの顔は完成済み（二重に組み立てない）
  if (state.phase === 'result' && !revealActive(state, tunables)) {
    drawResult(ctx, state, tunables, revealPlan(state, tunables) ? null : performance.now());
  }
  if (countLeft !== null) drawItems(ctx, countdownLayout(countLeft));
}
