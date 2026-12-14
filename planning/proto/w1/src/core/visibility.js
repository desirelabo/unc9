// 画面での「見え方」の共通部品（純粋関数）。胴体の長方形・重なりの面積・手前の人に覆われて隠れる判定。
// 調整の道具（tools/tune-vis.mjs）が同じ判定を使うために、ここに 1 つだけ置く。
import { PERSON_BODY } from './constants.js';
import { project } from './perspective.js';

/** 手前の人にこの割合（面積の合計 ÷ 自分の面積）以上覆われた人は隠れている */
const HIDDEN_RATIO = 0.6;

/** @typedef {{ l: number, r: number, t: number, b: number }} Rect 画面上の長方形（左・右・上・下） */

/**
 * 人の胴体の画面上の長方形。画面の手前すぎると null。
 * @param {number} x カメラ基準の横位置 [m]
 * @param {number} dz 目からの前方距離 [m]
 * @returns {Rect | null}
 */
export function bodyRect(x, dz) {
  const f = project(x, dz);
  if (!f) return null;
  const w = PERSON_BODY.halfWidth * f.scale;
  const h = PERSON_BODY.height * f.scale;
  return { l: f.sx - w, r: f.sx + w, t: f.sy - h, b: f.sy };
}

/** 長方形の面積 @param {Rect} r @returns {number} */
export function rectArea(r) {
  return (r.r - r.l) * (r.b - r.t);
}

/** 2 つの長方形の重なりの面積 @param {Rect} a @param {Rect} b @returns {number} */
export function overlap(a, b) {
  const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
  const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * 手前の人に覆われる面積の合計 covered が、長方形 rect の HIDDEN_RATIO 以上なら隠れている。
 * @param {number} covered 手前の人が rect を覆う面積の合計
 * @param {Rect} rect 隠れるかを調べる人の胴体の長方形
 * @returns {boolean}
 */
export function isHidden(covered, rect) {
  return covered >= HIDDEN_RATIO * rectArea(rect);
}
