// 【T5 担当】群衆の移動・跡の生成・踏んだ判定（純粋関数）。
// 引数の状態は書き換えず、新しい状態を返す。
import { advanceAlong, toCamera } from './course.js';
import { BOOST, ITEM_POINTS, REAL_ITEM, SIDESTEP, SLOW } from './constants.js';
import { FOCUS, FOOT, STEP_ZONE } from './constants.js';
import { speedFactor } from './pace.js';
import { bodyPose } from './body.js';
import { separate } from './crowd.js';
import { footDepth, footStep } from './foot.js';
import { driftX, lateral, wanderX } from './wander.js';
import { culpritTrail } from './culprit-trail.js';
import { culpritPace } from './culprit-speed.js';
import { chasePace, nextChase, passSide } from './culprit-chase.js';
import { stepPrints } from './player-prints.js';
import { createRng, crowdX } from './state.js';
import { crossingPatch } from './crossers-sim.js';
import { dropItem } from './item-drop.js';
/** プレイヤーの前進速度 [m/s]（減速していないときの速さ） */
const PLAYER_SPEED = 1.0;
/** 犯人の速さの上限（プレイヤーの速さの何倍まで） */
const CULPRIT_MAX_FACTOR = 1.5;
/** プレイヤーより、これ以上後ろになった人と跡は取り除く／前へ配置し直す [m] */
const BEHIND_LIMIT = 2;
/** 追い越した人は遠く（見え始める距離）へ、遠ざかりすぎた人は真後ろへ置き直す [m]。犯人より奥へ置く人（crowd-layout.js）が開始直後に消えないよう、犯人の距離（約 17m）より遠くにする */
const AHEAD_LIMIT = 30;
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
  const speed = walkSpeed(state, time, tunables);
  const moved = moveCrowd(state.people, dt, { ...state, speed }, tunables);
  const people = separate(moved, dt, { minX: SIDESTEP.minX, maxX: SIDESTEP.maxX });
  const born = culpritTrail(state, people, dt, tunables);
  const rnd = createRng(state.seed ^ Math.floor(time * 1000));
  // 足の前後（footOffset）は footTarget へ滑らかに近づく。踏む判定の点はこの足の位置にある
  const walked = {
    ...state.player,
    ...lateral(state.player, dt),
    z: advanceAlong(state.course, state.player.z, state.player.x, speed * dt),
    footOffset: footStep(state.player, dt),
  };
  walked.focus = autoFocus(state.people, walked.z);
  const { trail, fake, real, hits } = stepOnTrail(state.course, [...state.trail, ...born], walked);
  const left = Math.max(tunables.roundSeconds - time, 0) / Math.max(tunables.roundSeconds, dt);
  const items = rnd() < REAL_ITEM.perSecond * left * dt ? [dropItem(walked, people, time, rnd)] : [];
  const gained = real.reduce((sum, t) => sum + (t.kind ? ITEM_POINTS[t.kind] : 0), 0);
  const picked = real.length > 0 ? { pickedAt: time, pickedPoints: gained } : {};
  const stepped =
    fake > 0 ? { steppedAt: time, slowUntil: Math.max(walked.slowUntil, time + SLOW.seconds) } : {};
  const player = { ...walked, stepped: walked.stepped + fake, ...picked, ...stepped };
  return {
    ...state,
    time,
    player,
    ...chasePatch(state.chase, people, player.z),
    people: recycleBehind(people, player.z, rnd, tunables.crowdWidth),
    ...crossingPatch(state, time, player.z, tunables),
    trail: [...trail, ...items].filter((t) => t.z > player.z - BEHIND_LIMIT),
    prints: stepPrints(state.prints ?? [], {
      hits,
      prevZ: state.player.z,
      z: player.z,
      x: player.x,
      time,
      foot: player.footOffset,
    }),
    score: { ...state.score, points: state.score.points + gained, items: state.score.items + real.length },
  };
}

/**
 * プレイヤーの歩く速さ [m/s]。足を前へ出すほど速い（speedFactor）。踏んだあとの減速（playerSpeed）と掛け合わせる。
 * @param {import('./types.js').WorldState} state @param {number} time @param {import('./types.js').Tunables} tunables
 */
function walkSpeed(state, time, tunables) {
  // 本物を itemGoal 個拾ったラウンドは、残りの間ずっと速い（BOOST）
  const boost = state.score.items >= tunables.itemGoal ? BOOST.factor : 1;
  // 速さレバー（speedLevel）は踏んだあとの減速と重ねず、遅いほうを採る（ブレーキは常に最優先）
  const slow = Math.min(playerSpeed(state.player.slowUntil, time), state.player.speedLevel);
  return slow * speedFactor(state.player.footOffset, FOOT.range) * boost;
}

/** 減速中の速さ [m/s]（slowUntil 0 は減速なし）。 @param {number} slowUntil @param {number} time */
function playerSpeed(slowUntil, time) {
  if (slowUntil <= 0 || time >= slowUntil + SLOW.recover) return PLAYER_SPEED;
  return SLOW.speed + Math.min(Math.max(time - slowUntil, 0) / SLOW.recover, 1) * (PLAYER_SPEED - SLOW.speed);
}

