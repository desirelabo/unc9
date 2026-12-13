// ぼかし済みの絵（スプライト）の使い回し。ctx.filter は絵を作るときに一度だけ使い、毎フレームは drawImage だけにする。
// 色の版（tint）と DPR は、絵を作るときのキーに入る（版や DPR が変われば別の絵として作り直す）。
import { THEME } from './palette.js';
import { paintBlurred } from './blur.js';

const STEP = 4; // 大きさの刻み [px]
const LIMIT = 300; // 保存数の上限
const MAX_BUCKET = 256; // 実画素の上限。大きい絵はこの大きさで作り、拡大して置く（作り置きと描画の負担を抑える）

/**
 * 色の版の文字列を作る。形は「色相:彩度」（例 `0:0`）。既定は palette.js の THEME から作る。
 * @param {{ hue: number, saturation: number }} theme
 * @returns {string}
 */
export const tintOf = (theme) => `${theme.hue}:${theme.saturation}`;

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

/**
 * @typedef {object} Painter
 * @property {(size: number) => { l: number, r: number, u: number, d: number }} bounds 基準点から各方向へ絵が広がる量 [px]
 * @property {(ctx: CanvasRenderingContext2D, size: number) => void} paint 基準点を原点として描く
 */

/** @type {Map<string, Painter>} */
const painters = new Map();

/** 絵の種類ごとの描き方を登録する（種類名は完全一致。smudge のように幅を含めてよい）
 * @param {string} kind @param {Painter} painter */
export function registerPainter(kind, painter) {
  painters.set(kind, painter);
}

/** @type {Painter} */
const FALLBACK = {
  bounds: (s) => ({ l: s / 2, r: s / 2, u: s / 2, d: s / 2 }),
  paint: (ctx, s) => ctx.fillRect(-s / 2, -s / 2, s, s),
};

/** @param {number} size */
const bucketOf = (size) => Math.max(STEP, Math.round(size / STEP) * STEP);

/**
 * キャンバスの大きさと、基準点の位置（ぼかしがはみ出す分の余白つき）
 * @param {string} kind @param {number} size @param {number} blur
 */
function layoutOf(kind, size, blur) {
  const b = (painters.get(kind) ?? FALLBACK).bounds(size);
  const pad = Math.ceil(blur * 3) + 2;
  return {
    w: Math.ceil(b.l + b.r) + 2 * pad,
    h: Math.ceil(b.u + b.d) + 2 * pad,
    ax: b.l + pad,
    ay: b.u + pad,
  };
}

/**
 * 色の版の文字列「色相:彩度」を、色相（度）と彩度（0〜1）に読む
 * @param {string} tint
 */
function parseTint(tint) {
  const [hue, saturation] = tint.split(':').map(Number);
  return { hue, saturation };
}

/**
 * painter で描いた絵の上に色を重ねる。source-atop なので、絵のある画素だけが色づく。
 * 彩度 0 のときは何もしない（描いた画素は変わらない）。色はぼかした後に重ねるので、先に ctx.filter を切る。
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} tint
 * @param {{ w: number, h: number, ax: number, ay: number }} layout
 */
function applyTint(ctx, tint, layout) {
  const { hue, saturation } = parseTint(tint);
  if (saturation === 0) return;
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = saturation;
  ctx.fillStyle = `hsl(${hue}, ${Math.round(saturation * 100)}%, 50%)`;
  ctx.fillRect(-layout.ax, -layout.ay, layout.w, layout.h); // 基準点を原点にしているので、左上から全体を覆う
}

/**
 * @param {(w: number, h: number) => OffscreenCanvas} [makeCanvas]
 * @param {number} [limit]
 */
