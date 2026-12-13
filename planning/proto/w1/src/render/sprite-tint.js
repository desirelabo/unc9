// 作り置きの絵の色の版（tint）。色相と彩度の文字列にして鍵に入れ、絵の上に色を重ねる。

/**
 * 色の版の文字列を作る。形は「色相:彩度」（例 `0:0`）。
 * @param {{ hue: number, saturation: number }} theme
 * @returns {string}
 */
export const tintOf = (theme) => `${theme.hue}:${theme.saturation}`;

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
export function applyTint(ctx, tint, layout) {
  const { hue, saturation } = parseTint(tint);
  if (saturation === 0) return;
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = saturation;
  ctx.fillStyle = `hsl(${hue}, ${Math.round(saturation * 100)}%, 50%)`;
  ctx.fillRect(-layout.ax, -layout.ay, layout.w, layout.h); // 基準点を原点にしているので、左上から全体を覆う
}
