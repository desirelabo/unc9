// 最初の面の、はじめの数秒だけ出す操作の案内。触る場所のそばに短い字を置く。
import { SCREEN, THUMB_ZONE_TOP } from '../../core/constants.js';
import { clamp } from '../../core/math.js';
import { copy } from '../board/board-copy.js';
import { drawDotText } from '../board/dot-paint.js';
import { HALO } from './ui-tokens.js';

/** 消える時刻と、薄れる長さ [s] */
const INTRO = Object.freeze({ end: 4.5, fade: 0.5 });

/** 案内の濃さ（1 面の最初だけ。出さないときは 0） @param {Readonly<import('../../core/types.js').WorldState>} state @returns {number} */
export function tutorialAlpha({ phase, time, score }) {
  if (phase !== 'playing' || score.round !== 1) return 0;
  return clamp((INTRO.end - time) / INTRO.fade, 0, 1);
}

/** @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
export function drawTutorial(ctx, state) {
  const alpha = tutorialAlpha(state);
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawDotText(ctx, copy('tutorial.draw'), { x: SCREEN.width / 2, y: 490, d: 1, halo: HALO });
  drawDotText(ctx, copy('tutorial.brake'), {
    x: SCREEN.width - 14,
    y: THUMB_ZONE_TOP - 5,
    d: 1,
    align: 'right',
    halo: HALO,
  });
  ctx.restore();
}
