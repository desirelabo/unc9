// 結果画面の顔（丸い窓の中の福笑い）。顔は seed と人の番号だけから作る（kind は犯人を探すためにだけ読む）。
import { expressionFor, faceOf } from '../../core/face.js';
import { cachedFaceItems } from '../face/face-cache.js';
import { drawItems } from '../ui/ui-draw.js';
import { UI_COLOR } from '../ui/ui-tokens.js';

/**
 * 犯人の人物の番号（いなければ -1）。kind を使うのはここだけ
 * @param {readonly { id: number, kind: string }[]} people
 * @returns {number}
 */
export const culpritIdOf = (people) => people.find((p) => p.kind === 'culprit')?.id ?? -1;

/**
 * 丸い窓に顔を 1 つ描く
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ seed: number, id: number, outcome: 'picked-miss' | 'hit' | 'culprit-miss' }} who
 * @param {{ x: number, y: number, size: number, line: string }} at 窓の中心・直径・縁の色
 */
export function drawPortrait(ctx, { seed, id, outcome }, { x, y, size, line }) {
  const expression = expressionFor(seed, id, outcome);
  const area = { x: x - size * 0.42, y: y - size * 0.36, w: size * 0.84, h: size * 0.78 };
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = UI_COLOR.paper;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawItems(
    ctx,
    cachedFaceItems({ round: `result:${size}`, seed, id, expression }, faceOf(seed, id), area, 1),
  );
}
