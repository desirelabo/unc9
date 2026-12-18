// 人の型（5 種）と大きさ（3 段）の決め方。seed と id だけで決まる純粋関数で、人の kind（犯人かどうか）は読まない。
// 犯人と群衆で、型と大きさの分布は同じ（型・大きさで犯人を見抜かれないようにする）。

import { hash01 } from '../../core/rand.js';

/** 型の数（1 コート／2 ダウン／3 リュック／4 ワンピース／5 帽子・ロングコート・傘） */
export const LOOKS = 5;
/** 型の番号（0〜4）。型と大きさは別の塩で決めるので、組み合わせは独立に近い @param {number} seed @param {number} id */
export const lookOf = (seed, id) => Math.min(LOOKS - 1, Math.floor(hash01(id, seed, 21) * LOOKS));

export { SIZE_SCALES, sizeIndexOf, sizeScaleOf } from '../../core/person-size.js';
