// 床に落ちている物（犯人の跡の擬態物と本物）を描く。古いほど薄く、ぼけ量ごとにまとめて描く（物の絵は item.js）。
import { mimicKindOf } from '../core/state.js';
import { GRAY } from './floor.js';
import { drawItem } from './item.js';
import { blurRuns, projectOnCourse } from './people.js';
import { registerPainter } from './sprites.js';

/** @typedef {import('./item.js').ItemView} ItemView */

/**
 * 時間が経つほど薄くする（1.0 → 0.2）
 * @param {number} age
 * @param {number} lifetime
 */
function alphaOf(age, lifetime) {
  return 1 - 0.8 * Math.min(1, Math.max(0, age) / lifetime);
}

// 結果画面の靴底の絵（'sole'）。床の跡には使わないが、result.js がこの絵を描くため登録だけ残す。
const SOLE_LEN = 18; // 靴底の長さ（絵の座標）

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

/**
 * 床の物を描画用の項目にする。種類と本物／偽物は、省略されていればラウンドの擬態の種類と「偽物」にする。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {ItemView[]}
 */
function collect(state, tunables) {
  const lifetime = Math.max(1, tunables.roundSeconds);
  const seedKind = mimicKindOf(state.seed);
  /** @type {ItemView[]} */
  const items = [];
  for (const t of state.trail) {
    const it = projectOnCourse(state, t.z, t.x);
    if (!it) continue;
    const kind = t.kind ?? seedKind;
    const fake = t.fake ?? true;
    items.push({ ...it, kind, fake, alpha: alphaOf(state.time - t.bornAt, lifetime), blur: 0 });
  }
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
      drawItem(ctx, it);
    }
  }
}
