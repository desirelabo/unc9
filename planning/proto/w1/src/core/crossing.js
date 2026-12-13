// 横断歩行者を世界へ入れる（出現→移動→消去）。crossers.js の純粋関数を、WorldState の crossers へつなぐ。
// 横断者は people とは別の配列で持つので、押し合い（separate）・再配置・犯人の選出・人数の指標には入らない。
import { CORRIDOR } from './constants.js';
import { crosserDone, crossersBetween, crosserStart, stepCrosser } from './crossers.js';
import { wallsAt } from './course.js';

/** 横断者の id の起点（群衆の id と重ならないようにする） */
const ID_BASE = 100000;
/** プレイヤーより、これ以上後ろへ抜けた横断者は消す [m]（sim.js の BEHIND_LIMIT と同じ） */
const BEHIND_LIMIT = 2;

/** 横道の口の置き方：壁ごとの間隔の範囲 [m]、口の幅 [m]、口の高さ [m] */
export const OPENING = Object.freeze({ gapMin: 12, gapMax: 20, width: 2, height: 2.2 });
/** 口の乱数の塩（左壁と右壁で別の並びにする） */
const SALT_OPENING = Object.freeze({ left: 11, right: 17 });
/** 横断者を出す口は、プレイヤーよりこれ以上前にあるものだけ [m]（真横や後ろの口から湧かせない） */
const OPENING_AHEAD_MIN = 3;

/**
 * seed・番号・塩から決まる 0 以上 1 未満の決定的な乱数
 * @param {number} seed
 * @param {number} k
 * @param {number} salt
 * @returns {number}
 */
function hash01(seed, k, salt) {
  const v = Math.sin(k * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * 片側の壁の口の中心の奥行き（弧長）を、手前から to まで返す。隣の口との間隔は 12〜20m で、seed と左右で決まる。
 * 最初の口は gapMin〜gapMax の位置（始点からも同じ間隔）。
 * @param {number} seed
 * @param {-1 | 1} side  -1 は左壁、1 は右壁
 * @param {number} to    ここまでの口を返す [m]
 * @returns {number[]}
 */
export function openingCenters(seed, side, to) {
  const salt = side < 0 ? SALT_OPENING.left : SALT_OPENING.right;
  /** @type {number[]} */
  const out = [];
  let z = 0;
  for (let k = 0; ; k++) {
    z += OPENING.gapMin + (OPENING.gapMax - OPENING.gapMin) * hash01(seed, k, salt);
    if (!(z <= to)) return out;
    out.push(z);
  }
}

/**
 * 目標の奥行き target に最も近い口の中心（minZ 以上のもの）。口が無ければ null。
 * @param {number} seed
 * @param {-1 | 1} side
 * @param {number} target
 * @param {number} minZ
 * @returns {number | null}
 */
export function nearestOpening(seed, side, target, minZ) {
  let best = null;
  for (const z of openingCenters(seed, side, Math.max(target, minZ) + OPENING.gapMax)) {
    if (z < minZ) continue;
    if (best === null || Math.abs(z - target) < Math.abs(best - target)) best = z;
  }
  return best;
}

/**
 * 時刻 prev から time の間に、横断者を出して動かし、抜けた者を消した新しい配列を返す。
 * 出現するのは両側が壁の連絡通路だけ（ホームの線路側には出ない）。
 * @param {import('./types.js').WorldState} state 移動前の状態
 * @param {number} time 移動後の時刻 [s]
 * @param {number} playerZ 移動後のプレイヤーの足元
 * @param {import('./types.js').Tunables} tunables
 * @returns {import('./types.js').Walker[]}
 */
function stepCrossers(state, time, playerZ, tunables) {
  const dt = time - state.time;
  const kept = (state.crossers ?? [])
    .map((c) => ({ ...c, ...stepCrosser({ ...c, vz: c.speed }, dt) }))
    .filter((c) => !crosserDone(c, CORRIDOR) && c.z > playerZ - BEHIND_LIMIT);
  const options = { rate: tunables.crossRate };
  const born = crossersBetween(state.time, time, state.seed, options).flatMap((e) => {
    // 出現の奥行きは、直近の口の中心へ丸める（口のない壁から湧かせない。出現数は変えない）
    const z = nearestOpening(
      state.seed,
      e.side,
      state.player.z + e.ahead,
      state.player.z + OPENING_AHEAD_MIN,
    );
    if (z === null || wallsAt(state.course, z).left === null) return [];
    const c = crosserStart(e, e.side < 0 ? CORRIDOR.leftX : CORRIDOR.rightX);
    return [{ id: ID_BASE + e.k, kind: /** @type {const} */ ('crowd'), ...c, z, speed: c.vz }];
  });
  return [...kept, ...born];
}

/**
 * advance が返す状態へ足す { crossers }。横断者がいない（かつ元から無い）ときは空のオブジェクトで、状態の形を変えない。
 * @param {import('./types.js').WorldState} state 移動前の状態
 * @param {number} time 移動後の時刻 [s]
 * @param {number} playerZ 移動後のプレイヤーの足元
 * @param {import('./types.js').Tunables} tunables
 * @returns {{ crossers?: import('./types.js').Walker[] }}
 */
export function crossingPatch(state, time, playerZ, tunables) {
  if (!state.crossers && !(tunables.crossRate > 0)) return {};
  return { crossers: stepCrossers(state, time, playerZ, tunables) };
}
