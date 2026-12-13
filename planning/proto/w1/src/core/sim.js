// 【T5 担当】群衆の移動・跡の生成・踏んだ判定（純粋関数）。
// 引数の状態は書き換えず、新しい状態を返す。
import { advanceAlong, toCamera } from './course.js';
import { CATCH_GAP, CLUE, ITEM_KINDS, ITEM_POINTS, REAL_ITEM, SIDESTEP, SLOW } from './constants.js';
import { FOOTPRINT } from './constants.js';
import { bodyPose } from './body.js';
import { separate } from './crowd.js';
import { footDepth, footStep } from './foot.js';
import { driftX, lateral, wanderX } from './wander.js';
import { createRng, crowdX, mimicKindOf } from './state.js';
/** プレイヤーの前進速度 [m/s]（減速していないときの速さ） */
const PLAYER_SPEED = 1.0;
/** 犯人の速さの上限（プレイヤーの速さの何倍まで） */
const CULPRIT_MAX_FACTOR = 1.5;
/** プレイヤーより、これ以上後ろになった人と跡は取り除く／前へ配置し直す [m] */
const BEHIND_LIMIT = 2;
/** 追い越した人は遠く（見え始める距離）へ、遠ざかりすぎた人は真後ろへ置き直す [m] */
const AHEAD_LIMIT = 14;
const SPAWN_FAR = 10,
  SPAWN_SPAN = 3,
  SPAWN_BEHIND = 1.5;
/** 犯人はプレイヤーの進路へ少し遅れて寄りながら、左右に揺れて歩く（跡が自分の進路を横切る） */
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
  const born = culpritTrail(state, people, dt, tunables);
  const rnd = createRng(state.seed ^ Math.floor(time * 1000));
  const speed = playerSpeed(state.player.slowUntil, time);
  // 足の前後（footOffset）は footTarget へ滑らかに近づく。踏む判定の点はこの足の位置にある
  const walked = {
    ...state.player,
    ...lateral(state.player, dt),
    z: advanceAlong(state.course, state.player.z, state.player.x, speed * dt),
    footOffset: footStep(state.player, dt),
  };
  const { trail, fake, real } = stepOnTrail(state.course, [...state.trail, ...born], walked);
  const left = Math.max(tunables.roundSeconds - time, 0) / Math.max(tunables.roundSeconds, dt);
  const items = rnd() < REAL_ITEM.perSecond * left * dt ? [realItemAt(walked, time, rnd)] : [];
  const gained = real.reduce((sum, t) => sum + (t.kind ? ITEM_POINTS[t.kind] : 0), 0);
  const picked = real.length > 0 ? { pickedAt: time, pickedPoints: gained } : {};
  const stepped =
    fake > 0 ? { steppedAt: time, slowUntil: Math.max(walked.slowUntil, time + SLOW.seconds) } : {};
  const player = { ...walked, stepped: walked.stepped + fake, ...picked, ...stepped };
  return {
    ...state,
    time,
    player: { ...player, clue: player.clue + clueGain(state.course, people, player, dt) },
    people: keepCulpritAhead(recycleBehind(people, player.z, rnd, tunables.crowdWidth), player.z),
    trail: [...trail, ...items].filter((t) => t.z > player.z - BEHIND_LIMIT),
    score: { ...state.score, points: state.score.points + gained, items: state.score.items + real.length },
  };
}

/** 減速中の速さ [m/s]（slowUntil 0 は減速なし）。 @param {number} slowUntil @param {number} time */
function playerSpeed(slowUntil, time) {
  if (slowUntil <= 0 || time >= slowUntil + SLOW.recover) return PLAYER_SPEED;
  return SLOW.speed + Math.min(Math.max(time - slowUntil, 0) / SLOW.recover, 1) * (PLAYER_SPEED - SLOW.speed);
}

/** 前方 aheadMin〜aheadMax m・横は SIDESTEP の範囲に、本物を 1 個作る。 @param {{ z: number }} player @param {number} time @param {() => number} rnd */
function realItemAt(player, time, rnd) {
  const x = SIDESTEP.minX + rnd() * (SIDESTEP.maxX - SIDESTEP.minX);
  const z = player.z + REAL_ITEM.aheadMin + rnd() * (REAL_ITEM.aheadMax - REAL_ITEM.aheadMin);
  return { x, z, bornAt: time, kind: ITEM_KINDS[Math.floor(rnd() * ITEM_KINDS.length)], fake: false };
}

/**
 * 犯人の今の速さ [m/s]。制限時間の終わりに目の前 CATCH_GAP m へ届くよう、残り時間から決める。
 * @param {import('./types.js').WorldState} state 移動前の状態
 * @param {number} dt [s]
 * @param {import('./types.js').Tunables} tunables
 * @param {import('./types.js').Person} culprit
 * @returns {number}
 */
