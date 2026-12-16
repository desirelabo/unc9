// 画面での「見え方」の共通部品（純粋関数）。胴体の長方形・重なりの面積・手前の人に覆われて隠れる判定。
// 調整の道具（tools/tune-vis.mjs）が同じ判定を使うために、ここに 1 つだけ置く。
import { PERSON_BODY } from './constants.js';
import { project } from './perspective.js';

/** 手前の人にこの割合（面積の合計 ÷ 自分の面積）以上覆われた人は隠れている */
const HIDDEN_RATIO = 0.6;

/**
 * 絵が胴体の矩形より横へはみ出す分（体の高さに対する割合）。ダウンの腕 0.06・傘 0.08・かがみの膝 0.10 のうち、
 * 傘までを覆う（SA-17 の測定）。タップの判定と指名の枠は、この分を足した絵の外形（paintRect）を使う。隠れ判定は従来の胴体の矩形のまま
 */
export const PAINT_PAD = 0.08;

/** @typedef {{ l: number, r: number, t: number, b: number }} Rect 画面上の長方形（左・右・上・下） */

/**
 * 人の胴体の画面上の長方形。画面の手前すぎると null。
 * @param {number} x カメラ基準の横位置 [m]
 * @param {number} dz 目からの前方距離 [m]
 * @param {number} [zoom] 人の大きさの倍率（小・中・大。省略時は 1）
 * @returns {Rect | null}
 */
export function bodyRect(x, dz, zoom = 1) {
  const f = project(x, dz);
  if (!f) return null;
  const w = PERSON_BODY.halfWidth * f.scale * zoom;
  const h = PERSON_BODY.height * f.scale * zoom;
  return { l: f.sx - w, r: f.sx + w, t: f.sy - h, b: f.sy };
}

/**
 * 絵の外形の半幅 [px]。矩形の半幅に PAINT_PAD を足したもの。矩形・枠・種明かしの避けの横幅は、すべてここから引く。
 * @param {number} scale project の scale @param {number} [zoom] 人の大きさの倍率
 */
export const paintHalfWidth = (scale, zoom = 1) =>
  (PERSON_BODY.halfWidth + PAINT_PAD * PERSON_BODY.height) * scale * zoom;

/**
 * 絵の外形の画面上の長方形（胴体の矩形を横へ PAINT_PAD 広げたもの）。手前すぎると null。
 * @param {number} x @param {number} dz @param {number} [zoom] @returns {Rect | null}
 */
export function paintRect(x, dz, zoom = 1) {
  const f = project(x, dz);
  if (!f) return null;
  const w = paintHalfWidth(f.scale, zoom);
  return { l: f.sx - w, r: f.sx + w, t: f.sy - PERSON_BODY.height * f.scale * zoom, b: f.sy };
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

/**
 * 手前の人に隠れている人の id。手前から順に調べ、隠れていない手前の人だけが覆う（隠れた人は後ろの人を覆わない）。
 * @param {{ id: number, dz: number, rect: Rect }[]} items 人ごとの前方距離と胴体の長方形
 * @returns {Set<number>}
 */
export function hiddenIds(items) {
  const hidden = new Set();
  /** @type {Rect[]} */
  const clear = [];
  for (const it of [...items].sort((a, b) => a.dz - b.dz)) {
    const covered = clear.reduce((sum, r) => sum + overlap(it.rect, r), 0);
    if (isHidden(covered, it.rect)) hidden.add(it.id);
    else clear.push(it.rect);
  }
  return hidden;
}
