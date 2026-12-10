// 【T2 担当】一人称の場面（床・群衆・跡・つま先）。
// 現在は仮実装：床と、人の位置に丸を描くだけ（ぼかしの配線を含む）。T2 で本実装に置き換える。
import { blurForDepth } from '../core/focus.js';
import { project } from '../core/perspective.js';
import { drawFloor, GRAY } from './floor.js';

/**
 * 状態を読むだけで、書き換えない（開発中は凍結された状態が渡される）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawScene(ctx, state, tunables) {
  drawFloor(ctx);
  const byDepth = [...state.people].sort((a, b) => b.z - a.z);
  for (const p of byDepth) {
    const dz = p.z - state.player.z;
    const s = project(p.x, dz);
    if (!s) continue;
    ctx.filter = `blur(${blurForDepth(dz, state.player.focus, tunables.blurStrength)}px)`;
    ctx.fillStyle = GRAY.crowd;
    ctx.beginPath();
    ctx.arc(s.sx, s.sy - 120 * s.scale, 40 * s.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'none';
}
