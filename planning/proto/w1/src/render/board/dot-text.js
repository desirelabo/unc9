// 字を点の並びにする。16px の点字体（DotGothic16）を 8 倍で描き、字体のマス目の中心を拾う（小さく描くと点がにじむため）。
import { DOT_FONT } from '../ui/ui-tokens.js';

/** 字の高さ [点] と、1 点を何 px で描いて拾うか */
export const GLYPH_H = 18;
const K = 8;
const BASELINE = 14;
/**
 * 点を拾う位置の、マス目の左上からのずれ [px]（横・縦）。字体の線は 4px 刻みの縁を持つので、縁（0・3〜4・7）を避けた位置で拾う。
 * 縁の上で拾うと、同じ太さの線が 1 点にも 2 点にもなる（実測：2 点幅の点が 1370 → 374 に減る）
 */
const PROBE = Object.freeze({ x: 6, y: 3 });
const CACHE_MAX = 400;

/** @typedef {{ w: number, pts: readonly (readonly [number, number])[], ready: boolean }} Dots 幅 [点] と、点灯する点の位置 */

/** @type {Map<string, Dots>} */
const cache = new Map();
/** @type {HTMLCanvasElement | undefined} */
let pad;

/** 点の字体が登録され、その字の分が読み込み済みか。登録前は check が（該当なしで）true を返すので、登録の有無も見る @param {string} text */
function fontReady(text) {
  const face = DOT_FONT.split(',')[0];
  const name = face.replaceAll('"', '');
  let declared = false;
  document.fonts.forEach((f) => (declared ||= f.family.replaceAll('"', '') === name));
  return declared && document.fonts.check(`16px ${face}`, text);
}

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
  const ready = fontReady(text);
  if (hit && !ready) return hit;
  const pts = rasterize(text);
  const dots = { w: pts.w ?? 0, pts, ready };
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(text, dots);
  return dots;
}