/** 追い越された犯人の段階の変更分（一度も追い越されていなければ空） @param {import('./types.js').WorldState['chase']} chase @param {import('./types.js').Person[]} people @param {number} playerZ */
function chasePatch(chase, people, playerZ) {
  const culprit = people.find((p) => p.kind === 'culprit');
  const next = culprit && nextChase(chase, culprit.z - playerZ);
  return next ? { chase: next } : {};
}

/**
 * 犯人の今の速さ [m/s]。追い越されたことがあれば culprit-chase.js の歩き方。なければ、制限時間の終わりに、基準の速さで歩くプレイヤーの目の前 CATCH_GAP m へ届くよう、残り時間から決める。
 * @param {import('./types.js').WorldState & { speed: number }} state 移動前の状態と、プレイヤーの歩く速さ
 * @param {import('./types.js').Tunables} tunables
 * @param {import('./types.js').Person} culprit
 * @returns {number}
 */
function culpritSpeed(state, tunables, culprit) {
  if (state.chase) return chasePace(state.chase, culprit.z - state.player.z, state.speed);
  // 犯人は「基準の速さで歩くプレイヤー」に追いつくよう歩く。実際のプレイヤーの速さには合わせない
  // （ゆっくりだと逃げられ、速いと追いつける）
  const dz = culprit.z - state.time * PLAYER_SPEED;
  const { roundSeconds, bodyChaos: chaos } = tunables;
  return culpritPace({
    dz,
    time: state.time,
    roundSeconds,
    base: PLAYER_SPEED,
    maxFactor: CULPRIT_MAX_FACTOR,
    chaos,
  });
}

/**
 * 全員を前へ進める（新しい配列を返す）。群衆は自分の速さ、犯人は culpritSpeed で進み、横にも揺れる。
 * @param {import('./types.js').Person[]} people
 * @param {number} dt
 * @param {import('./types.js').WorldState & { speed: number }} state 移動前の状態（時刻・シード・プレイヤーの位置）と、プレイヤーの歩く速さ
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').Person[]}
 */
function moveCrowd(people, dt, state, tunables) {
  const sway = tunables.culpritSway * Math.sin(SWAY_OMEGA * (state.time + dt) + state.seed);
  const aimX = state.player.x + sway;
  const passing = state.chase === 'passing';
  return people.map((p) => {
    // 立ち止まる割合（bodyPose の stop：0 歩く〜1 止まる）の間は前へ進まない。群衆と犯人は同じ規則
    const walk = dt * (1 - bodyPose(p, { seed: state.seed, t: state.time }, tunables.bodyChaos).stop);
    return p.kind === 'culprit'
      ? {
          ...p,
          // 抜き返す間は立ち止まらない
          z: p.z + culpritSpeed(state, tunables, p) * (passing ? dt : walk),
          x: driftX(p.x, aimX + passSide(state.chase, p.x - state.player.x), dt),
        }
      : {
          ...p,
          z: p.z + p.speed * walk,
          x: wanderX(p, { seed: state.seed, t: state.time, dt }, tunables.crowdWander),
        };
  });
}

/**
 * 足の矩形（STEP_ZONE）の中の物は踏んだとして取り除く（目から見た前後と横で測る）。ウンコは数（fake）、本物は配列（real）で返す。
 * @param {import('./types.js').Course} course @param {import('./types.js').TrailStamp[]} trail @param {{ x: number, z: number, footOffset?: number }} player
 * @returns {{ trail: import('./types.js').TrailStamp[], fake: number, real: import('./types.js').TrailStamp[], hits: { x: number, z: number }[] }}
 */
function stepOnTrail(course, trail, player) {
  /** @type {import('./types.js').TrailStamp[]} */
  const kept = [];
  const real = /** @type {import('./types.js').TrailStamp[]} */ ([]);
  /** @type {{ x: number, z: number }[]} */
  const hits = [];
  for (const t of trail) {
    const c = toCamera(course, { s: player.z, x: player.x }, t.z, t.x);
    const hit =
      Math.abs(c.dz - footDepth(player)) <= STEP_ZONE.depthHalf && Math.abs(c.x) <= STEP_ZONE.halfWidth;
    if (!hit) kept.push(t);
    else if (t.fake === false) real.push(t);
    else hits.push({ x: t.x, z: t.z });
  }
  return { trail: kept, fake: hits.length, real, hits };
}

/**
 * ピントは自動：いちばん近い前の人に合わせる（見た目のぼかし専用。操作はしない）。
 * @param {import('./types.js').Person[]} people
 * @param {number} playerZ
 * @returns {number} 焦点距離 [m]（FOCUS の範囲内）
 */
function autoFocus(people, playerZ) {
  let near = /** @type {number} */ (FOCUS.max);
  for (const p of people) if (p.z - playerZ >= FOCUS.min) near = Math.min(near, p.z - playerZ);
  return near;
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
