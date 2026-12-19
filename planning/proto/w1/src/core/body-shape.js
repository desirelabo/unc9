// 人の体型（純粋関数）。身長・太さ・肩と腰の張りを、相関つきの分布から人ごとに決める（H2）。
// 群衆と犯人は同じ関数を通す（kind を受け取らない）。id とシードだけで決まり、乱数の列は使わない。
import { hash01 } from './body.js';

/** 体型クラスの数（太さ 3 段 × 肩か腰が張るか 2 型）。絵の作り置きの種類数を決める */
export const SHAPE_CLASSES = 6;
/** 身長と太さの相関（背が高いほど少し太い）。仮の係数で、見た目で調整する */
const CORR = 0.35;
/** 身長の個人差（標準偏差の割合）と、身長倍率の下限・上限 */
const HEIGHT = Object.freeze({ sd: 0.045, min: 0.88, max: 1.12 });
/** 太さのクラス境界（標準偏差の倍率）。この内側が中、外側が細／太 */
const GIRTH_EDGE = 0.45;
/** Irwin–Hall（一様 4 個の和）を標準正規に近づける。分散 4/12 */
const IH_SD = Math.sqrt(4 / 12);

/**
 * 人 id・シード・番号から決まる標準正規に近い値（平均 0・標準偏差 1、範囲は約 ±3.5）
 * @param {number} id @param {number} seed @param {number} axis
 */
function gauss(id, seed, axis) {
  let sum = 0;
  for (let i = 0; i < 4; i++) sum += hash01(id, seed, 300 + axis * 4 + i);
  return (sum - 2) / IH_SD;
}

/**
 * 人の体型。scale は身長の倍率（1 が平均）、cls は絵のクラス（0〜SHAPE_CLASSES-1）、flip は描くときの左右反転（±1）。
 * cls = 太さ（0 細・1 中・2 太）×2 + 型（0 腰が張る・1 肩が張る）。
 * @param {{ id: number }} p
 * @param {number} seed
 * @returns {{ scale: number, cls: number, flip: 1 | -1 }}
 */
export function bodyShapeOf(p, seed) {
  const zH = gauss(p.id, seed, 0);
  const zW = CORR * zH + Math.sqrt(1 - CORR * CORR) * gauss(p.id, seed, 1);
  const zT = gauss(p.id, seed, 2);
  const scale = Math.min(HEIGHT.max, Math.max(HEIGHT.min, 1 + HEIGHT.sd * zH));
  const girth = zW < -GIRTH_EDGE ? 0 : zW > GIRTH_EDGE ? 2 : 1;
  const flip = hash01(p.id, seed, 399) < 0.5 ? -1 : 1; // 左右反転で見た目を倍にする（絵は作り増やさない）
  return { scale, cls: girth * 2 + (zT > 0 ? 1 : 0), flip };
}
