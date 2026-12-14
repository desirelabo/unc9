// 本物のアイテムを「人が落とした」ように出す：前方 DROP_RANGE の人を 1 人選び、その足元へ置く（純粋関数）。
// 選ぶのは人数で一様（犯人も群衆も同じ確率）。該当者がいなければ、従来どおり前方のランダムな位置。
import { ITEM_KINDS, REAL_ITEM, SIDESTEP } from './constants.js';

/** 落とし主にできる前方の範囲 [m]（REAL_ITEM の範囲とは別。ここだけで調整する） */
export const DROP_RANGE = Object.freeze({ min: 6, max: 14 });

/**
 * 本物を 1 個作る。
 * @param {{ z: number }} player
 * @param {readonly { x: number, z: number }[]} people
 * @param {number} time
 * @param {() => number} rnd
 */
export function dropItem(player, people, time, rnd) {
  const near = people.filter((p) => p.z - player.z >= DROP_RANGE.min && p.z - player.z <= DROP_RANGE.max);
  const who = near.length > 0 ? near[Math.min(Math.floor(rnd() * near.length), near.length - 1)] : null;
  const x = who ? who.x : SIDESTEP.minX + rnd() * (SIDESTEP.maxX - SIDESTEP.minX);
  const z = who ? who.z : player.z + REAL_ITEM.aheadMin + rnd() * (REAL_ITEM.aheadMax - REAL_ITEM.aheadMin);
  return { x, z, bornAt: time, kind: ITEM_KINDS[Math.floor(rnd() * ITEM_KINDS.length)], fake: false };
}
