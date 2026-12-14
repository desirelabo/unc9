// 自分の足跡（ウンコを踏んだ跡）。踏んだ場所に「踏みつぶし」（splat）を残し、踏んだあと数歩は、歩幅ごとに靴底の跡（sole）を残す。
// 靴底の跡は歩くたびに薄れ（level 1→0）、汚れが落ちたら残さない。状態は持たず、前の跡の配列と今回の動きから、新しい配列を返す純粋関数。
import { footDepth } from './foot.js';

/** 足跡のきまり：dirtyStrides＝踏んだあと靴底の跡を残す歩数、stride＝歩幅 [m]、halfGap＝左右の足の横の間隔の半分 [m]、keepBehind＝後ろへ消えるまで残す距離 [m]、max＝同時に持つ上限 */
export const PRINT = Object.freeze({ dirtyStrides: 5, stride: 0.65, halfGap: 0.13, keepBehind: 4, max: 16 });

/** 歩幅の番号（歩幅ごとに 1 つ増える） @param {number} z */
const strideIndex = (z) => Math.floor(z / PRINT.stride);

/**
 * 足跡の配列を 1 フレーム進める。
 * @param {readonly import('./types.js').PrintMark[]} prints  前の足跡
 * @param {{ hits: readonly { x: number, z: number }[], prevZ: number, z: number, x: number, time: number, foot?: number }} step
 *   hits＝このフレームで踏んだウンコの位置、prevZ・z＝プレイヤーの位置の前後、x＝横位置、time＝今の時刻、foot＝足の前後のずれ footOffset [m]（足を前へ出していれば、靴底の跡もその分前に付く）
 * @returns {import('./types.js').PrintMark[]}
 */
export function stepPrints(prints, { hits, prevZ, z, x, time, foot = 0 }) {
  /** @type {import('./types.js').PrintMark[]} */
  const out = prints.filter((p) => p.z > z - PRINT.keepBehind);
  const splatK = lastSplatStride(out, hits);
  for (const h of hits) {
    const side = Math.floor((h.z * 1000 + h.x * 100) % 2) === 0 ? -1 : 1;
    out.push({ x: h.x, z: h.z, side, bornAt: time, form: 'splat', level: 1 });
  }
  for (let k = strideIndex(prevZ) + 1; k <= strideIndex(z); k++) {
    const n = k - splatK;
    if (splatK === -Infinity || n < 1 || n > PRINT.dirtyStrides) continue;
    const side = k % 2 === 0 ? -1 : 1;
    const level = 1 - (n - 1) / PRINT.dirtyStrides;
    out.push({
      x: x + side * PRINT.halfGap,
      z: z + footDepth({ footOffset: foot }),
      side,
      bornAt: time,
      form: 'sole',
      level,
    });
  }
  return out.slice(-PRINT.max);
}

/**
 * 直近に踏んだ位置の歩幅の番号（今回踏んだものを優先。なければ残っている最新の splat。踏んでいなければ -Infinity）。
 * @param {readonly import('./types.js').PrintMark[]} prints
 * @param {readonly { z: number }[]} hits
 */
function lastSplatStride(prints, hits) {
  if (hits.length > 0) return strideIndex(hits[hits.length - 1].z);
  for (let i = prints.length - 1; i >= 0; i--)
    if (prints[i].form === 'splat') return strideIndex(prints[i].z);
  return -Infinity;
}
