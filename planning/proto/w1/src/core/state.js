// 初期状態の生成と、乱数（シード固定で再現できる）。
import { startGapFor } from './culprit-speed.js';
import { DEFAULT_TUNABLES, ITEM_KINDS, LANE_CENTER_X, STRAIGHT_COURSE } from './constants.js';

/** 焦点の初期値 [m]。犯人の出発位置から外し、何もしなくても見抜けてしまうのを防ぐ */
const INITIAL_FOCUS = 8;

/**
 * 再現可能な乱数（mulberry32）。
 * @param {number} seed
 * @returns {() => number} 0 以上 1 未満
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 人の最初の奥行きと速さ。犯人は startGapFor 付近（実際の速さは sim が決める）。
 * 群衆のうち crowdNear の割合は、プレイヤー（1 m/s）より遅く歩く人で、手前（1.8〜4.5m）から始まる。
 * プレイヤーが追いついて目の前を通り過ぎるので、足元の床の物に人が被さる（難しさのつまみ）。
 * @param {() => number} rnd
 * @param {import('./types.js').Tunables} tunables
 * @param {boolean} culprit
 */
function crowdStart(rnd, tunables, culprit) {
  // 犯人は、制限時間に合わせた開始距離（60 秒で 14m）の ±1m 先から歩き始める（culprit-speed.js の計画に合わせる）
  if (culprit) return { z: startGapFor(tunables.roundSeconds) - 1 + rnd() * 2, speed: 1 };
  // crowdNear が 0 のときは乱数を引かない（以前と同じ並びになる）
  const slow = (tunables.crowdNear ?? 0) > 0 && rnd() < tunables.crowdNear;
  return slow
    ? { z: 1.8 + rnd() * 2.7, speed: 0.35 + rnd() * 0.35 }
    : { z: 2.5 + rnd() * 9, speed: 0.8 + rnd() * 0.6 };
}

/**
 * @param {number} seed
 * @param {import('./types.js').Tunables} [tunables]
 * @param {import('./types.js').Course} [course] 省略時はまっすぐなホーム
 * @returns {import('./types.js').WorldState}
 */
export function createInitialState(seed, tunables = DEFAULT_TUNABLES, course = STRAIGHT_COURSE) {
  const rnd = createRng(seed);
  const culpritIndex = Math.floor(rnd() * tunables.crowdCount);
  /** @type {import('./types.js').Person[]} */
  const people = Array.from({ length: tunables.crowdCount }, (_, id) => ({
    id,
    kind: id === culpritIndex ? 'culprit' : 'crowd',
    x: crowdX(rnd, tunables.crowdWidth),
    ...crowdStart(rnd, tunables, id === culpritIndex),
  }));
  return {
    time: 0,
    seed,
    phase: 'playing',
    player: {
      x: 0,
      z: 0,
      focus: INITIAL_FOCUS,
      speedLevel: 1,
      stepped: 0,
      targetX: 0,
      vx: 0,
      steer: 0,
      footOffset: 0,
      footTarget: 0,
      clue: 0,
      slowUntil: 0,
      pickedAt: -1,
      pickedPoints: 0,
      steppedAt: -1,
      pick: -1,
      locked: false,
      lockedAt: -1,
    },
    people,
    trail: [],
    score: { caught: null, spotted: null, points: 0, items: 0, reason: null, round: 1, endedAt: -1 },
    course,
  };
}

/**
 * そのラウンドで犯人が残すウンコが擬態する種類（シードで決まる）。
 * @param {number} seed
 * @returns {import('./types.js').ItemKind}
 */
export function mimicKindOf(seed) {
  return ITEM_KINDS[(seed >>> 0) % ITEM_KINDS.length];
}

/**
 * 群衆の横位置。帯の中心から ±width/2 の一様分布。
 * @param {() => number} rnd
 * @param {number} width [m]
 */
export function crowdX(rnd, width) {
  return LANE_CENTER_X + (rnd() - 0.5) * width;
}

/**
 * 開発中に「描画が状態を書き換えていない」ことを保証するための深い凍結。
 * @template T
 * @param {T} obj
 * @returns {Readonly<T>}
 */
export function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
}
