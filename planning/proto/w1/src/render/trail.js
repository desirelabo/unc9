// 床に落ちている物（犯人の跡）を描く。古いほど薄くする。焦点に関係なくぼかさない（物の絵は item.js、潰れたウンコは smear.js）。
// form 'smear'（だれかに踏まれて潰れたウンコ）は smear.js で描き、それ以外（'poop'・省略時）は今までどおり結晶（drawItem）。描く順番は奥から手前。
// 各物は itemSpin 秒で一周して回る（コマは物ごとの位相でずれる）。潰れたウンコは平らなので回らない。
import { mimicKindOf } from '../core/state.js';
import { GRAY } from './floor.js';
import { drawItem, phaseOf, spinFrame } from './item.js';
import { projectOnCourse } from './people.js';
import { drawSmear } from './smear.js';
import { registerPainter } from './sprites.js';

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
 * 床の跡を描く項目にする（奥から手前の順）。形が 'smear' は潰れたウンコ、それ以外は結晶。種類と本物／偽物は、省略されていればラウンドの擬態の種類と「偽物」にする。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
function collect(state, tunables) {
  const lifetime = Math.max(1, tunables.roundSeconds);
  const seedKind = mimicKindOf(state.seed);
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const out = [];
  for (const t of state.trail) {
    const it = projectOnCourse(state, t.z, t.x);
    if (!it) continue;
    const alpha = alphaOf(state.time - t.bornAt, lifetime);
    if (t.form === 'smear') {
      const view = { s: it.s, side: t.side ?? -1, alpha };
      out.push({ dz: it.dz, draw: (ctx) => drawSmear(ctx, view) });
      continue;
    }
    const kind = t.kind ?? seedKind;
    const fake = t.fake ?? true;
    const frame = spinFrame(state.time, tunables.itemSpin, phaseOf(t));
    const view = { ...it, kind, fake, alpha, frame };
    out.push({ dz: it.dz, draw: (ctx) => drawItem(ctx, view) });
  }
  return out.sort((a, b) => b.dz - a.dz);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawTrail(ctx, state, tunables) {
  // 床の物はぼかさない（焦点に関係なく細部まで見える）。見分けの難しさは、群衆の人数（隠れ）と回転（itemSpin）で調整する
  for (const e of collect(state, tunables)) e.draw(ctx);
}
