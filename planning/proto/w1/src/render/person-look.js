// 人の型（5 種）と大きさ（3 段）の決め方。seed と id だけで決まる純粋関数で、人の kind（犯人かどうか）は読まない。
// 犯人と群衆で、型と大きさの分布は同じ（型・大きさで犯人を見抜かれないようにする）。

/** 型の数（1 コート／2 ダウン／3 リュック／4 ワンピース／5 帽子・ロングコート・傘） */
export const LOOKS = 5;
/** 大きさの倍率（小・中・大）。作り置きの絵は変えず、置くときの拡大率で出す */
export const SIZE_SCALES = Object.freeze([0.88, 1, 1.14]);

/**
 * 人とシードから決まる 0 以上 1 未満の値（core の hash01 と同じ形。乱数の列を使わない）
 * @param {number} id @param {number} seed @param {number} salt
 */
function hash01(id, seed, salt) {
  const h = Math.sin(id * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

/** 型の番号（0〜4）。型と大きさは別の塩で決めるので、組み合わせは独立に近い @param {number} seed @param {number} id */
export const lookOf = (seed, id) => Math.min(LOOKS - 1, Math.floor(hash01(id, seed, 21) * LOOKS));

/** 大きさの段（0〜2） @param {number} seed @param {number} id */
export const sizeIndexOf = (seed, id) =>
  Math.min(SIZE_SCALES.length - 1, Math.floor(hash01(id, seed, 22) * SIZE_SCALES.length));

/** 大きさの倍率（0.88・1・1.14） @param {number} seed @param {number} id */
export const sizeScaleOf = (seed, id) => SIZE_SCALES[sizeIndexOf(seed, id)];
