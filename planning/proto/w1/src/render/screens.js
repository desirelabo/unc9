// 画面の重ね順を 1 か所にまとめる（main.js はここを呼ぶだけ）。場面（scene か種明かし）の上に、手応え → 案内 → 指名 → 速さの目盛り → 掲示板の順。結果は全画面。
import { drawFx } from './effects/fx.js';
import { drawTutorial } from './ui/tutorial.js';
import { drawDesignate } from './designate/designate-view.js';
import { drawBoard } from './board/board-view.js';
import { drawSpeedGauge } from './board/speed-gauge.js';
import { drawResult } from './result/result.js';
import { resultAge, revealActive } from './result/reveal.js';

/**
 * ゲーム画面の上に載る層をすべて描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').WorldState} state
 * @param {import('../core/types.js').Tunables} tunables
 * @param {number | null} [countLeft]  開始カウントの残り秒（null ＝ カウント中ではない）
 */
export function drawScreens(ctx, state, tunables, countLeft = null) {
  ctx.save();
  ctx.filter = 'none'; // 前の描画のぼかしを引きずらない
  if (state.phase === 'playing') {
    drawFx(ctx, state);
    drawTutorial(ctx, state);
    drawDesignate(ctx, state, tunables);
    drawSpeedGauge(ctx, state.player.speedLevel);
  }
  if (state.phase === 'playing' || revealActive(state, tunables)) drawBoard(ctx, state, tunables, countLeft);
  else drawResult(ctx, state, tunables, resultAge(state, tunables));
  ctx.restore();
}
