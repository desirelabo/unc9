// 靴底の模様：足全体に敷いた丸の大きさだけで圧力を表す（halftone）。枠・輪郭線はなく、輪郭の形でクリップするだけ。
//  線画（自分）＝黒い丸。強く踏む所ほど丸が大きい。ベタ（犯人）＝黒い面に、透明な穴。強く踏む所ほど穴が小さい（白は塗らない）。
// 縁ほど模様が薄れ、位置と大きさがばらつく（輪郭をくっきりさせない）。丸の配置は手がかり・種類ごとに一度だけ作って使い回す。
import { pressureAt, scratchFactor } from '../../core/sole-trait.js';
import { OUTLINE, edgeDist, inPoly, smoothClosed } from './sole-outline.js';

/** 丸の間隔・丸の最大半径（間隔に対する比）・半径の下限（最大に対する比）。大＝結果画面、床＝プレイ中の足跡 */
const LOD = Object.freeze({
  big: { step: 0.088, rmax: 0.42, loLine: 0.2, base: 0.3 },
  floor: { step: 0.125, rmax: 0.46, loLine: 0.4, base: 0.5 },
});
const LO_STAMP = 0.3;
const INS = OUTLINE.map(([x, y]) => [x * 1.08, y * 1.04]); // 輪郭より少し外まで敷き、クリップで切り取る
/** 決まった乱数（位置で決まる 0〜1）。k は [x の係数, y の係数, 掛ける数] @param {number} x @param {number} y @param {readonly number[]} k */
const hash = (x, y, [a, b, c]) => {
  const h = Math.sin(x * a + y * b) * c;
  return h - Math.floor(h);
};
const H1 = [91.7, 47.3, 43758.5453];
const H2 = [12.9, 78.2, 24634.6345];
const H3 = [39.3, 11.1, 8942.123];

/** @typedef {import('../../core/sole-trait.js').SoleTrait} SoleTrait */
/** @typedef {'line' | 'stamp'} SoleMode */
/** @typedef {[number, number, number]} Dot  x, y, 半径 */

/**
 * (x, y) の丸の半径と、縁の弱まり fade（1＝内側、0＝輪郭）。丸が要らなければ r は 0
 * @param {{ mode: SoleMode, trait: SoleTrait, lod: 'big' | 'floor', ink: number }} o @param {number} x @param {number} y
 */
function radiusAt({ mode, trait, lod, ink }, x, y) {
  const { step, rmax: rf, loLine, base } = LOD[lod];
  const rmax = step * rf;
  const d = edgeDist(x, y);
  const fade = 0.15 + 0.85 * Math.min(1, d / 0.1) ** 1.2; // 縁ほど接地が浅く、模様が薄れる
  const p = pressureAt(x, y, trait) * (0.6 + 0.4 * Math.min(1, d / 0.07));
  const reach = lod === 'big' ? fade : 0.5 + 0.5 * fade;
  const pb = Math.min(1, base + 0.95 * p) * reach * (0.1 + 0.9 * scratchFactor(x, y, trait)) * ink;
  const line = mode === 'line';
  const lo = line ? loLine : LO_STAMP;
  const cap = line ? rmax : rmax + (step * 0.56 - rmax) * (1 - fade); // ベタは縁ほど穴が大きくなり、輪郭が崩れる
  const t = line ? pb : 1 - pb;
  const r = Math.min(cap, rmax * (lo + (1 - lo) * t ** 0.7) * (line ? 1 : 1 + 0.8 * (1 - fade)));
  return { r: r > 0.0035 ? r : 0, fade };
}

/**
 * 丸の配置を作る
 * @param {SoleMode} mode @param {SoleTrait} trait @param {'big' | 'floor'} lod @param {number} ink 濃さ（1＝くっきり、小さいほど薄れる）
 * @returns {Dot[]}
 */
function buildDots(mode, trait, lod, ink) {
  const { step } = LOD[lod];
  const opts = { mode, trait, lod, ink };
  /** @type {Dot[]} */
  const dots = [];
  let row = 0;
  for (let y = -0.9; y <= 0.92; y += step * 0.87, row++) {
    for (let x = -0.42 + (row % 2 ? step / 2 : 0); x <= 0.42; x += step) {
      if (!inPoly(INS, x, y)) continue;
      const { r, fade } = radiusAt(opts, x, y);
      if (r === 0) continue;
      const j = (1 - fade) * step * 0.4; // 縁ほど位置と大きさをばらつかせる
      const dx = (hash(x, y, H1) - 0.5) * 2 * j;
      const dy = (hash(x, y, H2) - 0.5) * 2 * j;
      dots.push([x + dx, y + dy, r * (1 + (hash(x, y, H3) - 0.5) * 0.9 * (1 - fade))]);
    }
  }
  return mode === 'stamp' ? separate(dots) : dots;
}

/** 穴が重ならないよう、近い丸どうしを縮める（重なると、穴の重なりが黒く塗り返されるため） @param {Dot[]} dots */
function separate(dots) {
  for (let i = 0; i < dots.length; i++)
    for (let j = i + 1; j < dots.length; j++) {
      const [a, b] = [dots[i], dots[j]];
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap >= a[2] + b[2]) continue;
      const k = (gap / (a[2] + b[2])) * 0.98;
      a[2] *= k;
      b[2] *= k;
    }
  return dots;
}

/** 配置の使い回し。キーは 手がかり・種類・大きさ・濃さ（4 段階に丸める） @type {Map<string, Dot[]>} */
const CACHE = new Map();
const INK_STEPS = 4;

/**
 * 靴底を、幅 約 0.65・長さ 約 1.7 の単位で描く（描画面は呼び出し側が平行移動・拡大しておく）
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ mode: SoleMode, color: string, trait: SoleTrait, lod?: 'big' | 'floor', ink?: number }} style
 */
export function paintDots(ctx, { mode, color, trait, lod = 'floor', ink = 1 }) {
  const q = Math.max(1, Math.round(Math.min(1, Math.max(0, ink)) * INK_STEPS)) / INK_STEPS;
  const key = `${mode}|${trait.bias}|${trait.scratch}|${lod}|${q}`;
  let dots = CACHE.get(key);
  if (!dots) CACHE.set(key, (dots = buildDots(mode, trait, lod, q)));
  ctx.save();
  smoothClosed(ctx, OUTLINE);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.beginPath();
  if (mode === 'stamp') ctx.rect(-1, -1.2, 2, 2.4);
  for (const [x, y, r] of dots) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill(mode === 'stamp' ? 'evenodd' : 'nonzero');
  ctx.restore();
}
