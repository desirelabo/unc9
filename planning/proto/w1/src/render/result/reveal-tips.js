// 種明かしの間に、画面の下へ 1 秒に 1 枚ずつ出す遊び方のヒント 3 枚（1 面だけ）。
import { SCREEN, THUMB_ZONE_TOP } from '../../core/constants.js';
import { copy } from '../board/board-copy.js';
import { drawPlate } from '../board/dot-paint.js';

const TIPS = Object.freeze([copy('tips.0'), copy('tips.1'), copy('tips.2')]);
export const TIP_BOX = Object.freeze({ x: 16, y: THUMB_ZONE_TOP + 31, w: SCREEN.width - 32, h: 60 });

/** @param {number} t 結果が出てからの秒 @param {number} round @returns {string | null} */
export const tipAt = (t, round) => (round === 1 && t >= 0 ? (TIPS[Math.floor(t)] ?? null) : null);

/** @param {CanvasRenderingContext2D} ctx @param {number} t @param {number} round */
export function drawTips(ctx, t, round) {
  const text = tipAt(t, round);
  if (text) drawPlate(ctx, TIP_BOX, text);
}
