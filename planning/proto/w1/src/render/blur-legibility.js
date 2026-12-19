// ぼけたときの人の読みやすさ（純粋な計算。DOM に触れない）。ピント遊びの根幹（ぼけても人と読め、別の人と読める）を数で確かめる（H4）。
// 体型クラスの影絵を、ぼかしたうえで「行ごとの幅の分布」にして比べる。低周波の特徴（頭・肩・腰・脚の太さの並び）だけを見る。
import { TOTAL, bodyParts, boundsOf, toneOf } from './person-form.js';
import { boxBlur, distanceField, shadePerson } from './person-shade.js';

/** 調べる大きさ（PERSON_BODY.height の倍率 [px]）と、幅を測る行の数 */
const SIZE = 128;
const ROWS = 25;

/**
 * 体型クラスの影絵（不透明度 0〜1）を、半径 blur（総身長 H に対する比）でぼかしたもの。
 * @param {number} cls @param {number} blur H に対するぼかし半径の比（0 でぼかさない）
 */
function silhouette(cls, blur) {
  const b = boundsOf(SIZE);
  const grid = { w: Math.ceil(b.l + b.r), h: Math.ceil(b.u + b.d), ax: Math.ceil(b.l), ay: Math.ceil(b.u) };
  const alpha = distanceField(bodyParts(SIZE, 0, cls), grid).map((d) => Math.min(1, Math.max(0, 0.5 - d)));
  const r = Math.round(blur * TOTAL * SIZE);
  return { grid, a: r > 0 ? boxBlur(alpha, grid, r) : alpha };
}

/**
 * 行ごとの幅の分布（頭頂から足元まで ROWS 行、総身長 H で割った幅）。
 * @param {number} cls @param {number} blur
 * @returns {number[]}
 */
export function widthProfile(cls, blur) {
  const { grid, a } = silhouette(cls, blur);
  const H = TOTAL * SIZE;
  const top = grid.ay - H; // 頭頂の行（基準点は足元）
  return Array.from({ length: ROWS }, (_, k) => {
    const y = Math.round(top + ((k + 0.5) / ROWS) * H);
    let sum = 0;
    for (let x = 0; x < grid.w; x++) sum += a[Math.min(grid.h - 1, Math.max(0, y)) * grid.w + x];
    return sum / H;
  });
}

/**
 * 2 つの分布の違い（平均の絶対差を、平均の幅で割る）。0 で同じ。
 * @param {number[]} p @param {number[]} q
 */
function profileGap(p, q) {
  const mean = (p.reduce((s, v) => s + v, 0) + q.reduce((s, v) => s + v, 0)) / (2 * ROWS);
  return p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / ROWS / mean;
}

/** @type {Map<number, { coat: number, trousers: number }>} */
const lumaCache = new Map();

/**
 * 体型クラスの服の明るさ（実際に描いた灰色の平均。上着は胸まわり、ズボンは腿からすね）。
 * ぼかしても平均の明るさは変わらないので、ぼけに強い手がかりになる。
 * @param {number} cls
 */
export function lumaOf(cls) {
  const hit = lumaCache.get(cls);
  if (hit) return hit;
  const b = boundsOf(SIZE);
  const grid = { w: Math.ceil(b.l + b.r), h: Math.ceil(b.u + b.d), ax: Math.ceil(b.l), ay: Math.ceil(b.u) };
  const H = TOTAL * SIZE;
  const px = shadePerson(bodyParts(SIZE, 0, cls), grid, { H, lw: 2, hairLow: 0.5, tone: toneOf(cls) });
  const band = (/** @type {number} */ f0, /** @type {number} */ f1) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.round(grid.ay - H * (1 - f0)); j < Math.round(grid.ay - H * (1 - f1)); j++) {
      for (let i = 0; i < grid.w; i++) {
        const k = (j * grid.w + i) * 4;
        if (px[k + 3] > 250) {
          sum += px[k];
          n++;
        }
      }
    }
    return sum / n;
  };
  const luma = { coat: band(0.2, 0.4), trousers: band(0.7, 0.92) };
  lumaCache.set(cls, luma);
  return luma;
}

/**
 * 2 クラスの違い（影絵の分布の違い ＋ 服の明るさの違い）。0 で見分けがつかない。
 * 明るさの違いは、上着とズボンそれぞれの描いた灰色の平均の差を、平均で割った値の和。
 * @param {number} a @param {number} b @param {number} blur
 */
function classGap(a, b, blur) {
  const shape = profileGap(widthProfile(a, blur), widthProfile(b, blur));
  const ta = lumaOf(a);
  const tb = lumaOf(b);
  const rel = (/** @type {number} */ x, /** @type {number} */ y) => Math.abs(x - y) / ((x + y) / 2);
  return shape + rel(ta.coat, tb.coat) + rel(ta.trousers, tb.trousers);
}

/**
 * 頭・肩・脚の骨格（ぼけた影絵でも「人」と読める手がかり）。肩幅÷頭幅、脚の幅÷肩幅。
 * 人の形なら、肩は頭の 2 倍以上で、脚は肩より細い。
 * @param {number[]} profile widthProfile の結果
 * @returns {{ shoulderOverHead: number, legOverShoulder: number }}
 */
export function skeletonOf(profile) {
  const max = (/** @type {number} */ a, /** @type {number} */ b) => Math.max(...profile.slice(a, b));
  const mean = (/** @type {number} */ a, /** @type {number} */ b) =>
    profile.slice(a, b).reduce((s, v) => s + v, 0) / (b - a);
  return { shoulderOverHead: max(5, 9) / max(0, 4), legOverShoulder: mean(18, 24) / max(5, 9) };
}

/**
 * クラスの組のうち、いちばん近い（見分けにくい）組。
 * @param {number[]} classes 比べるクラス
 * @param {number} blur
 * @returns {{ gap: number, pair: [number, number] }}
 */
export function nearestPair(classes, blur) {
  /** @type {{ gap: number, pair: [number, number] }} */
  let best = { gap: Infinity, pair: [classes[0], classes[0]] };
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      const gap = classGap(classes[i], classes[j], blur);
      if (gap < best.gap) best = { gap, pair: [classes[i], classes[j]] };
    }
  }
  return best;
}
