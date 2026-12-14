// 「画面で他の人に隠れていない人」「見えている床の物」を数える（純粋関数）。
// 紛らわしさの抜け道（人を重ねて隠す）をふさぎ、床の物は手前の人の下半身に隠れるとして判定する。
import { isStraightSpan, toCamera, wallsAt } from '../src/core/course.js';
import { CAMERA } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { lineOfSight } from '../src/core/sight.js';
import { bodyRect, isHidden, overlap, rectArea } from '../src/core/visibility.js';

/** これより奥の人は見えていない扱い [m] */
const MAX_DEPTH = 14;
/** 床の物が見えている奥行き [m]（目からの距離）。カメラの手前の限界 0.5m より近い物は見えない */
const ITEM_SEEN = Object.freeze({ near: 0.5, far: 6 });
/** 床の物 1 つの画面上の半分の大きさ [px]（scale 倍）。item.js の絵（幅 56px・高さ約 34px の 1 倍）に合わせる */
const ITEM_BODY = Object.freeze({ halfWidth: 24, halfHeight: 14 });
/** 物の面積の割合以上が手前の人の下半身に覆われたら隠れている */
const ITEM_HIDDEN_RATIO = 0.5;

/** @param {number} v @param {number} lo @param {number} hi */
export const within = (v, lo, hi) => v >= lo && v <= hi;

/**
 * 基準の点 anchor の周りの窓 win（奥行き zMin〜zMax・横 ±x）に、見えている人（seen の id）が何人いるか（anchor 自身を含む）。
 * 犯人の紛らわしさ（tune-bot）と、最新の擬態の紛らわしさ（tune-lib）で同じ数え方を使う。
 * @param {Array<{ id: number, z: number, x: number }>} people
 * @param {Set<number>} seen 隠れていない人の id
 * @param {{ z: number, x: number }} anchor
 * @param {{ zMin: number, zMax: number, x: number }} win
 */
export function countNear(people, seen, anchor, win) {
  return people.filter(
    (p) => seen.has(p.id) && within(p.z - anchor.z, win.zMin, win.zMax) && Math.abs(p.x - anchor.x) <= win.x,
  ).length;
}

/** 長方形の下半分（胴体の下半身。手前の人が床の物を覆う部分） */
function lowerHalf(rect) {
  return { l: rect.l, r: rect.r, t: (rect.t + rect.b) / 2, b: rect.b };
}

/** 床の物 1 つの画面上の長方形（中心が (sx, sy)） */
function itemRect(f) {
  const w = ITEM_BODY.halfWidth * f.scale;
  const h = ITEM_BODY.halfHeight * f.scale;
  return { l: f.sx - w, r: f.sx + w, t: f.sy - h, b: f.sy + h };
}

/**
 * プレイヤーの目から、点 (z, x) が壁に遮られず見えるか（角の向こうは false）。
 * 目と点が同じ直線の区間にあるときは、点の横位置が壁の内側かだけを見る（lineOfSight と同じ結果になる）。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'course'>} state
 * @param {number} z  弧長 s [m]
 * @param {number} x  横位置 [m]
 * @returns {boolean}
 */
function seenFrom(state, z, x) {
  const { course, player } = state;
  if (!isStraightSpan(course, Math.min(player.z, z), Math.max(player.z, z))) {
    return lineOfSight(course, { s: player.z, x: player.x }, z, x);
  }
  const walls = wallsAt(course, z);
  return (walls.left === null || x >= walls.left) && x <= walls.right;
}

/**
 * 見える範囲にいる人の長方形を、手前から順に並べる。
 * 人の位置（弧長 s と横位置 x）はカメラ基準（目の向き）に直してから投影する。直線なら従来と同じ値になる。
 * 壁に遮られた人は、重なりを数える前に除く。maxDepth より奥の人は数えない（既定は MAX_DEPTH）。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'people' | 'course'>} state
 * @param {number} [maxDepth]
 */
function sortedRects(state, maxDepth = MAX_DEPTH) {
  const list = [];
  const eye = { s: state.player.z, x: state.player.x };
  for (const p of state.people) {
    const cam = toCamera(state.course, eye, p.z, p.x);
    const near = cam.dz >= CAMERA.near && cam.dz <= maxDepth;
    const rect = near && seenFrom(state, p.z, p.x) ? bodyRect(cam.x, cam.dz) : null;
    if (rect) list.push({ id: p.id, dz: cam.dz, rect });
  }
  return list.sort((a, b) => a.dz - b.dz);
}

/**
 * 他の人に隠れていない人の id を返す。手前の各人との重なりの合計で近似する。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'people' | 'course'>} state
 * @returns {Set<number>}
 */
export function visiblePeople(state) {
  return seenIdsOf(sortedRects(state));
}

/** 並べた人の長方形から、隠れていない人の id の集合を作る */
function seenIdsOf(list) {
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    let covered = 0;
    for (let j = 0; j < i; j++) covered += overlap(list[i].rect, list[j].rect);
    if (!isHidden(covered, list[i].rect)) seen.add(list[i].id);
  }
  return seen;
}

/**
 * 床の物 1 つが、手前の人の下半身に隠れているか（自分より手前の人だけを数える）。
 * @param {{ dz: number, rect: object }[]} people  sortedRects の並び（見えている人）
 * @param {{ dz: number, x: number }} cam  物のカメラ基準の位置
 */
function hiddenByPeople(people, cam) {
  const f = project(cam.x, cam.dz);
  if (!f) return true;
  const rect = itemRect(f);
  let covered = 0;
  for (const p of people) if (p.dz < cam.dz) covered += overlap(rect, lowerHalf(p.rect));
  return covered >= ITEM_HIDDEN_RATIO * rectArea(rect);
}

/**
 * 床の物（state.trail）のうち、奥行きが範囲内（ITEM_SEEN）で、壁に遮られず、手前の人の下半身に隠れていない物を数える。
 * 人の判定（sortedRects）と一緒に使う場合は viewOf を使うと計算が 1 回で済む。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'people' | 'course' | 'trail'>} state
 * @returns {{ inRange: number, visible: import('../src/core/types.js').TrailStamp[] }}
 */
export function seeItems(state) {
  // 床の物を隠せるのは、物より手前の人だけ。物の見える範囲（ITEM_SEEN.far）より奥の人は数えなくてよい
  return itemsOf(state, sortedRects(state, ITEM_SEEN.far));
}

/** seeItems の本体（人の長方形の並びは呼び出し側が用意する） */
function itemsOf(state, people) {
  const eye = { s: state.player.z, x: state.player.x };
  let inRange = 0;
  const visible = [];
  for (const t of state.trail) {
    const cam = toCamera(state.course, eye, t.z, t.x);
    if (cam.dz < ITEM_SEEN.near || cam.dz > ITEM_SEEN.far || !seenFrom(state, t.z, t.x)) continue;
    inRange++;
    if (!hiddenByPeople(people, cam)) visible.push(t);
  }
  return { inRange, visible };
}

/**
 * 隠れていない人（id の集合）と、見えている床の物をまとめて返す（人の長方形は 1 回だけ作る）。
 * @param {Pick<import('../src/core/types.js').WorldState, 'player' | 'people' | 'course' | 'trail'>} state
 */
export function viewOf(state) {
  const list = sortedRects(state);
  return { seen: seenIdsOf(list), items: itemsOf(state, list) };
}
