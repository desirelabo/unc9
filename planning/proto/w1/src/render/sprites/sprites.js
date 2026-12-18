// ぼかし済みの絵（スプライト）の使い回し。ctx.filter は絵を作るときに一度だけ使い、毎フレームは drawImage だけにする。
// 色の版（tint）と DPR は、絵を作るときのキーに入る（版や DPR が変われば別の絵として作り直す）。
import { THEME } from '../shared/palette.js';
import { paintBlurred } from './blur.js';
import { MAX_BUCKET, blurPx, bucketOf, nearestEntry, rowsOf } from './sprite-size.js';
import { applyTint, tintOf } from './sprite-tint.js';
import { layoutOf, painterOf, registerPainter } from './sprite-layout.js';

export const LIMIT = 600; // 保存数の上限（人 25 種の作り直しを避ける。docs/research-performance.md の P1）
const CREATE_BUDGET = 3; // 共有の作り置きが 1 フレームに新しく作る枚数の上限（超えたら近い既存の絵で代用）

/** @typedef {import("./sprite-layout.js").Painter} Painter */
export { registerPainter, tintOf };

/** 既定の色の版（今は彩度 0 で白黒）。setSpriteTint で変えられる */
let currentTint = tintOf(THEME);
/** 設定された DPR。null のあいだは drawSprite が getTransform から読む
 * @type {number | null} */
let currentDpr = null;

/**
 * 以後に作る絵の色の版を変える。キャッシュのキーに入るので、変えると次に描くとき絵を作り直す。
 * @param {string} tint 色の版の文字列（tintOf の形）
 */
export function setSpriteTint(tint) {
  currentTint = tint;
}

/**
 * 絵を作るときの DPR を渡す。null に戻すと、今どおり drawSprite が ctx.getTransform から読む。
 * @param {number | null} dpr
 */
export function setSpriteDpr(dpr) {
  currentDpr = dpr;
}

/** @typedef {{ canvas: OffscreenCanvas, kind: string, bucket: number, px: number, tint: string }} Entry */

/** budget は beginFrame から次までに新しく作る枚数の上限。超えたら近い既存の絵を返す（なければ作る）
 * @param {(w: number, h: number) => OffscreenCanvas} [makeCanvas] @param {number} [limit] @param {number} [budget] */
export function createSpriteCache(
  makeCanvas = (w, h) => new OffscreenCanvas(w, h),
  limit = LIMIT,
  budget = Infinity,
) {
  /** @type {Map<string, Entry>} */
  const store = new Map();
  let created = 0;
  /** 使った絵を最後に並べ直す（上限を超えたら、いちばん長く使っていない絵から捨てる）
   * @param {string} key @param {Entry} e */
  const touch = (key, e) => (store.delete(key), store.set(key, e), e);
  /**
   * 絵を返す。代用したときは、代用の絵の bucket・px を返す（置く側はそれで寸法を決める）。
   * @param {string} kind @param {number} size @param {number} blur
   * @param {string} [tint] 色の版（省略時は setSpriteTint で設定した版）
   * @returns {Entry}
   */
  function pick(kind, size, blur, tint = currentTint) {
    const bucket = bucketOf(size);
    const px = blurPx(blur);
    const key = `${kind}|${bucket}|${px}|${tint}`;
    const hit = store.get(key);
    if (hit) return touch(key, hit);
    if (created >= budget) {
      const near = nearestEntry(store.values(), { kind, bucket, px, tint });
      if (near) return touch(`${near.kind}|${near.bucket}|${near.px}|${near.tint}`, near);
    }
    created++;
    const layout = layoutOf(kind, bucket, px);
    const canvas = makeCanvas(layout.w, layout.h);
    const ctx = /** @type {CanvasRenderingContext2D} */ (/** @type {unknown} */ (canvas.getContext('2d')));
    // ctx.filter が効かない端末（iPhone の Safari）は、blur.js が shadowBlur で代わりにぼかす
    paintBlurred(canvas, px, { make: makeCanvas, x: layout.ax, y: layout.ay }, (pen) => {
      painterOf(kind).paint(pen, bucket);
    });
    applyTint(ctx, tint, layout);
    const e = { canvas, kind, bucket, px, tint };
    store.set(key, e);
    if (store.size > limit) store.delete(/** @type {string} */ (store.keys().next().value));
    return e;
  }
  return {
    get: (
      /** @type {string} */ kind,
      /** @type {number} */ size,
      /** @type {number} */ blur,
      /** @type {string=} */ tint,
    ) => pick(kind, size, blur, tint).canvas,
    pick,
    /** 1 フレームの作成数を 0 に戻す（フレームの先頭で呼ぶ） */
    beginFrame: () => void (created = 0),
    size: () => store.size,
  };
}

