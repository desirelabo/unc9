// 一人称の場面。床 → 踏む範囲 → 足跡（床の物）→ 壁と人（奥から手前へ一列に）→ つま先 → 踏んだ直後の強調の順に重ねる。
// 壁と人を同じ列で並べるので、曲がり角の手前の壁が、角の向こうの人を隠す。床はコースの曲がりに合わせて描く。
import { drawCourseFloor } from './world/course-floor.js';
import { peopleItems } from './people/people.js';
import { drawPrints, drawSplatBurst } from './player/player-prints-view.js';
import { drawStepZone } from './player/step-zone.js';
import { drawToes } from './player/toes.js';
import { drawTrail } from './items/culprit-trail-view.js';
import { posterItems } from './world/wall-posters.js';
import { signItems } from './world/wall-signs.js';
import { wallItems } from './world/walls.js';

/**
 * 状態を読むだけで、書き換えない（開発中は凍結された状態が渡される）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawScene(ctx, state, tunables) {
  drawCourseFloor(ctx, state, tunables.blurStrength);
  drawStepZone(ctx, state.player);
  drawTrail(ctx, state, tunables);
  drawPrints(ctx, state);
  drawFarToNear(ctx, [
    ...wallItems(state),
    ...peopleItems(state, tunables),
    ...signItems(state),
    ...posterItems(state),
  ]);
  drawToes(ctx, state, tunables);
  drawSplatBurst(ctx, state); // 踏んだ直後は、靴の手前にも出す（靴の下に隠れて見えなくならないように）
  ctx.filter = 'none';
}

/**
 * 壁と人の項目を奥（dz の大きい順）から描く。同じ奥行きでは並んでいた順のまま（sort は安定）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} items
 */
function drawFarToNear(ctx, items) {
  items.sort((a, b) => b.dz - a.dz);
  for (const it of items) it.draw(ctx);
}
