// 人（群衆と犯人は同じ見た目）を奥から手前へ描く。ぼかしは距離が近いものをまとめて設定する。
import { blurForDepth } from '../core/focus.js';
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';

/**
 * 奥から手前に並べ、ぼかし量（整数 px）が同じ連続区間にまとめる。
 * @template {{ dz: number }} T
 * @param {T[]} items
 * @param {number} focus
 * @param {number} strength
 * @returns {{ blur: number, items: T[] }[]}
 */
export function blurRuns(items, focus, strength) {
  const sorted = [...items].sort((a, b) => b.dz - a.dz);
  /** @type {{ blur: number, items: T[] }[]} */
  const runs = [];
  for (const it of sorted) {
    const blur = Math.round(blurForDepth(it.dz, focus, strength));
    const last = runs[runs.length - 1];
    if (last && last.blur === blur) last.items.push(it);
    else runs.push({ blur, items: [it] });
  }
  return runs;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} blur
 */
export function setBlur(ctx, blur) {
  ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
}

/**
 * 胴体（角丸長方形）＋頭（円）＋足元の影。モックの person() と同じ寸法。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ sx: number, sy: number, scale: number }} s
 */
function drawPerson(ctx, { sx, sy, scale: k }) {
  const bw = 120 * k;
  const bh = 330 * k;
  const hr = 34 * k;
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(sx, sy, bw * 0.55, bw * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = GRAY.crowd;
  ctx.strokeStyle = GRAY.crowdLine;
  ctx.lineWidth = Math.max(1, 3 * k);
  ctx.beginPath();
  ctx.roundRect(sx - bw / 2, sy - bh, bw, bh, bw * 0.35);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy - bh - hr * 0.7, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawPeople(ctx, state, tunables) {
  const items = [];
  for (const p of state.people) {
    const dz = p.z - state.player.z;
    const s = project(p.x - state.player.x, dz);
    if (s) items.push({ dz, s });
  }
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    setBlur(ctx, run.blur);
    for (const it of run.items) drawPerson(ctx, it.s);
  }
  setBlur(ctx, 0);
}
