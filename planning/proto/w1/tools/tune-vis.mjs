// 「画面で他の人に隠れていない人」を数える（純粋関数）。紛らわしさの抜け道（人を重ねて隠す）をふさぐ。
import { toCamera, wallsAt } from '../src/core/course.js';
import { CAMERA, PERSON_BODY } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { lineOfSight } from '../src/core/sight.js';

/** これより奥の人は見えていない扱い [m] */
const MAX_DEPTH = 14;
/** 手前の人にこの割合以上覆われたら隠れている */
const HIDDEN_RATIO = 0.6;

/** 胴体の画面上の長方形 */
function bodyRect(x, dz) {
  const f = project(x, dz);
  if (!f) return null;
  const w = PERSON_BODY.halfWidth * f.scale;
  const h = PERSON_BODY.height * f.scale;
  return { l: f.sx - w, r: f.sx + w, t: f.sy - h, b: f.sy };
}

/** 2つの長方形の重なりの面積 */
function overlap(a, b) {
  const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
  const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * 弧長 lo〜hi が、ひとつの直線の区間の中に収まるか（区間がないホームは全体が直線）。
 * 直線の区間の中なら壁は一定で、目と点を結ぶ線も壁の内側に収まる（毎フレームの見通し計算を省くため）。
 * @param {import('../src/core/types.js').Course} course
 * @param {number} lo
 * @param {number} hi
 * @returns {boolean}
 */
function onStraight(course, lo, hi) {
  if (course.segments.length === 0) return true;
  let s0 = 0;
  for (const seg of course.segments) {
    const s1 = s0 + seg.length;
    if (lo >= s0 && hi < s1) return seg.kind === 'straight';
    s0 = s1;
  }
  return false;
}

/**
 * プレイヤーの目から、点 (z, x) が壁に遮られず見えるか（角の向こうは false）。
 * 目と点が同じ直線の区間にあるときは、点の横位置が壁の内側かだけを見る（lineOfSight と同じ結果になる）。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'course'>} state
 * @param {number} z  弧長 s [m]
 * @param {number} x  横位置 [m]
 * @returns {boolean}
 */
export function seenFrom(state, z, x) {
  const { course, player } = state;
  if (!onStraight(course, Math.min(player.z, z), Math.max(player.z, z))) {
    return lineOfSight(course, { s: player.z, x: player.x }, z, x);
  }
  const walls = wallsAt(course, z);
  return (walls.left === null || x >= walls.left) && x <= walls.right;
}

/**
 * 見える範囲にいる人の長方形を、手前から順に並べる。
 * 人の位置（弧長 s と横位置 x）はカメラ基準（目の向き）に直してから投影する。直線なら従来と同じ値になる。
 * 壁に遮られた人は、重なりを数える前に除く。
 */
function sortedRects(state) {
  const list = [];
  const eye = { s: state.player.z, x: state.player.x };
  for (const p of state.people) {
    const cam = toCamera(state.course, eye, p.z, p.x);
    const near = cam.dz >= CAMERA.near && cam.dz <= MAX_DEPTH;
    const rect = near && seenFrom(state, p.z, p.x) ? bodyRect(cam.x, cam.dz) : null;
    if (rect) list.push({ id: p.id, dz: cam.dz, rect, area: (rect.r - rect.l) * (rect.b - rect.t) });
  }
  return list.sort((a, b) => a.dz - b.dz);
}

/**
 * 他の人に隠れていない人の id を返す。手前の各人との重なりの合計で近似する。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'people' | 'course'>} state
 * @returns {Set<number>}
 */
export function visiblePeople(state) {
  const list = sortedRects(state);
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    let covered = 0;
    for (let j = 0; j < i; j++) covered += overlap(list[i].rect, list[j].rect);
    if (covered < HIDDEN_RATIO * list[i].area) seen.add(list[i].id);
  }
  return seen;
}
