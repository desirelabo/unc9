// 【T13 担当】群衆の間隔。人同士が CROWD_GAP より近づかないようにする（純粋関数）。
// 横へよけ、端でよけきれなければ後ろの人が詰まる。

import { CROWD_GAP } from './constants.js';

const GAP_X = CROWD_GAP.x;
const GAP_Z = CROWD_GAP.z;
/** 1 秒にずれてよい横の量 [m/s] */
const SIDE_SPEED = 1.0;
/** 端にいるとみなす余裕 [m] */
const EDGE_EPS = 1e-6;

/**
 * x だけ差し替えた Person（スプレッドより速い）。
 * @param {import('./types.js').Person} p
 * @param {number} x
 * @returns {import('./types.js').Person}
 */
function withX(p, x) {
  return { id: p.id, kind: p.kind, x, z: p.z, speed: p.speed };
}

/**
 * @param {import('./types.js').Person} a
 * @param {import('./types.js').Person} b
 */
function isClose(a, b) {
  return Math.abs(a.z - b.z) < GAP_Z && Math.abs(a.x - b.x) < GAP_X;
}

/**
 * 近すぎる組の横のずれを集める。左右は x の小さい方が左（同じなら id の小さい方）。
 * 犯人は動かさず、相手が足りない分を全部ずれる。
 * @param {import('./types.js').Person[]} people
 * @returns {Float64Array} 人ごとの横のずれ（要求量）
 */
function wantedShifts(people) {
  const shift = new Float64Array(people.length);
  for (let i = 0; i < people.length; i++) {
    const a = people[i];
    for (let j = i + 1; j < people.length; j++) {
      if (isClose(a, people[j])) pushApart(people, shift, i, j);
    }
  }
  return shift;
}

/**
 * @param {import('./types.js').Person[]} people
 * @param {Float64Array} shift
 * @param {number} i
 * @param {number} j
 */
function pushApart(people, shift, i, j) {
  const a = people[i];
  const b = people[j];
  const aLeft = a.x < b.x || (a.x === b.x && a.id < b.id);
  const need = CROWD_GAP.x - Math.abs(a.x - b.x);
  const share = a.kind === 'culprit' || b.kind === 'culprit' ? 1 : 0.5;
  const dir = aLeft ? -1 : 1;
  if (a.kind !== 'culprit') shift[i] += dir * need * share;
  if (b.kind !== 'culprit') shift[j] -= dir * need * share;
}

/**
 * 横へずらす（1 フレームの量を制限し、範囲内に収める）。
 * @param {import('./types.js').Person[]} people
 * @param {number} dt
 * @param {{ minX: number, maxX: number }} bounds
 * @returns {import('./types.js').Person[]}
 */
function shiftSideways(people, dt, bounds) {
  const limit = SIDE_SPEED * dt;
  const shift = wantedShifts(people);
  return people.map((p, k) => {
    if (p.kind === 'culprit' || shift[k] === 0) return p;
    const move = Math.max(-limit, Math.min(limit, shift[k]));
    return withX(p, Math.max(bounds.minX, Math.min(bounds.maxX, p.x + move)));
  });
}

/**
 * 端でよけきれずまだ近い組は、後ろの人を前の人の z − CROWD_GAP.z までに詰める。
 * 前の人から順に決まる列は、数フレームで収まる。
 * @param {import('./types.js').Person[]} people
 * @param {{ minX: number, maxX: number }} bounds
 * @returns {import('./types.js').Person[]}
 */
function squeezeDepth(people, bounds) {
  /** @type {Float64Array | null} */
  let zs = null;
  const edges = [];
  for (let i = 0; i < people.length; i++) if (isEdge(people[i], bounds)) edges.push(i);
  for (const i of edges) {
    for (let j = 0; j < people.length; j++) {
      if (j !== i && isClose(people[i], people[j]))
        zs = clampBack(people, zs ?? Float64Array.from(people, (p) => p.z), i, j);
    }
  }
  const squeezed = zs;
  return squeezed
    ? people.map((p, k) => ({ id: p.id, kind: p.kind, x: p.x, z: squeezed[k], speed: p.speed }))
    : people;
}

/**
 * i と j のうち後ろの人（犯人以外）の z を、前の人の z − CROWD_GAP.z までに下げる。
 * @param {import('./types.js').Person[]} people
 * @param {Float64Array} zs
 * @param {number} i
 * @param {number} j
 */
function clampBack(people, zs, i, j) {
  const [back, front] = zs[i] <= zs[j] ? [i, j] : [j, i];
  if (people[back].kind !== 'culprit') zs[back] = Math.min(zs[back], zs[front] - GAP_Z);
  return zs;
}

/**
 * @param {import('./types.js').Person} p
 * @param {{ minX: number, maxX: number }} bounds
 */
function isEdge(p, bounds) {
  return p.x <= bounds.minX + EDGE_EPS || p.x >= bounds.maxX - EDGE_EPS;
}

/**
 * 人同士の間隔を保つ。引数は書き換えず、新しい配列を返す。
 * @param {import('./types.js').Person[]} people
 * @param {number} dt [s]
 * @param {{ minX: number, maxX: number }} bounds
 * @returns {import('./types.js').Person[]}
 */
export function separate(people, dt, bounds) {
  return squeezeDepth(shiftSideways(people, dt, bounds), bounds);
}
