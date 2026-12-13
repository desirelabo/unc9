// 顔の描画リスト（福笑い）：faceItems が、顔（core/face.js）と表情から DrawItem[] を作る。描くのは ui-draw.js の drawItems。
// progress（0→1）で、輪郭だけの状態から、パーツが順にずれた位置へ飛んできて置かれ、完成する。
// 閃光・画面の揺れ・点滅は無い（透明度は half の 1 段だけ。置かれる瞬間の薄れ）。色は ui-tokens の白黒だけ。
import { EXPRESSIONS } from '../core/face.js';
import { browPrims, eyePrims, mouthPrims, nosePrims } from './face-parts2.js';
import { extraPrims, flairPrims } from './face-parts3.js';
import { hairPrims, shapeOf } from './face-shapes.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./face-parts2.js').Prim} Prim */
/** @typedef {import('./face-parts2.js').Pt} Pt */
/** @typedef {import('../core/face.js').Face} Face */

/** 顔の半径 = 枠の短い辺 ÷ これ（髪・驚きの線が枠からはみ出ない余白を含む） */
const FIT = 2.7;
/** パーツの定位置（顔の半径を 1 とする）と、置かれ始める progress */
const HOME = Object.freeze({
  hair: { at: [0, 0], from: 0.06 },
  nose: { at: [0, 0.2], from: 0.23 },
  mouth: { at: [0, 0.52], from: 0.33 },
  browL: { at: [-0.33, -0.3], from: 0.44 },
  browR: { at: [0.33, -0.3], from: 0.52 },
  eyeL: { at: [-0.3, -0.08], from: 0.6 },
  eyeR: { at: [0.3, -0.08], from: 0.69 },
  extra: { at: [0, 0], from: 0.79 },
});
/** 1 つのパーツが飛んでくる長さ（progress の幅）。飛び始めの大きさ。薄い間の割合 */
const PLACE = Object.freeze({ span: 0.175, startScale: 1.6, faint: 0.3, overshoot: 1.9 });
/** 塗りの走査線の高さ [px]。筆の丸の間隔は太さのこの割合 */
const FILL_STEP = 1; // 走査線の高さ [px]（画素 1 行。1 のまま）
const BRUSH_GAP = 0.4;

/** @param {number} v @param {number} a @param {number} b */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** @param {number} a @param {number} b @param {number} t */
const lerp = (a, b, t) => a + (b - a) * t;
/** 行き過ぎて戻る動き（1 回だけの伸び縮み） @param {number} u */
const easeBack = (u) => 1 + (PLACE.overshoot + 1) * (u - 1) ** 3 + PLACE.overshoot * (u - 1) ** 2;
/** 有限な数だけ通す（NaN・Infinity は 0） @param {number} v */
const fin = (v) => (Number.isFinite(v) ? v : 0);

/**
 * 画面の座標への写し：顔の中心と半径、パーツの置き場所（回転・大きさ・位置）
 * @typedef {{ cx: number, cy: number, R: number, rot: number, sc: number, ox: number, oy: number }} Xf
 */

/**
 * 局所の点を画面の座標へ
 * @param {Pt} p @param {Xf} t
 * @returns {Pt}
 */
function toScreen([x, y], t) {
  const [c, s] = [Math.cos(t.rot), Math.sin(t.rot)];
  const [lx, ly] = [(x * c - y * s) * t.sc + t.ox, (x * s + y * c) * t.sc + t.oy];
  return [t.cx + lx * t.R, t.cy + ly * t.R];
}

/**
 * 多角形の塗りを、水平の細い四角の積み重ねにする（走査線。偶奇で穴も扱う）
 * @param {Pt[]} pts @param {import('./ui-draw.js').ColorName} fill
 * @returns {DrawItem[]}
 */
function scanFill(pts, fill) {
  const ys = pts.map((p) => p[1]);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  /** @type {DrawItem[]} */
  const out = [];
  for (let row = Math.floor(top); row < Math.ceil(bottom); row++) {
    const y = row + FILL_STEP / 2; // 画素の行にそろえる（半端な位置だとにじんで灰色の縞になる）
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const [x0, x1] = [Math.round(xs[k]), Math.round(xs[k + 1])];
      if (x1 > x0) out.push({ kind: 'rect', x: x0, y: row, w: x1 - x0, h: FILL_STEP, fill });
    }
  }
  return out;
}

/**
 * 丸い筆：折れ線に沿って丸を並べる（太さは 1・2px の線では足りないため）
 * @param {Pt[]} pts 画面の座標 @param {number} wPx 太さ @param {import('./ui-draw.js').ColorName} color
 * @returns {DrawItem[]}
 */
