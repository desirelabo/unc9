// 結果画面（白地に黒文字）。状態を読むだけで、描くだけの層。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawResult(ctx, state) {
  ctx.save();
  ctx.filter = 'none';
  ctx.fillStyle = GRAY.white;
  ctx.fillRect(0, 0, SCREEN.width, THUMB_ZONE_TOP);
  ctx.fillStyle = GRAY.black;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = SCREEN.width / 2;
  /** @type {{ text: string, font: string, y: number }[]} */
  const lines = [
    { text: resultLabel(state), font: 'bold 34px sans-serif', y: 260 },
    { text: `踏んだ回数 ${state.player.stepped} 回`, font: '22px sans-serif', y: 340 },
    { text: 'タップでもう一度', font: '20px sans-serif', y: 500 },
  ];
  for (const { text, font, y } of lines) {
    ctx.font = font;
    ctx.fillText(text, cx, y);
  }
  ctx.restore();
}

/**
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {string}
 */
function resultLabel(state) {
  return state.score.caught ? '犯人に追いついた' : '踏みすぎた';
}