export function createSpriteCache(makeCanvas = (w, h) => new OffscreenCanvas(w, h), limit = LIMIT) {
  /** @type {Map<string, OffscreenCanvas>} */
  const store = new Map();
  return {
    /**
     * @param {string} kind @param {number} size @param {number} blur
     * @param {string} [tint] 色の版（省略時は setSpriteTint で設定した版）
     */
    get(kind, size, blur, tint = currentTint) {
      const bucket = bucketOf(size);
      const px = Math.max(0, Math.round(blur));
      const key = `${kind}|${bucket}|${px}|${tint}`;
      const hit = store.get(key);
      if (hit) {
        // 使った絵を最後に並べ直す（上限を超えたときは、いちばん長く使っていない絵から捨てる）
        store.delete(key);
        store.set(key, hit);
        return hit;
      }
      const layout = layoutOf(kind, bucket, px);
      const canvas = makeCanvas(layout.w, layout.h);
      const ctx = /** @type {CanvasRenderingContext2D} */ (/** @type {unknown} */ (canvas.getContext('2d')));
      // ctx.filter が効かない端末（iPhone の Safari）は、blur.js が shadowBlur で代わりにぼかす
      paintBlurred(canvas, px, { make: makeCanvas, x: layout.ax, y: layout.ay }, (pen) => {
        (painters.get(kind) ?? FALLBACK).paint(pen, bucket);
      });
      applyTint(ctx, tint, layout);
      store.set(key, canvas);
      if (store.size > limit) store.delete(/** @type {string} */ (store.keys().next().value));
      return canvas;
    },
    size: () => store.size,
  };
}

/** @type {ReturnType<typeof createSpriteCache> | null} */
let shared = null;
const sharedCache = () => (shared ??= createSpriteCache());

/**
 * 絵を置く倍率・大きさ・余白（drawSprite と drawSpriteSlice で共通）。画素比は setSpriteDpr か ctx の変形から読む。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 */
function frameOf(ctx, sprite) {
  const dpr = currentDpr ?? ctx.getTransform().a;
  const real = sprite.size * dpr;
  const bucket = bucketOf(Math.min(real, MAX_BUCKET)); // 上限を超える絵は上限の大きさで作って拡大する
  const k = real > MAX_BUCKET ? real / bucket : 1; // 拡大率（上限以下では 1 のまま＝従来どおり）
  const px = Math.max(0, Math.round(sprite.blur / k));
  return { bucket, px, f: real / bucket / dpr, ...layoutOf(sprite.kind, bucket, px) };
}

/**
 * キャッシュの絵を画面に置く。絵は実画素（devicePixelRatio 倍）で作り、ぼかしの px も実画素で効かせる
 * （これまでの ctx.filter と同じ見た目）。大きさの丸め分は拡大縮小で合わせる。画面の ctx.filter は使わない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite size は実際の大きさ [論理px]
 * @param {{ x: number, y: number, alpha?: number, angle?: number }} at 基準点の画面位置
 */
export function drawSprite(ctx, sprite, at) {
  const fr = frameOf(ctx, sprite);
  const canvas = sharedCache().get(sprite.kind, fr.bucket, fr.px);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.angle ?? 0);
  ctx.scale(fr.f, fr.f);
  ctx.globalAlpha = at.alpha ?? 1;
  ctx.drawImage(canvas, -fr.ax, -fr.ay);
  ctx.restore();
}

/**
 * 絵の縦の一部（実画素の行 srcY〜srcY+srcH）を、1 回の drawImage（9 引数）で置く。clip は使わない。
 * 位置・倍率は drawSprite と同じ。帯に分けて描くときに使う（行は sliceRows で求める）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 * @param {{ x: number, y: number }} at 基準点の画面位置
 * @param {{ srcY: number, srcH: number }} slice 切り出す行（上端と高さ [実画素]。sliceRows の戻り値）
 */
export function drawSpriteSlice(ctx, sprite, at, slice) {
  const { srcY, srcH } = slice;
  const fr = frameOf(ctx, sprite);
  const canvas = sharedCache().get(sprite.kind, fr.bucket, fr.px);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(fr.f, fr.f);
  ctx.drawImage(canvas, 0, srcY, fr.w, srcH, -fr.ax, -fr.ay + srcY, fr.w, srcH);
  ctx.restore();
}

/**
 * 基準点からの縦の位置 [論理px]（上が負）の範囲 y0〜y1 を、絵の実画素の行に直す（drawSpriteSlice の srcY・srcH）。
 * 範囲は絵の高さの内側に収める。canvas は作らない（キャッシュを読まない）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite
 * @param {number} y0 @param {number} y1
 * @returns {{ srcY: number, srcH: number }}
 */
export function sliceRows(ctx, sprite, y0, y1) {
  const fr = frameOf(ctx, sprite);
  const top = Math.min(fr.h, Math.max(0, Math.round(fr.ay + y0 / fr.f)));
  const bottom = Math.min(fr.h, Math.max(0, Math.round(fr.ay + y1 / fr.f)));
  return { srcY: top, srcH: bottom - top };
}
