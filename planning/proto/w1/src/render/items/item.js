// 床の物（犯人の跡の擬態物・本物）を描く。絵は crystal.js の結晶（作り置き）。ここでは回転のコマ・画面上の大きさ・床の光のにじみを決める。
// 物ごとの位相（位置から決まる 0〜1）で、同じ時刻でもコマがばらける。itemSpin 秒で一周する。
import { ITEM_KINDS } from '../../core/constants.js';
import {
  crystalBounds,
  crystalSpriteKind,
  FRAMES,
  LEVELS,
  levelOf,
  paintCrystal,
  stageOfLevel,
} from './crystal.js';
import { drawSprite, registerPainter, setSpriteDpr } from '../sprites/sprites.js';

/** @typedef {import('../../core/types.js').ItemKind} ItemKind */
/** @typedef {{ dz: number, s: { sx: number, sy: number, scale: number }, kind: ItemKind, fake: boolean, alpha: number, frame: number }} ItemView */

/** 物の基準の大きさ [px]（scale 1 のとき。靴底と同じくらい） */
const ITEM_PX = 56;
const TAU = Math.PI * 2;

/**
 * 段階ごとの静止の絵の登録名（結果画面の偽物の見本など。コマは 0 番で固定）
 * @param {ItemKind} kind @param {boolean} fake @param {'far' | 'mid' | 'near'} stage
 */
export function itemSpriteKind(kind, fake, stage) {
  return `item:${kind}:${fake ? 'fake' : 'real'}:${stage}`;
}

/**
 * 結晶の絵 1 つ分の登録内容（bounds は絵の余白、paint は crystal.js の paintCrystal）
 * @param {{ kind: ItemKind, fake: boolean, frame: number, stage: 'far' | 'mid' | 'near' }} spec
 */
const painterOf = (spec) => ({
  bounds: crystalBounds,
  paint: (/** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ size) =>
    paintCrystal(ctx, size, spec),
});
const VARIANTS = ITEM_KINDS.flatMap((kind) =>
  [false, true].flatMap((fake) => [...Array(FRAMES).keys()].map((frame) => ({ kind, fake, frame }))),
);
for (const v of VARIANTS) {
  for (const level of LEVELS) {
    registerPainter(
      crystalSpriteKind(v.kind, v.fake, v.frame, level),
      painterOf({ ...v, stage: stageOfLevel(level) }),
    );
  }
}
/** @type {('far' | 'mid' | 'near')[]} */
const STAGE_NAMES = ['far', 'mid', 'near'];
const STILLS = ITEM_KINDS.flatMap((kind) =>
  [false, true].flatMap((fake) => STAGE_NAMES.map((stage) => ({ kind, fake, frame: 0, stage }))),
);
for (const v of STILLS) registerPainter(itemSpriteKind(v.kind, v.fake, v.stage), painterOf(v));

/**
 * 物ごとの位相（0〜1）。位置（z と x）から決まるので、同じ物は同じ位相、別の物は別の位相になる
 * @param {{ x: number, z: number }} t
 */
export function phaseOf(t) {
  const v = t.z * 0.618034 + t.x * 0.414;
  return v - Math.floor(v);
}

/**
 * 表示するコマ（0〜7）。frame = floor((t / itemSpin + 位相) × 8) mod 8。itemSpin 0 なら回らず 0 番で止まる
 * @param {number} time [s]
 * @param {number} itemSpin [s]（1 周の秒数）
 * @param {number} phase 0〜1
 */
export function spinFrame(time, itemSpin, phase) {
  if (!(itemSpin > 0)) return 0;
  const n = Math.floor((time / itemSpin + phase) * FRAMES);
  return ((n % FRAMES) + FRAMES) % FRAMES;
}

/**
 * 床への淡い光のにじみ（結晶の下の明るい楕円）
 * @param {CanvasRenderingContext2D} ctx @param {ItemView} item @param {number} size [px]
 */
function drawGlow(ctx, item, size) {
  const { sx, sy } = item.s;
  ctx.save();
  ctx.globalAlpha = item.alpha * 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(sx, sy + size * 0.42, size * 0.55, size * 0.16, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * 床の物 1 つを画面に置く。古いほど薄い（alpha は呼び出し側で決める）。絵は画面上の大きさを段に丸めて作り置きから出し、残りは拡大縮小で合わせる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ItemView} item
 */
export function drawItem(ctx, item) {
  const { sx, sy, scale } = item.s;
  const size = ITEM_PX * scale;
  const level = levelOf(size);
  drawGlow(ctx, item, size);
  setSpriteDpr(ctx.getTransform().a); // 絵の DPR は拡大縮小の前の値で決める
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(size / level, size / level);
  const kind = crystalSpriteKind(item.kind, item.fake, item.frame, level);
  drawSprite(ctx, { kind, size: level, blur: 0 }, { x: 0, y: 0, alpha: item.alpha });
  ctx.restore();
  setSpriteDpr(null);
}