function culpritSpeed(state, dt, tunables, culprit) {
  const dz = culprit.z - state.player.z;
  const remaining = Math.max(tunables.roundSeconds - state.time, dt);
  const v = playerSpeed(state.player.slowUntil, state.time + dt) - (dz - CATCH_GAP) / remaining;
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
  const aimX = state.player.x + sway;
  return people.map((p) => {
    // 立ち止まる割合（bodyPose の stop：0 歩く〜1 止まる）の間は前へ進まない。群衆と犯人は同じ規則
    const walk = dt * (1 - bodyPose(p, { seed: state.seed, t: state.time }, tunables.bodyChaos).stop);
    return p.kind === 'culprit'
      ? { ...p, z: p.z + culpritSpeed(state, dt, tunables, p) * walk, x: driftX(p.x, aimX, dt) }
      : {
          ...p,
          z: p.z + p.speed * walk,
          x: wanderX(p, { seed: state.seed, t: state.time, dt }, tunables.crowdWander),
        };
  });
}

/** 偽物（跡）の出方の乱数（0〜1）。seed と区切り k から決まる（乱数の列は使わない）。 @param {number} seed @param {number} k @param {number} salt */
const hash01 = (seed, k, salt) => {
  const v = Math.sin(k * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * 犯人の足元に、この step で境目を越えた区切り k ごとに跡を作る（trailJitter：落とさない・時刻をずらす。trailBurst：2〜3 個をまとめ後ろへ）。
 * @param {import('./types.js').WorldState} state
 * @param {import('./types.js').Person[]} people 移動後の人
 * @param {number} dt
 * @param {import('./types.js').Tunables} t
 * @returns {import('./types.js').TrailStamp[]}
 */
function culpritTrail(state, people, dt, t) {
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return [];
  const from = Math.floor(state.time / t.trailInterval);
  const to = Math.floor((state.time + dt) / t.trailInterval);
  const stamps = [];
  for (let k = from + 1; k <= to; k++) {
    if (hash01(state.seed, k, 1) < 0.3 * t.trailJitter) continue; // 落とさない
    const bornAt = k * t.trailInterval + (hash01(state.seed, k, 2) - 0.5) * t.trailJitter * t.trailInterval;
    const h3 = hash01(state.seed, k, 3);
    const count = h3 < t.trailBurst / 3 ? 3 : h3 < t.trailBurst ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const x = culprit.x + (i === 0 ? 0 : i % 2 ? 0.15 : -0.15);
      stamps.push({ x, z: culprit.z - 0.45 * i, bornAt, kind: mimicKindOf(state.seed), fake: true });
    }
  }
  return stamps;
}

/**
 * 犯人が目から CLUE.range m 以内にいて、焦点とのずれが CLUE.maxDiopter 以下なら dt を返す（移動後の位置で判定）。
 * @param {import('./types.js').Course} course
 * @param {import('./types.js').Person[]} people 移動後の人
 * @param {{ x: number, z: number, focus: number }} player 移動後のプレイヤー
 * @param {number} dt [s]
 * @returns {number} 0 または dt
 */
function clueGain(course, people, player, dt) {
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return 0;
  const dz = toCamera(course, { s: player.z, x: player.x }, culprit.z, culprit.x).dz;
  if (dz <= 0 || dz > CLUE.range) return 0;
  return Math.abs(1 / dz - 1 / player.focus) <= CLUE.maxDiopter ? dt : 0;
}

/**
 * 足の矩形（FOOTPRINT）の中の物は踏んだとして取り除く（目から見た前後と横で測る）。ウンコは数（fake）、本物は配列（real）で返す。
 * @param {import('./types.js').Course} course @param {import('./types.js').TrailStamp[]} trail @param {{ x: number, z: number, footOffset?: number }} player
 * @returns {{ trail: import('./types.js').TrailStamp[], fake: number, real: import('./types.js').TrailStamp[] }}
 */
function stepOnTrail(course, trail, player) {
  /** @type {import('./types.js').TrailStamp[]} */
  const kept = [];
  const real = /** @type {import('./types.js').TrailStamp[]} */ ([]);
  for (const t of trail) {
    const c = toCamera(course, { s: player.z, x: player.x }, t.z, t.x);
    const hit =
      Math.abs(c.dz - footDepth(player)) <= FOOTPRINT.depthHalf && Math.abs(c.x) <= FOOTPRINT.halfWidth;
    if (!hit) kept.push(t);
    else if (t.fake === false) real.push(t);
  }
  return { trail: kept, fake: trail.length - kept.length - real.length, real };
}

/**
 * 犯人の z を、目（playerZ）＋CATCH_GAP より手前に来させない。止まっていても、近づかれたら前へ押される。
 * @param {import('./types.js').Person[]} people
 * @param {number} playerZ 移動後のプレイヤーの足元
 * @returns {import('./types.js').Person[]}
 */
function keepCulpritAhead(people, playerZ) {
  return people.map((p) => (p.kind === 'culprit' ? { ...p, z: Math.max(p.z, playerZ + CATCH_GAP) } : p));
}

/**
 * 追い越した人（2m 以上後ろ）は遠くへ、遠ざかりすぎた人（14m 超）は真後ろへ置き直す（人数は変えない）。
 * 犯人は置き直さない（制限時間の終わりに追いつくまで近づく）。真後ろの速い人は、やがて追い越して画面に入る。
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

/** @param {import('./types.js').Person} p @param {number} playerZ @param {() => number} rnd @param {number} width @returns {import('./types.js').Person} */
function placeAhead(p, playerZ, rnd, width) {
  return {
    ...p,
    x: crowdX(rnd, width),
    z: playerZ + SPAWN_FAR + rnd() * SPAWN_SPAN,
  };
}
