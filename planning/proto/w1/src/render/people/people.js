// 人（群衆と犯人は同じ見た目の規則。型 5 種×大きさ 3 段）を奥から手前へ描く。ぼかし済みの絵を置き、姿勢（かがみ・傾き・呼吸）は描くときの変形と段階ごとの絵で出す。
import { blurForDepth } from '../../core/focus.js';
import { PERSON_BODY } from '../../core/constants.js';
import { toCamera } from '../../core/course.js';
import { project } from '../../core/perspective.js';
import { LOOKS, lookOf, sizeScaleOf } from './person-variant.js';
import { paintCoat, paintDown, paintPack } from './person-looks-outerwear.js';
import { paintDress, paintLongCoat } from './person-looks-long.js';
import { CROUCH_STAGES, JELLY_MIN_PX, bandsOf, crouchOfStage, kindOfStage, poseOf } from './person-pose.js';
import {
  beginSpriteFrame,
  drawFigureRows,
  registerPainter,
  setSpriteDpr,
  takeSprite,
} from '../sprites/sprites.js';

/**
 * 中心線の弧長 z・横位置 x の点を、曲がった床の上で目から見た画面位置に投影する。
 * 目は state.player の足元。dz は目からの奥行き（ぼかしと奥から手前の並べ替えに使う）。直線コースでは従来と同じ値になる。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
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
 * 人の絵の外形（基準点から各方向へ広がる量 [px]）。傾きは描くときの回転なので、外形は直立の大きさで足りる
 * @param {number} size
 */
const boundsOf = (size) => {
  const k = size / PERSON_BODY.height;
  return { l: 0.26 * size + 2, r: 0.26 * size + 2, u: 1.08 * size + 2, d: 15 * k + 2 };
};

/** 型ごとの絵（paintCoat〜paintLongCoat は型 0〜4 の順） */
const LOOK_PAINTERS = [paintCoat, paintDown, paintPack, paintDress, paintLongCoat];

// 型 × かがみの段階ごとに絵を 1 種類ずつ登録する（kind は person-l{型}-c{段階}。25 種）
for (let look = 0; look < LOOKS; look++) {
  for (let stage = 0; stage < CROUCH_STAGES; stage++) {
    const crouch = crouchOfStage(stage);
    const paint = LOOK_PAINTERS[look];
    registerPainter(kindOfStage(stage, look), {
      bounds: boundsOf,
      paint: (ctx, size) => paint(ctx, size, crouch),
    });
  }
}

/**
 * 傾き・呼吸をかけ、帯ごとに絵の行を切り出して横ずれ・伸び縮みさせて描く（作り置きは増やさない。帯は 1px 重ねる）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number, b: ReturnType<typeof boundsOf>, bands: { dx: number, sx: number }[], pose: { angle: number, sx: number, sy: number }, zoom: number }} fig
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
  ctx.scale(pose.sx * fig.zoom, pose.sy * fig.zoom); // 大きさの倍率は足元を中心に拡大（絵は作り直さない）
  setSpriteDpr(dpr);
  const taken = takeSprite(ctx, fig); // 絵と寸法は人 1 人に 1 回だけ（帯ごとに探し直さない）
  fig.bands.forEach((band, j) => {
    const top = -b.u + j * h;
    ctx.save();
    ctx.translate(band.dx * width, 0);
    ctx.scale(band.sx, 1);
    drawFigureRows(ctx, taken, top, top + h + 1);
    ctx.restore();
  });
  setSpriteDpr(null);
  ctx.restore();
}

/**
 * 人を 1 人ずつの描画項目（{ dz, draw(ctx) }）にする。見た目とぼかしは従来どおり（blurRuns の区分けのまま）。
 * 描く順番は scene.js が壁と合わせて決める（奥から手前へ）。描画だけで、状態は読むだけ。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').Tunables} tunables
 * @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function peopleItems(state, tunables) {
  beginSpriteFrame(); // 1 フレームに新しく作る絵の数を数え直す
  const items = [];
  for (const p of [...state.people, ...(state.crossers ?? [])]) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push({ ...it, p });
  }
  /** @type {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
  const out = [];
  for (const run of blurRuns(items, state.player.focus, tunables.blurStrength)) {
    for (const it of run.items) {
      const pose = poseOf(it.p, state.seed, state.time, tunables);
      const size = PERSON_BODY.height * it.s.scale;
      const bands =
        size < JELLY_MIN_PX ? [{ dx: 0, sx: 1 }] : bandsOf(it.p, state.seed, state.time, tunables);
      const zoom = sizeScaleOf(state.seed, it.p.id); // 型・大きさは seed と id だけで決まる（kind は見ない）
      const kind = kindOfStage(pose.stage, lookOf(state.seed, it.p.id));
      const fig = { kind, size, blur: run.blur / zoom, b: boundsOf(size), bands, pose, zoom };
      out.push({ dz: it.dz, draw: (ctx) => drawPosed(ctx, fig, { x: it.s.sx, y: it.s.sy }) });
    }
  }
  return out;
}
