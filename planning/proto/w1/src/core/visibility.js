// 画面での「見え方」の共通部品（純粋関数）。胴体の長方形・重なりの面積・手前の人に覆われて隠れる判定。
// HUD のヒント（render/hud-model.js）と調整の道具（tools/tune-vis.mjs）が同じ判定を使うために、ここに 1 つだけ置く。
import { CAMERA, CLUE, PERSON_BODY } from './constants.js';
import { toCamera } from './course.js';
import { project } from './perspective.js';
import { lineOfSight } from './sight.js';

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

/**
 * 犯人より手前にいて、見えている人が、犯人の胴体の長方形を覆う面積の合計。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {import('./types.js').Person} culprit
 * @param {number} culpritDz 犯人までの前方距離 [m]
 * @param {Rect} rect 犯人の胴体の長方形
 * @returns {number}
 */
function coveredBy(state, culprit, culpritDz, rect) {
  const { player, people, course } = state;
  const eye = { s: player.z, x: player.x };
  let covered = 0;
  for (const p of people) {
    if (p === culprit) continue;
    const c = toCamera(course, eye, p.z, p.x);
    const r = c.dz >= CAMERA.near && c.dz < culpritDz ? bodyRect(c.x, c.dz) : null;
    if (r && lineOfSight(course, eye, p.z, p.x)) covered += overlap(rect, r);
  }
  return covered;
}

/**
 * 画面で見えている犯人までの前方距離 [m]。壁に遮られている・手前の人に覆われている・CLUE.range より遠い・
 * 近すぎるときは null。ヒント表示だけの判定で、見抜き（sim.js の clueGain）はこれを使わない。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @returns {number | null}
 */
export function visibleCulpritDz(state) {
  const { player, people, course } = state;
  const eye = { s: player.z, x: player.x };
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return null;
  const cam = toCamera(course, eye, culprit.z, culprit.x);
  if (cam.dz < CAMERA.near || cam.dz > CLUE.range) return null;
  const rect = bodyRect(cam.x, cam.dz);
  if (!rect || !lineOfSight(course, eye, culprit.z, culprit.x)) return null;
  return isHidden(coveredBy(state, culprit, cam.dz, rect), rect) ? null : cam.dz;
}
