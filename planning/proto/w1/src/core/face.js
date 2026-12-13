// 顔の生成（福笑い）：シードと人の番号だけから、パーツの種類と置き場所のずれを決める純関数。
// 人が犯人かどうか（kind）は引数に取らない・読まない。顔で犯人は分からない。画面の人の見た目（person-look）とは独立。

/** パーツの種類の数（見本 docs/graphics-mock-w1/montage-preview.html と同じ） */
export const FACE_KINDS = Object.freeze({ shape: 5, hair: 6, brow: 3, eye: 4, nose: 4, extra: 5 });

/** 福笑いのずれ：位置 dx・dy は顔の半径を 1 とした割合、rot は rad、sc は大きさの倍率。amp が各値の最大のずれ（sc は 1 ± amp[3]） */
const JIT = Object.freeze({
  hair: [0.08, 0.05, 0.12, 0.08],
  browL: [0.1, 0.1, 0.25, 0.15],
  browR: [0.1, 0.1, 0.25, 0.15],
  eyeL: [0.1, 0.1, 0.2, 0.2],
  eyeR: [0.1, 0.1, 0.2, 0.2],
  nose: [0.12, 0.1, 0.2, 0.2],
  mouth: [0.14, 0.09, 0.18, 0.18],
  extra: [0.05, 0.05, 0.1, 0],
});
/** ずれを持つパーツの名前（置く順） */
export const FACE_SLOTS = Object.freeze(Object.keys(JIT));

/** パーツが飛んでくる元の距離（顔の半径に対する割合）と、元の回転の幅 [rad] */
const FLY = Object.freeze({ dist: 2.6, rot: 2.2 });

/** 表情の名前（見本と同じ 5 つ） */
export const EXPRESSIONS = Object.freeze(['neutral', 'worry', 'sad', 'surprise', 'smirk']);
const PICKED_MISS = Object.freeze(['worry', 'sad']);
const HIT = Object.freeze(['surprise', 'smirk']);

/**
 * 小さな乱数（mulberry32）。同じ数から同じ列が出る
 * @param {number} seed
 * @returns {() => number} 0 以上 1 未満
 */
function rngOf(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * シードと番号から乱数の種を混ぜる（近い値でも列が似ないように）
 * @param {number} seed @param {number} id @param {number} salt
 * @returns {() => number}
 */
function rngFor(seed, id, salt) {
  const a = Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(id | 0, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35);
  const r = rngOf(a);
  r(); // 最初の 1 つは種に近いので捨てる
  return r;
}

/**
 * @typedef {{ dx: number, dy: number, rot: number, sc: number }} PartJit 置き場所のずれ（福笑い）
 * @typedef {{ x: number, y: number, rot: number }} PartFly 飛んでくる元の位置と回転（顔の半径を 1 とする）
 * @typedef {{ id: number, shape: number, hair: number, brow: number, eye: number, nose: number, extra: number,
 *   jit: Record<string, PartJit>, fly: Record<string, PartFly> }} Face
 */

/**
 * 顔：パーツの種類と福笑いのずれ。引数は seed と id だけ（kind は取らない）。同じ入力なら同じ顔
 * @param {number} seed @param {number} id
 * @returns {Face}
 */
export function faceOf(seed, id) {
  const r = rngFor(seed, id, 1);
  const pick = (/** @type {number} */ n) => Math.floor(r() * n);
  const jit = (/** @type {number} */ a) => (r() * 2 - 1) * a;
  const kinds = {
    shape: pick(FACE_KINDS.shape),
    hair: pick(FACE_KINDS.hair),
    brow: pick(FACE_KINDS.brow),
    eye: pick(FACE_KINDS.eye),
    nose: pick(FACE_KINDS.nose),
    extra: pick(FACE_KINDS.extra),
  };
  /** @type {Record<string, PartJit>} */
  const jits = {};
  /** @type {Record<string, PartFly>} */
  const fly = {};
  for (const slot of FACE_SLOTS) {
    const [ax, ay, ar, as] = JIT[/** @type {keyof typeof JIT} */ (slot)];
    jits[slot] = { dx: jit(ax), dy: jit(ay), rot: jit(ar), sc: 1 + jit(as) };
  }
  for (const slot of FACE_SLOTS) {
    const a = r() * Math.PI * 2;
    fly[slot] = { x: Math.cos(a) * FLY.dist, y: Math.sin(a) * FLY.dist, rot: jit(FLY.rot) };
  }
  return { id, ...kinds, jit: jits, fly };
}

/**
 * 結果の場面に応じた表情。どれにするかは seed と id から決まる（決定論）。kind は取らない
 * neutral＝確定時（無表情）／picked-miss＝指名した人がハズレ（困った・悲しい）／
 * culprit-miss＝ハズレたときの本物の犯人（ニヤリ）／hit＝当たり（驚き・ニヤリ）
 * @param {number} seed @param {number} id
 * @param {'neutral' | 'picked-miss' | 'culprit-miss' | 'hit'} outcome
 * @returns {'neutral' | 'worry' | 'sad' | 'surprise' | 'smirk'}
 */
export function expressionFor(seed, id, outcome) {
  const r = rngFor(seed, id, 2);
  if (outcome === 'picked-miss') return /** @type {'worry' | 'sad'} */ (PICKED_MISS[Math.floor(r() * 2)]);
  if (outcome === 'culprit-miss') return 'smirk';
  if (outcome === 'hit') return /** @type {'surprise' | 'smirk'} */ (HIT[Math.floor(r() * 2)]);
  return 'neutral';
}
