// 横断歩行者を世界へ入れる（出現→移動→消去）。crossers.js の純粋関数を、WorldState の crossers へつなぐ。
// 横断者は people とは別の配列で持つので、押し合い（separate）・再配置・犯人の選出・人数の指標には入らない。
import { CORRIDOR } from './constants.js';
import { crosserDone, crossersBetween, crosserStart, stepCrosser } from './crossers.js';
import { wallsAt } from './course.js';

/** 横断者の id の起点（群衆の id と重ならないようにする） */
const ID_BASE = 100000;
/** プレイヤーより、これ以上後ろへ抜けた横断者は消す [m]（sim.js の BEHIND_LIMIT と同じ） */
const BEHIND_LIMIT = 2;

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
    const z = state.player.z + e.ahead;
    if (wallsAt(state.course, z).left === null) return [];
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
