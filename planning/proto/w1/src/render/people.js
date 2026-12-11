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
 * 足元の接地影（黒の楕円、不透明度 0.3）。幅は胴体の幅の半分を半径にして胴体と同じくらいにし、奥行きは細く潰す。
 * ぼかしは絵全体にかかるので、人と同じ値でぼける。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} bw 胴体の幅 [px]
 */
function paintShadow(ctx, bw) {
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, bw / 2, bw * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * 上が明るく下が暗い縦のグラデーション（天井照明の当たり方）。y0 が上、y1 が下。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} y0
 * @param {number} y1
 */
function lightGradient(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(255,255,255,0.3)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  return g;
}

/**
 * 肩の上に細い明るい縁を引く（天井光の反射）。頭より後に描くと、中央は頭に隠れて両肩だけ見える。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} bw 胴体の幅 [px]
 * @param {number} bh 胴体の高さ [px]
 * @param {number} k 大きさの倍率
 */
function paintRim(ctx, bw, bh, k) {
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = Math.max(1, 1.5 * k);
  ctx.beginPath();
  ctx.moveTo(-bw * 0.4, -bh + ctx.lineWidth);
  ctx.lineTo(bw * 0.4, -bh + ctx.lineWidth);
  ctx.stroke();
}

/**
 * 胴体（角丸長方形）＋頭（円）＋足元の影。寸法は PERSON_BODY（判定・隠れ判定と共通）から求める。足元が原点、size は胴体の高さ。
 * 陰影はこの絵の中で描くので、毎フレームの描画の負担は増えない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintPerson(ctx, size) {
  const k = size / PERSON_BODY.height;
  const bw = 2 * PERSON_BODY.halfWidth * k;
  const bh = size;
  const hr = PERSON_BODY.halfWidth * 0.567 * k;
  const headY = -bh - hr * 0.7;
  paintShadow(ctx, bw);
  ctx.fillStyle = GRAY.crowd;
  ctx.strokeStyle = GRAY.crowdLine;
  ctx.lineWidth = Math.max(1, 3 * k);
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh, bw, bh, bw * 0.35);
  ctx.fill();
  ctx.fillStyle = lightGradient(ctx, -bh, 0);
  ctx.fill();
  ctx.stroke();
  paintRim(ctx, bw, bh, k);
  ctx.lineWidth = Math.max(1, 3 * k);
  ctx.beginPath();
  ctx.arc(0, headY, hr, 0, Math.PI * 2);
  ctx.fillStyle = GRAY.crowd;
  ctx.fill();
  ctx.fillStyle = lightGradient(ctx, headY - hr, headY + hr);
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
 * 人を 1 人ずつの描画項目（{ dz, draw(ctx) }）にする。見た目とぼかしは従来どおり（blurRuns の区分けのまま）。
 * 描く順番は scene.js が壁と合わせて決める（奥から手前へ）。描画だけで、状態は読むだけ。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function peopleItems(state, tunables) {
  const items = [];
  for (const p of state.people) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push(it);
  }
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const out = [];
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    for (const it of run.items) {
      const sprite = { kind: 'person', size: PERSON_BODY.height * it.s.scale, blur: run.blur };
      out.push({ dz: it.dz, draw: (ctx) => drawSprite(ctx, sprite, { x: it.s.sx, y: it.s.sy }) });
    }
  }
  return out;
}
