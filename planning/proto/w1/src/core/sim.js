// 【T5 担当】群衆の移動・跡の生成・踏んだ判定（純粋関数）。
// 引数の状態は書き換えず、新しい状態を返す。

import { createRng } from './state.js';

/** プレイヤーの前進速度 [m/s] */
const PLAYER_SPEED = 1.0;
/** 足元からこの距離以内の跡を踏んだとみなす [m] */
const STEP_RADIUS = 0.25;
/** プレイヤーより、これ以上後ろになった人と跡は取り除く／前へ配置し直す [m] */
const BEHIND_LIMIT = 2;
/** 前へ配置し直すときの奥行き [m]（最小値と幅） */
const SPAWN_NEAR = 2.5;
const SPAWN_SPAN = 9;
/** 前へ配置し直すときの横位置 [m]（最小値と幅）。初期配置と同じ範囲 */
const SPAWN_LEFT = -1.3;
const SPAWN_WIDTH = 3.2;

/**
 * 1 フレーム分、世界を進める。
 * @param {import('./types.js').WorldState} state
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function advance(state, dt, tunables) {
  const time = state.time + dt;
  const people = moveCrowd(state.people, dt);
  const born = culpritTrail(state, people, dt, tunables.trailInterval);
  const player = { ...state.player, z: state.player.z + PLAYER_SPEED * dt };
  const { trail, stepped } = stepOnTrail([...state.trail, ...born], player);
  const rnd = createRng(state.seed ^ Math.floor(time * 1000));
  return {
    ...state,
    time,
    player: { ...player, stepped: player.stepped + stepped },
    people: recycleBehind(people, player.z, rnd),
    trail: trail.filter((t) => t.z > player.z - BEHIND_LIMIT),
  };
}

/**
 * 全員を速度ぶん前へ進める（新しい配列を返す）。
 * @param {import('./types.js').Person[]} people
 * @param {number} dt
 * @returns {import('./types.js').Person[]}
 */
function moveCrowd(people, dt) {
  return people.map((p) => ({ ...p, z: p.z + p.speed * dt }));
}

/**
 * 犯人の足元に、この step で trailInterval の境目を越えた分だけ跡を作る。
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Person[]} people 移動後の人
 * @param {number} dt
 * @param {number} interval [s]
 * @returns {import('./types.js').TrailStamp[]}
 */
function culpritTrail(state, people, dt, interval) {
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return [];
  const from = Math.floor(state.time / interval);
  const to = Math.floor((state.time + dt) / interval);
  const stamps = [];
  for (let k = from + 1; k <= to; k++) {
    stamps.push({ x: culprit.x, z: culprit.z, bornAt: k * interval });
  }
  return stamps;
}

/**
 * 足元の近くにある跡は踏まれたものとして取り除く（同じ跡を二度数えないため）。
 * @param {import('./types.js').TrailStamp[]} trail
 * @param {{ x: number, z: number }} player
 * @returns {{ trail: import('./types.js').TrailStamp[], stepped: number }}
 */
function stepOnTrail(trail, player) {
  /** @param {import('./types.js').TrailStamp} t */
  const touching = (t) => Math.hypot(t.x - player.x, t.z - player.z) <= STEP_RADIUS;
  return {
    trail: trail.filter((t) => !touching(t)),
    stepped: trail.filter(touching).length,
  };
}

/**
 * プレイヤーより 2m 以上後ろになった人は、前方へ配置し直す（人数は変えない）。
 * @param {import('./types.js').Person[]} people
 * @param {number} playerZ
 * @param {() => number} rnd
 * @returns {import('./types.js').Person[]}
 */
function recycleBehind(people, playerZ, rnd) {
  return people.map((p) => (p.z > playerZ - BEHIND_LIMIT ? p : placeAhead(p, playerZ, rnd)));
}

/**
 * @param {import('./types.js').Person} p
 * @param {number} playerZ
 * @param {() => number} rnd
 * @returns {import('./types.js').Person}
 */
function placeAhead(p, playerZ, rnd) {
  return {
    ...p,
    x: SPAWN_LEFT + rnd() * SPAWN_WIDTH,
    z: playerZ + SPAWN_NEAR + rnd() * SPAWN_SPAN,
  };
}
