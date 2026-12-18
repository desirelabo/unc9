// 作り置きの絵の種類ごとの描き方（painter）の登録と、絵の canvas の大きさ・基準点の位置。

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

/**
 * キャンバスの大きさと、基準点の位置（ぼかしがはみ出す分の余白つき）
 * @param {string} kind @param {number} size @param {number} blur
 */
export function layoutOf(kind, size, blur) {
  const b = painterOf(kind).bounds(size);
  const pad = Math.ceil(blur * 3) + 2;
  return {
    w: Math.ceil(b.l + b.r) + 2 * pad,
    h: Math.ceil(b.u + b.d) + 2 * pad,
    ax: b.l + pad,
    ay: b.u + pad,
  };
}

/** 種類の描き方（未登録なら四角） @param {string} kind */
export const painterOf = (kind) => painters.get(kind) ?? FALLBACK;
