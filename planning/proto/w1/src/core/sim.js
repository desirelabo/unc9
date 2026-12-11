// 【T5 担当】群衆の移動・跡の生成・踏んだ判定（純粋関数）。
// 引数の状態は書き換えず、新しい状態を返す。

import { CATCH_GAP, CLUE, SIDESTEP } from './constants.js';
import { separate } from './crowd.js';
import { blurForDepth } from './focus.js';
import { createRng, crowdX } from './state.js';

/** プレイヤーの前進速度 [m/s] */
const PLAYER_SPEED = 1.0;
/** 犯人の速さの上限（プレイヤーの速さの何倍まで） */
const CULPRIT_MAX_FACTOR = 1.5;
/** 足元からこの距離以内の跡を踏んだとみなす [m] */
const STEP_RADIUS = 0.25;
/** プレイヤーより、これ以上後ろになった人と跡は取り除く／前へ配置し直す [m] */
const BEHIND_LIMIT = 2;
/** 追い越した人は遠く（見え始める距離）へ、遠ざかりすぎた人は真後ろへ置き直す [m] */
const AHEAD_LIMIT = 14;
const SPAWN_FAR = 10;
const SPAWN_SPAN = 3;
const SPAWN_BEHIND = 1.5;
/** 犯人はプレイヤーの進路の付近を左右に揺れながら歩く（跡が自分の進路を横切る） */
const SWAY_OMEGA = 0.55; // 揺れの角速度 [rad/s]。揺れ幅は tunables.culpritSway

/**
 * 1 フレーム分、世界を進める。
 * @param {import('./types.js').WorldState} state
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').WorldState}
 */
export function advance(state, dt, tunables) {
  const time = state.time + dt;
  const moved = moveCrowd(state.people, dt, state, tunables);
  const people = separate(moved, dt, { minX: SIDESTEP.minX, maxX: SIDESTEP.maxX });
  const born = culpritTrail(state, people, dt, tunables.trailInterval);
  const player = { ...state.player, x: approachX(state.player, dt), z: state.player.z + PLAYER_SPEED * dt };
  const { trail, stepped } = stepOnTrail([...state.trail, ...born], player);
  const rnd = createRng(state.seed ^ Math.floor(time * 1000));
  return {
    ...state,
    time,
    player: {
      ...player,
      stepped: player.stepped + stepped,
      clue: player.clue + clueGain(people, player, dt, tunables),
    },
    people: recycleBehind(people, player.z, rnd, tunables.crowdWidth),
    trail: trail.filter((t) => t.z > player.z - BEHIND_LIMIT),
  };
}

/**
 * x を targetX へ一定速度で近づける（行き過ぎない）。
 * @param {import('./types.js').Player} player
 * @param {number} dt
 */
function approachX(player, dt) {
  const gap = player.targetX - player.x;
  const move = Math.min(Math.abs(gap), SIDESTEP.speed * dt);
  return player.x + Math.sign(gap) * move;
}

/**
 * 犯人の今の速さ [m/s]。制限時間の終わりに目の前 CATCH_GAP m へ届くよう、残り時間から決める。
 * dz が大きいほど速く、残り時間が少ないほど大きく動く（dz が CATCH_GAP なら PLAYER_SPEED と同じ速さ）。
 * @param {import('./types.js').WorldState} state 移動前の状態
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @param {import('./types.js').Person} culprit
 * @returns {number}
 */
function culpritSpeed(state, dt, tunables, culprit) {
  const dz = culprit.z - state.player.z;
  const remaining = Math.max(tunables.roundSeconds - state.time, dt);
  const v = PLAYER_SPEED - (dz - CATCH_GAP) / remaining;
  return Math.min(Math.max(v, 0), PLAYER_SPEED * CULPRIT_MAX_FACTOR);
}

/**
 * 全員を前へ進める（新しい配列を返す）。群衆は自分の速さ、犯人は culpritSpeed で進み、横にも揺れる。
 * @param {import('./types.js').Person[]} people
 * @param {number} dt
 * @param {import('./types.js').WorldState} state 移動前の状態（時刻・シード・プレイヤーの位置）
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').Person[]}
 */
function moveCrowd(people, dt, state, tunables) {
  const sway = tunables.culpritSway * Math.sin(SWAY_OMEGA * (state.time + dt) + state.seed);
  return people.map((p) =>
    p.kind === 'culprit'
      ? { ...p, z: p.z + culpritSpeed(state, dt, tunables, p) * dt, x: sway }
      : { ...p, z: p.z + p.speed * dt },
  );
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
 * 犯人が目から CLUE.range m 以内にいて、そのぼけが CLUE.maxBlur px 以下なら dt を返す（見抜きの累計に足す分）。
 * 判定は移動後の位置で行う。
 * @param {import('./types.js').Person[]} people 移動後の人
 * @param {{ z: number, focus: number }} player 移動後のプレイヤー
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @returns {number} 0 または dt
 */
function clueGain(people, player, dt, tunables) {
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return 0;
  const dz = culprit.z - player.z;
  const blur = blurForDepth(dz, player.focus, tunables.blurStrength);
  return dz > 0 && dz <= CLUE.range && blur <= CLUE.maxBlur ? dt : 0;
}

/**
 * 足元の近くにある跡は踏まれたものとして取り除く（同じ跡を二度数えないため）。
 * @param {import('./types.js').TrailStamp[]} trail
 * @param {{ x: number, z: number }} player
 * @returns {{ trail: import('./types.js').TrailStamp[], stepped: number }}
 */
function stepOnTrail(trail, player) {
  /** @type {import('./types.js').TrailStamp[]} */
  const kept = [];
  for (const t of trail) {
    const dx = t.x - player.x;
    const dz = t.z - player.z;
    if (dx * dx + dz * dz > STEP_RADIUS * STEP_RADIUS) kept.push(t);
  }
  return { trail: kept, stepped: trail.length - kept.length };
}

/**
 * 追い越した人（2m 以上後ろ）は遠くへ、遠ざかりすぎた人（14m 超）は真後ろへ置き直す（人数は変えない）。
 * 犯人は置き直さない（制限時間の終わりに追いつくまで、そのまま近づく）。
 * 真後ろに置かれた速い人は、やがてプレイヤーを追い越して画面に入ってくる。
 * @param {import('./types.js').Person[]} people
 * @param {number} playerZ
 * @param {() => number} rnd
 * @param {number} width 群衆の帯の横幅 [m]
 * @returns {import('./types.js').Person[]}
 */
function recycleBehind(people, playerZ, rnd, width) {
  return people.map((p) => {
    if (p.kind === 'culprit') return p;
    if (p.z <= playerZ - BEHIND_LIMIT) return placeAhead(p, playerZ, rnd, width);
    if (p.z > playerZ + AHEAD_LIMIT) return { ...p, z: playerZ - SPAWN_BEHIND };
    return p;
  });
}

/**
 * @param {import('./types.js').Person} p
 * @param {number} playerZ
 * @param {() => number} rnd
 * @param {number} width
 * @returns {import('./types.js').Person}
 */
function placeAhead(p, playerZ, rnd, width) {
  return {
    ...p,
    x: crowdX(rnd, width),
    z: playerZ + SPAWN_FAR + rnd() * SPAWN_SPAN,
  };
}