/** @type {ReturnType<typeof createSpriteCache> | null} */
let shared = null;
const sharedCache = () => (shared ??= createSpriteCache(undefined, LIMIT, CREATE_BUDGET));

/** 共有の作り置きの 1 フレームの作成数を 0 に戻す（フレームの先頭で 1 回呼ぶ） */
export const beginSpriteFrame = () => sharedCache().beginFrame();

/** 欲しい絵の区画とぼけ（上限を超える絵は上限の大きさで作って拡大する）。画素比は setSpriteDpr か ctx の変形から読む。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite */
function wantOf(ctx, sprite) {
  const dpr = currentDpr ?? ctx.getTransform().a;
  const real = sprite.size * dpr;
  const bucket = bucketOf(Math.min(real, MAX_BUCKET));
  const k = real > MAX_BUCKET ? real / bucket : 1; // 拡大率（上限以下では 1）
  return { dpr, real, bucket, px: blurPx(sprite.blur / k) };
}

/** 絵を置く倍率・大きさ・余白。bucket・px は実際に使う絵のもの
 * @param {{ kind: string }} sprite @param {{ real: number, dpr: number }} w @param {number} bucket @param {number} px */
const place = (sprite, w, bucket, px) => ({
  f: w.real / bucket / w.dpr,
  ...layoutOf(sprite.kind, bucket, px),
});

/**
 * 絵を 1 枚取り（なければ作る。上限を超えたら近い絵で代用）、置く倍率と余白を求める。帯をまとめて描くとき 1 回だけ呼ぶ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 */
export function takeSprite(ctx, sprite) {
  const w = wantOf(ctx, sprite);
  const e = sharedCache().pick(sprite.kind, w.bucket, w.px);
  return { canvas: e.canvas, fr: place(sprite, w, e.bucket, e.px) };
}

/**
 * takeSprite の絵の、基準点からの縦の位置 y0〜y1 [論理px、上が負] の帯を置く（sliceRows＋drawSpriteSlice と同じ結果）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof takeSprite>} taken
 * @param {number} y0 @param {number} y1
 */
export function drawFigureRows(ctx, taken, y0, y1) {
  const { canvas, fr } = taken;
  const { srcY, srcH } = rowsOf(fr, y0, y1);
  ctx.save();
  ctx.scale(fr.f, fr.f);
  ctx.drawImage(canvas, 0, srcY, fr.w, srcH, -fr.ax, -fr.ay + srcY, fr.w, srcH);
  ctx.restore();
}

/**
 * キャッシュの絵を画面に置く。絵は実画素（devicePixelRatio 倍）で作り、ぼかしの px も実画素で効かせる
 * （これまでの ctx.filter と同じ見た目）。大きさの丸め分は拡大縮小で合わせる。画面の ctx.filter は使わない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite size は実際の大きさ [論理px]
 * @param {{ x: number, y: number, alpha?: number, angle?: number }} at 基準点の画面位置
 */
export function drawSprite(ctx, sprite, at) {
  const { canvas, fr } = takeSprite(ctx, sprite);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.angle ?? 0);
  ctx.scale(fr.f, fr.f);
  ctx.globalAlpha = at.alpha ?? 1;
  ctx.drawImage(canvas, -fr.ax, -fr.ay);
  ctx.restore();
}

/**
 * 絵の縦の一部（実画素の行 srcY〜srcY+srcH）を 1 回の drawImage（9 引数）で置く。clip は使わない。位置・倍率は drawSprite と同じ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 * @param {{ x: number, y: number }} at 基準点の画面位置
 * @param {{ srcY: number, srcH: number }} slice 切り出す行（上端と高さ [実画素]。sliceRows の戻り値）
 */
export function drawSpriteSlice(ctx, sprite, at, slice) {
  const { srcY, srcH } = slice;
  const { canvas, fr } = takeSprite(ctx, sprite);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(fr.f, fr.f);
  ctx.drawImage(canvas, 0, srcY, fr.w, srcH, -fr.ax, -fr.ay + srcY, fr.w, srcH);
  ctx.restore();
}

/**
 * 基準点からの縦の位置 [論理px]（上が負）の範囲 y0〜y1 を、絵の実画素の行（srcY・srcH）に直す。canvas は作らない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 * @param {number} y0 @param {number} y1
 * @returns {{ srcY: number, srcH: number }}
 */
export function sliceRows(ctx, sprite, y0, y1) {
  const w = wantOf(ctx, sprite); // 欲しい絵の寸法で求める（作らない）
  return rowsOf(place(sprite, w, w.bucket, w.px), y0, y1);
}
