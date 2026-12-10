// ぼかし済みの絵（スプライト）の使い回し。ctx.filter は絵を作るときに一度だけ使い、毎フレームは drawImage だけにする。

const STEP = 4; // 大きさの刻み [px]
const LIMIT = 300; // 保存数の上限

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
 * @param {(w: number, h: number) => OffscreenCanvas} [makeCanvas]
 * @param {number} [limit]
 */
export function createSpriteCache(makeCanvas = (w, h) => new OffscreenCanvas(w, h), limit = LIMIT) {
  /** @type {Map<string, OffscreenCanvas>} */
  const store = new Map();
  return {
    /** @param {string} kind @param {number} size @param {number} blur */
    get(kind, size, blur) {
      const bucket = bucketOf(size);
      const px = Math.max(0, Math.round(blur));
      const key = `${kind}|${bucket}|${px}`;
      const hit = store.get(key);
      if (hit) return hit;
      const { w, h, ax, ay } = layoutOf(kind, bucket, px);
      const canvas = makeCanvas(w, h);
      const ctx = /** @type {CanvasRenderingContext2D} */ (/** @type {unknown} */ (canvas.getContext('2d')));
      ctx.filter = px > 0 ? `blur(${px}px)` : 'none';
      ctx.translate(ax, ay);
      (painters.get(kind) ?? FALLBACK).paint(ctx, bucket);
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
 * キャッシュの絵を画面に置く。絵は実画素（devicePixelRatio 倍）で作り、ぼかしの px も実画素で効かせる
 * （これまでの ctx.filter と同じ見た目）。大きさの丸め分は拡大縮小で合わせる。画面の ctx.filter は使わない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, size: number, blur: number }} sprite size は実際の大きさ [論理px]
 * @param {{ x: number, y: number, alpha?: number, angle?: number }} at 基準点の画面位置
 */
export function drawSprite(ctx, sprite, at) {
  const dpr = ctx.getTransform().a;
  const real = sprite.size * dpr;
  const bucket = bucketOf(real);
  const px = Math.max(0, Math.round(sprite.blur));
  const canvas = sharedCache().get(sprite.kind, bucket, px);
  const { ax, ay } = layoutOf(sprite.kind, bucket, px);
  const f = real / bucket / dpr;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.angle ?? 0);
  ctx.scale(f, f);
  ctx.globalAlpha = at.alpha ?? 1;
  ctx.drawImage(canvas, -ax, -ay);
  ctx.restore();
}
