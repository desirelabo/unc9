// 人（群衆と犯人は同じ見た目）を奥から手前へ描く。ぼかし済みの絵を置き、姿勢（かがみ・傾き・呼吸）は描くときの変形と段階ごとの絵で出す。
import { blurForDepth } from '../core/focus.js';
import { PERSON_BODY } from '../core/constants.js';
import { toCamera } from '../core/course.js';
import { project } from '../core/perspective.js';
import { bodyShapeOf } from '../core/body-shape.js';
import { JELLY_MIN_PX, bandsOf, poseOf } from './person-pose.js';
import { boundsOf } from './person-form.js';
import { actKind, personKind, walkKind } from './person-paint.js';
import { gaitFrame, isWalking } from './gait.js';
import { drawSpriteSlice, setSpriteDpr, sliceRows } from './sprites.js';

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
 * 歩いた距離の目安 [m]。横断する人（vx を持つ）は横の位置、それ以外は奥行き。
 * @param {{ x: number, z: number, vx?: number }} p
 */
const travelOf = (p) => (p.vx === undefined ? p.z : p.x);

/**
 * 奥から手前に並べ、ぼかし量（整数 px）が同じ連続区間にまとめる。
 * @template {{ dz: number }} T
 * @param {T[]} items
 * @param {number} focus
 * @param {number} strength
 * @returns {{ blur: number, items: T[] }[]}
 */
function blurRuns(items, focus, strength) {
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
 * 傾き・呼吸をかけ、帯ごとに絵の行を切り出して横ずれ・伸び縮みさせて描く（作り置きは増やさない。帯は 1px 重ねる）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number, b: ReturnType<typeof boundsOf>, bands: { dx: number, sx: number }[], pose: { angle: number, sx: number, sy: number } }} fig
 * @param {{ x: number, y: number }} at 足元の画面位置
 */
function drawPosed(ctx, fig, at) {
  const dpr = ctx.getTransform().a;
  const { b, pose } = fig;
  const h = (b.u + b.d) / fig.bands.length;
  const width = b.l + b.r;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(pose.angle);
  ctx.scale(pose.sx, pose.sy);
  setSpriteDpr(dpr);
  fig.bands.forEach((band, j) => {
    const top = -b.u + j * h;
    ctx.save();
    ctx.translate(band.dx * width, 0);
    ctx.scale(band.sx, 1);
    drawSpriteSlice(ctx, fig, { x: 0, y: 0 }, sliceRows(ctx, fig, top, top + h + 1));
    ctx.restore();
  });
  setSpriteDpr(null);
  ctx.restore();
}

/**
 * 絵の種類。立ち止まっての微小な行動（act）→ 歩きのコマ → かがみの段階の順に決める。
 * @param {number} cls
 * @param {{ stage: number, stop: number, act: number }} pose
 * @param {{ level: number } | null} walk
 */
function kindOf(cls, pose, walk) {
  if (pose.act > 0 && pose.stage === 0 && pose.stop >= 0.3) return actKind(cls, pose.act);
  return walk ? walkKind(cls, walk.level) : personKind(cls, pose.stage);
}

/**
 * 1 人ぶんの描く内容（絵の種類・大きさ・姿勢・帯）。体型・かがみ・歩きのコマで決まる。
 * @param {{ id: number, x: number, z: number, speed: number, vx?: number }} p
 * @param {{ scale: number, blur: number }} at 画面での縮尺とぼかし量
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
function figureOf(p, at, state, tunables) {
  const pose = poseOf(p, state.seed, state.time, tunables);
  const shape = bodyShapeOf(p, state.seed);
  const size = PERSON_BODY.height * at.scale * shape.scale;
  const bands = size < JELLY_MIN_PX ? [{ dx: 0, sx: 1 }] : bandsOf(p, state.seed, state.time, tunables);
  const walk = isWalking(pose, p.speed) ? gaitFrame(p, state.seed, travelOf(p)) : null;
  return {
    kind: kindOf(shape.cls, pose, walk),
    size,
    blur: at.blur,
    b: boundsOf(size),
    bands,
    pose: { ...pose, sx: pose.sx * shape.flip * (walk?.sign ?? 1) },
  };
}

/**
 * 人を 1 人ずつの描画項目（{ dz, draw(ctx) }）にする。見た目とぼかしは従来どおり（blurRuns の区分けのまま）。
 * 描く順番は scene.js が壁と合わせて決める（奥から手前へ）。描画だけで、状態は読むだけ。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function peopleItems(state, tunables) {
  const items = [];
  for (const p of [...state.people, ...(state.crossers ?? [])]) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push({ ...it, p });
  }
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const out = [];
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    for (const it of run.items) {
      const fig = figureOf(it.p, { scale: it.s.scale, blur: run.blur }, state, tunables);
      out.push({ dz: it.dz, draw: (ctx) => drawPosed(ctx, fig, { x: it.s.sx, y: it.s.sy }) });
    }
  }
  return out;
}
