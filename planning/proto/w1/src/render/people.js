// 人（群衆と犯人は同じ見た目）を奥から手前へ描く。ぼかし済みの絵を置くだけ。
import { blurForDepth } from '../core/focus.js';
import { PERSON_BODY } from '../core/constants.js';
import { toCamera } from '../core/course.js';
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter } from './sprites.js';

/**
 * 中心線の弧長 z・横位置 x の点を、曲がった床の上で目から見た画面位置に投影する。
 * 目は state.player の足元。dz は目からの奥行き（ぼかしと奥から手前の並べ替えに使う）。直線コースでは従来と同じ値になる。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {number} z
 * @param {number} x
 * @returns {{ dz: number, s: { sx: number, sy: number, scale: number } } | null}  手前すぎる点は null
 */
export function projectOnCourse(state, z, x) {
  const c = toCamera(state.course, { s: state.player.z, x: state.player.x }, z, x);
  const s = project(c.x, c.dz);
  return s ? { dz: c.dz, s } : null;
}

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
 * 胴体（角丸長方形）＋頭（円）＋足元の影。寸法は PERSON_BODY（判定・隠れ判定と共通）から求める。足元が原点、size は胴体の高さ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintPerson(ctx, size) {
  const k = size / PERSON_BODY.height;
  const bw = 2 * PERSON_BODY.halfWidth * k;
  const bh = size;
  const hr = PERSON_BODY.halfWidth * 0.567 * k;
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, bw * 0.55, bw * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = GRAY.crowd;
  ctx.strokeStyle = GRAY.crowdLine;
  ctx.lineWidth = Math.max(1, 3 * k);
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh, bw, bh, bw * 0.35);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -bh - hr * 0.7, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

registerPainter('person', {
  bounds: (size) => {
    const k = size / PERSON_BODY.height;
    return { l: 66 * k + 2, r: 66 * k + 2, u: size + 58 * k + 2, d: 15 * k + 2 };
  },
  paint: paintPerson,
});

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawPeople(ctx, state, tunables) {
  const items = [];
  for (const p of state.people) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push(it);
  }
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    for (const it of run.items) {
      const sprite = { kind: 'person', size: PERSON_BODY.height * it.s.scale, blur: run.blur };
      drawSprite(ctx, sprite, { x: it.s.sx, y: it.s.sy });
    }
  }
}
