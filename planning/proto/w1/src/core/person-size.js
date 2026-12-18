// 人の大きさ（小・中・大の 3 段）の決め方。seed と id だけで決まる純粋関数で、人の kind（犯人かどうか）は読まない。
// 描画（render/people/person-variant.js）と指名の当たり判定（designate.js）が同じ大きさを使うように、core に置く。
import { hash01 } from './rand.js';

/** 大きさの倍率（小・中・大）。作り置きの絵は変えず、置くときの拡大率で出す */
export const SIZE_SCALES = Object.freeze([0.88, 1, 1.14]);

/** 大きさの段（0〜2） @param {number} seed @param {number} id */
export const sizeIndexOf = (seed, id) =>
  Math.min(SIZE_SCALES.length - 1, Math.floor(hash01(id, seed, 22) * SIZE_SCALES.length));

/** 大きさの倍率（0.88・1・1.14） @param {number} seed @param {number} id */
export const sizeScaleOf = (seed, id) => SIZE_SCALES[sizeIndexOf(seed, id)];
