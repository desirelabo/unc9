// 犯人の歩いた距離ごとに 1 歩ぶんの跡（ウンコそのもの 'poop'／だれかに踏まれて潰れたウンコ 'smear'）を作る純粋関数。
// フレームの刻みに依存しないよう、歩幅 stride の整数倍の位置（k × stride）だけで判定し、状態を持たない。

/**
 * @typedef {'poop' | 'smear'} FootprintForm
 * @typedef {{ x: number, z: number, side: -1 | 1, form: FootprintForm }} Footprint
 * @typedef {{ stride: number, halfGap: number, jitterX: number, poopJitterX: number, poopRate: number }} FootprintOptions
 */

/** 歩幅・足幅・乱れ・ウンコ割合の既定値 */
export const DEFAULTS = Object.freeze({
  stride: 0.65,
  halfGap: 0.12,
  jitterX: 0.03,
  poopJitterX: 0.1,
  poopRate: 0.4,
});

/** 乱数の塩（形・潰れたウンコの横ぶれ・ウンコの横ぶれで別系列を使う） */
const SALT_FORM = 1;
const SALT_SMEAR_X = 2;
const SALT_POOP_X = 3;
/** 同じ形が 4 回連続しない判定で、過去へさかのぼる上限（交互の 3 連が見つからない極端な設定用） */
const MAX_LOOKBACK = 128;

/**
 * seed・区切り k・塩 salt から決まる 0 以上 1 未満の決定的な乱数（sim.js の hash01 と同形）
 * @param {number} seed @param {number} k @param {number} salt
 * @returns {number}
 */
function hash01(seed, k, salt) {
  const v = Math.sin(k * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** @param {FootprintForm} form @returns {FootprintForm} */
const flipForm = (form) => (form === 'poop' ? 'smear' : 'poop');

/**
 * 連続制限を掛ける前の、区切り k 単独の形
 * @param {number} seed @param {number} k @param {number} poopRate
 * @returns {FootprintForm}
 */
function rawFormAt(seed, k, poopRate) {
  return hash01(seed, k, SALT_FORM) < poopRate ? 'poop' : 'smear';
}

/**
 * 過去の影響が切れる基準点を探す。生の形が交互（A, B, A）に並ぶ箇所の 1 つ先からは、
 * それ以前の履歴に依らず同じ列になるため、そこから k まで前向きに再計算すれば状態不要で一貫する。
 * @param {number} seed @param {number} k @param {number} poopRate
 * @returns {number}
 */
function findAnchor(seed, k, poopRate) {
  const limit = k - MAX_LOOKBACK;
  let r1 = rawFormAt(seed, k, poopRate);
  let r2 = rawFormAt(seed, k - 1, poopRate);
  for (let m = k - 2; m >= limit; m--) {
    const r0 = rawFormAt(seed, m, poopRate);
    if (r0 !== r2 && r2 !== r1) return m + 1;
    r1 = r2;
    r2 = r0;
  }
  // 生の形がすべて同じなど交互箇所が無い場合でも区間分割でずれないよう、4 の倍数にそろえる
  return Math.floor(limit / 4) * 4;
}

/**
 * 区切り k の形を状態なしで決める（直前 3 つ k-1・k-2・k-3 がすべて同じ形なら逆の形にする）
 * @param {number} seed @param {number} k @param {number} poopRate
 * @returns {FootprintForm}
 */
function formAt(seed, k, poopRate) {
  const start = findAnchor(seed, k, poopRate);
  /** @type {FootprintForm | null} */
  let p3 = null;
  /** @type {FootprintForm | null} */
  let p2 = null;
  /** @type {FootprintForm | null} */
  let p1 = null;
  /** @type {FootprintForm} */
  let cur = rawFormAt(seed, start, poopRate);
  for (let j = start; j <= k; j++) {
    cur = p1 !== null && p1 === p2 && p2 === p3 ? flipForm(p1) : rawFormAt(seed, j, poopRate);
    p3 = p2;
    p2 = p1;
    p1 = cur;
  }
  return cur;
}

/**
 * 部分指定の options を既定値で埋めて新しい設定オブジェクトを返す
 * @param {Partial<FootprintOptions> | undefined} options
 * @returns {FootprintOptions}
 */
function resolveOptions(options) {
  if (!options) return DEFAULTS;
  return {
    stride: options.stride ?? DEFAULTS.stride,
    halfGap: options.halfGap ?? DEFAULTS.halfGap,
    jitterX: options.jitterX ?? DEFAULTS.jitterX,
    poopJitterX: options.poopJitterX ?? DEFAULTS.poopJitterX,
    poopRate: options.poopRate ?? DEFAULTS.poopRate,
  };
}

/**
 * 区切り k の 1 歩ぶんの跡を作る
 * @param {number} k @param {number} culpritX @param {number} seed @param {FootprintOptions} cfg
 * @returns {Footprint}
 */
function printAt(k, culpritX, seed, cfg) {
  /** @type {-1 | 1} */
  const side = k % 2 === 0 ? -1 : 1;
  const form = formAt(seed, k, cfg.poopRate);
  const jitter = form === 'smear' ? cfg.jitterX : cfg.poopJitterX;
  const salt = form === 'smear' ? SALT_SMEAR_X : SALT_POOP_X;
  const offset = (hash01(seed, k, salt) * 2 - 1) * jitter;
  const baseX = form === 'smear' ? culpritX + side * cfg.halfGap : culpritX;
  return { x: baseX + offset, z: k * cfg.stride, side, form };
}

/**
 * 区間 (prevZ, nextZ] に含まれる stride の整数倍の位置（k × stride）ごとに 1 歩ぶんの跡を z 昇順で返す。
 * 呼び出し形は printsBetween(prevZ, nextZ, culpritX, seed, options)（ESLint max-params 4 のため第 4 引数以降をタプル残余で受ける）。
 * @param {number} prevZ 移動前の通路距離 [m]
 * @param {number} nextZ 移動後の通路距離 [m]
 * @param {number} culpritX 犯人の横位置 [m]
 * @param {[seed: number, options?: Partial<FootprintOptions>]} rest シードと省略可能な設定
 * @returns {Footprint[]}
 */
export function printsBetween(prevZ, nextZ, culpritX, ...rest) {
  const [seed, options] = rest;
  const cfg = resolveOptions(options);
  if (!(nextZ > prevZ) || !(cfg.stride > 0) || !Number.isFinite(prevZ) || !Number.isFinite(nextZ)) {
    return [];
  }
  const from = Math.floor(prevZ / cfg.stride);
  const to = Math.floor(nextZ / cfg.stride);
  /** @type {Footprint[]} */
  const out = [];
  for (let k = from + 1; k <= to; k++) {
    out.push(printAt(k, culpritX, seed, cfg));
  }
  return out;
}