function brushItems(pts, wPx, color) {
  const r = Math.max(wPx / 2, 0.5);
  const gap = Math.max(r * 2 * BRUSH_GAP, 0.5);
  /** @type {DrawItem[]} */
  const out = [{ kind: 'circle', x: pts[0][0], y: pts[0][1], r, fill: color }];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 1; k <= n; k++) {
      out.push({ kind: 'circle', x: lerp(a[0], b[0], k / n), y: lerp(a[1], b[1], k / n), r, fill: color });
    }
  }
  return out;
}

/**
 * 図形 1 つを DrawItem にする
 * @param {Prim} prim @param {Xf} t
 * @returns {DrawItem[]}
 */
function primItems(prim, t) {
  const unit = t.R * t.sc;
  if (prim.k === 'dot') {
    const [x, y] = toScreen([prim.x, prim.y], t);
    return [{ kind: 'circle', x, y, r: prim.r * unit, fill: prim.fill, stroke: prim.stroke, line: 'bold' }];
  }
  const pts = prim.pts.map((p) => toScreen(p, t));
  if (prim.k === 'brush') return brushItems(pts, prim.w * unit, prim.color);
  /** @type {DrawItem[]} */
  const out = prim.fill ? scanFill(pts, prim.fill) : [];
  if (prim.stroke) {
    const n = prim.open ? pts.length - 1 : pts.length;
    for (let i = 0; i < n; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      out.push({ kind: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], color: prim.stroke, line: 'bold' });
    }
  }
  return out;
}

/**
 * パーツの図形を、置き場所の写しで DrawItem にする
 * @param {Prim[]} prims @param {Xf} t
 * @returns {DrawItem[]}
 */
const partItems = (prims, t) => prims.flatMap((p) => primItems(p, t));

/**
 * 1 つのパーツを今の progress で置く（まだなら出さない）。置かれる前半は薄い（half）
 * @param {[string, Prim[]]} part [パーツの名前, 図形] @param {Face} face @param {Xf} base 顔の中心と半径
 * @param {number} progress
 * @returns {DrawItem[]}
 */
function placed([slot, prims], face, base, progress) {
  const home = HOME[/** @type {keyof typeof HOME} */ (slot)];
  const u = clamp((progress - home.from) / PLACE.span, 0, 1);
  if (u <= 0 || prims.length === 0) return [];
  const [j, fl] = [face.jit[slot], face.fly[slot]];
  const k = easeBack(u);
  const xf = {
    ...base,
    rot: lerp(fl.rot, j.rot, k),
    sc: lerp(PLACE.startScale, j.sc, clamp(u * 1.4, 0, 1)),
    ox: lerp(fl.x, home.at[0] + j.dx, k),
    oy: lerp(fl.y, home.at[1] + j.dy, k),
  };
  const items = partItems(prims, xf);
  return u < PLACE.faint ? items.map((it) => ({ ...it, alpha: /** @type {const} */ ('half') })) : items;
}

/**
 * 顔の描画リスト。progress 0 で輪郭だけ、1 で完成（範囲外・NaN は 0〜1 に丸める）。box は論理 px の枠
 * @param {Face} face core/face.js の faceOf の返り値
 * @param {'neutral' | 'worry' | 'sad' | 'surprise' | 'smirk'} expression
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {number} progress
 * @returns {DrawItem[]}
 */
export function faceItems(face, expression, box, progress) {
  const expr = EXPRESSIONS.includes(expression) ? expression : 'neutral';
  const p = clamp(fin(progress), 0, 1);
  const [w, h] = [Math.max(0, fin(box.w)), Math.max(0, fin(box.h))];
  const base = {
    cx: fin(box.x) + w / 2,
    cy: fin(box.y) + h / 2,
    R: Math.min(w, h) / FIT,
    rot: 0,
    sc: 1,
    ox: 0,
    oy: 0,
  };
  if (base.R <= 0) return [];
  const outline = {
    k: /** @type {const} */ ('poly'),
    pts: shapeOf(face.shape),
    fill: /** @type {const} */ ('plate'),
    stroke: /** @type {const} */ ('ink'),
  };
  const parts = {
    hair: hairPrims(face.hair),
    nose: nosePrims(face.nose),
    mouth: mouthPrims(expr),
    browL: browPrims(face.brow, expr, -1),
    browR: browPrims(face.brow, expr, 1),
    eyeL: eyePrims(face.eye, expr, -1),
    eyeR: eyePrims(face.eye, expr, 1),
    extra: extraPrims(face.extra),
  };
  const items = partItems([outline], base);
  for (const part of Object.entries(parts)) items.push(...placed(part, face, base, p));
  if (p >= HOME.extra.from) {
    const flair = partItems(flairPrims(expr), base);
    items.push(
      ...(p < HOME.extra.from + PLACE.span
        ? flair.map((it) => ({ ...it, alpha: /** @type {const} */ ('half') }))
        : flair),
    );
  }
  return items;
}
