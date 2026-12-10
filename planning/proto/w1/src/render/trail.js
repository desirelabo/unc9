// 犯人の足跡を床に描く。古いほど薄く、靴底の模様（欠けあり）を入れる。
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';
import { blurRuns, setBlur } from './people.js';

const MAX_GAP = 1.2; // これ以上離れた2点は線でつながない [m]

/** @typedef {{ sx: number, sy: number, scale: number }} Pt */
/** @typedef {{ dz: number, s: Pt, side: number, alpha: number, prev: Pt | null }} Stamp */

/**
 * 時間が経つほど薄くする（0.85 → 0.2）
 * @param {number} age
 * @param {number} lifetime
 */
function alphaOf(age, lifetime) {
  return 0.85 - 0.65 * Math.min(1, Math.max(0, age) / lifetime);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Stamp} it
 */
function drawSole(ctx, it) {
  const { sx, sy, scale } = it.s;
  const k = 1.6 * scale;
  ctx.save();
  ctx.globalAlpha = it.alpha;
  ctx.translate(sx + (it.side ? -5 : 5) * k, sy);
  ctx.scale(k, k * 0.6);
  ctx.fillStyle = GRAY.trail;
  ctx.beginPath();
  ctx.roundRect(-4.5, -9, 9, 18, 4);
  ctx.fill();
  ctx.fillStyle = GRAY.sole;
  for (const d of [-5, -1, 3]) ctx.fillRect(-3, d, 6, 2);
  ctx.fillStyle = GRAY.floor; // 欠け
  ctx.fillRect(1.5, -9, 3, 3);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Stamp} it
 */
function drawSmudge(ctx, it) {
  if (!it.prev) return;
  ctx.globalAlpha = it.alpha * 0.45;
  ctx.strokeStyle = GRAY.trail;
  ctx.lineCap = 'round';
  ctx.lineWidth = 24 * it.prev.scale;
  ctx.beginPath();
  ctx.moveTo(it.prev.sx, it.prev.sy);
  ctx.lineTo(it.s.sx, it.s.sy);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
function collect(state, tunables) {
  const lifetime = Math.max(1, tunables.roundSeconds);
  /** @type {Stamp[]} */
  const items = [];
  /** @type {{ dz: number, s: Pt } | null} */
  let prev = null;
  state.trail.forEach((t, i) => {
    const dz = t.z - state.player.z;
    const s = project(t.x - state.player.x, dz);
    if (!s) {
      prev = null;
      return;
    }
    const link = prev && Math.abs(prev.dz - dz) < MAX_GAP ? prev.s : null;
    items.push({ dz, s, side: i % 2, alpha: alphaOf(state.time - t.bornAt, lifetime), prev: link });
    prev = { dz, s };
  });
  return items;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawTrail(ctx, state, tunables) {
  const items = collect(state, tunables);
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    setBlur(ctx, run.blur);
    for (const it of run.items) {
      drawSmudge(ctx, it);
      drawSole(ctx, it);
    }
  }
  setBlur(ctx, 0);
}
