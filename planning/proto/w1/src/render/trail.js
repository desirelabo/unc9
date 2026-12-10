// 犯人の足跡を床に描く。古いほど薄く、靴底の模様（欠けあり）を入れる。
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';
import { blurRuns } from './people.js';
import { drawSprite, registerPainter } from './sprites.js';

const MAX_GAP = 1.2; // これ以上離れた2点は線でつながない [m]

/** @typedef {{ sx: number, sy: number, scale: number }} Pt */
/** @typedef {{ dz: number, s: Pt, side: number, alpha: number, blur: number, prev: Pt | null }} Stamp */

/**
 * 時間が経つほど薄くする（0.85 → 0.2）
 * @param {number} age
 * @param {number} lifetime
 */
function alphaOf(age, lifetime) {
  return 0.85 - 0.65 * Math.min(1, Math.max(0, age) / lifetime);
}

const SOLE_LEN = 18; // 靴底の長さ（絵の座標）
const SOLE_K = 1.6; // 靴底の拡大率（scale に掛ける）

/**
 * 靴底の模様（欠けあり）。中心が原点、size は縦の長さ（絵の座標では 18）。縦は 0.6 倍に潰す。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintSole(ctx, size) {
  const k = size / SOLE_LEN;
  ctx.scale(k, k * 0.6);
  ctx.fillStyle = GRAY.trail;
  ctx.beginPath();
  ctx.roundRect(-4.5, -9, 9, 18, 4);
  ctx.fill();
  ctx.fillStyle = GRAY.sole;
  for (const d of [-5, -1, 3]) ctx.fillRect(-3, d, 6, 2);
  ctx.fillStyle = GRAY.floor; // 欠け
  ctx.fillRect(1.5, -9, 3, 3);
}

registerPainter('sole', {
  bounds: (size) => {
    const k = size / SOLE_LEN;
    return { l: 4.5 * k + 1, r: 4.5 * k + 1, u: 5.4 * k + 1, d: 5.4 * k + 1 };
  },
  paint: paintSole,
});

/** @param {CanvasRenderingContext2D} ctx @param {Stamp} it */
function drawSole(ctx, it) {
  const k = SOLE_K * it.s.scale;
  const x = it.s.sx + (it.side ? -5 : 5) * k;
  const sprite = { kind: 'sole', size: SOLE_LEN * k, blur: it.blur };
  drawSprite(ctx, sprite, { x, y: it.s.sy, alpha: it.alpha });
}

/**
 * 縦向きの丸端の線（にじみ）。幅は長さの 2^(r/4) 倍。種類名に比率 r を含めるので、拡大しても形が保たれる。
 * @param {number} r
 */
function smudgeKind(r) {
  const kind = `smudge${r}`;
  if (registered.has(kind)) return kind;
  registered.add(kind);
  const ratio = 2 ** (r / 4);
  registerPainter(kind, {
    bounds: (len) => ({
      l: (len * ratio) / 2 + 1,
      r: (len * ratio) / 2 + 1,
      u: (len * (1 + ratio)) / 2 + 1,
      d: (len * (1 + ratio)) / 2 + 1,
    }),
    paint: (ctx, len) => {
      ctx.strokeStyle = GRAY.trail;
      ctx.lineCap = 'round';
      ctx.lineWidth = len * ratio;
      ctx.beginPath();
      ctx.moveTo(0, -len / 2);
      ctx.lineTo(0, len / 2);
      ctx.stroke();
    },
  });
  return kind;
}
/** @type {Set<string>} */
const registered = new Set();

/**
 * 前の足跡との間のにじみ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Stamp} it
 */
function drawSmudge(ctx, it) {
  if (!it.prev) return;
  const dx = it.s.sx - it.prev.sx;
  const dy = it.s.sy - it.prev.sy;
  const len = Math.max(0.5, Math.hypot(dx, dy));
  const r = Math.round(Math.log2((24 * it.prev.scale) / len) * 4);
  const sprite = { kind: smudgeKind(Math.max(-16, Math.min(16, r))), size: len, blur: it.blur };
  const at = { x: (it.s.sx + it.prev.sx) / 2, y: (it.s.sy + it.prev.sy) / 2, alpha: it.alpha * 0.45 };
  drawSprite(ctx, sprite, { ...at, angle: Math.atan2(-dx, dy) });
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
    items.push({ dz, s, side: i % 2, alpha: alphaOf(state.time - t.bornAt, lifetime), blur: 0, prev: link });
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
    for (const it of run.items) {
      it.blur = run.blur;
      drawSmudge(ctx, it);
      drawSole(ctx, it);
    }
  }
}
