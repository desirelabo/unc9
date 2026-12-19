// 字を点の並びにする。16px の点字体（DotGothic16）を 8 倍で描き、字体のマス目の中心を拾う（小さく描くと点がにじむため）。
import { DOT_FONT } from '../ui/ui-tokens.js';

/** 字の高さ [点] と、1 点を何 px で描いて拾うか */
export const GLYPH_H = 18;
const K = 8;
const BASELINE = 14;
/** マス目の中心までのずれ [px]（横・縦） */
const PROBE = Object.freeze({ x: 8, y: 11 });
const CACHE_MAX = 400;

/** @typedef {{ w: number, pts: readonly (readonly [number, number])[], ready: boolean }} Dots 幅 [点] と、点灯する点の位置 */

/** @type {Map<string, Dots>} */
const cache = new Map();
/** @type {HTMLCanvasElement | undefined} */
let pad;

/** 半角か（幅が全角の半分の字） @param {string} ch */
const isHalf = (ch) => ch.charCodeAt(0) < 0x100;

/** 字の幅の見積もり [点]（描く環境が無いとき＝テスト） @param {string} text */
const estimate = (text) => [...text].reduce((w, ch) => w + (isHalf(ch) ? 8 : 16), 1);

/** @param {string} text @returns {Dots['pts'] & { w?: number }} */
function rasterize(text) {
  pad ??= document.createElement('canvas');
  const ctx = /** @type {CanvasRenderingContext2D} */ (pad.getContext('2d', { willReadFrequently: true }));
  const font = `${16 * K}px ${DOT_FONT}`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width / K) + 1;
  pad.width = w * K + PROBE.x * 2; // 大きさを変えると字の設定も消えるので、入れ直す
  pad.height = GLYPH_H * K + PROBE.y * 2;
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 0, BASELINE * K);
  const { data, width } = ctx.getImageData(0, 0, pad.width, pad.height);
  /** @type {[number, number][] & { w?: number }} */
  const pts = [];
  for (let i = 0; i < w * GLYPH_H; i++) {
    const [x, y] = [i % w, Math.floor(i / w)];
    if (data[((y * K + PROBE.y) * width + x * K + PROBE.x) * 4 + 3] > 128) pts.push([x, y]);
  }
  pts.w = w;
  return pts;
}

/**
 * 字を点の並びにする（作り置きつき）。字体が読めるまでは代わりの字で出し、読めたら作り直す。
 * @param {string} text
 * @returns {Dots}
 */
export function dotsOf(text) {
  const hit = cache.get(text);
  if (hit?.ready) return hit;
  if (typeof document === 'undefined' || !document.fonts) return { w: estimate(text), pts: [], ready: false };
  const ready = document.fonts.check(`16px ${DOT_FONT.split(',')[0]}`, text);
  if (hit && !ready) return hit;
  const pts = rasterize(text);
  const dots = { w: pts.w ?? 0, pts, ready };
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(text, dots);
  return dots;
}
