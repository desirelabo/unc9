// 通路の左右の壁にある横道から出てきて横断する歩行者の、出現と移動の純粋関数。
// Math.random は使わず、seed と出現番号 k のハッシュだけで決定的に生成する（フレーム刻みに依存しない）。

/**
 * @typedef {{ rate: number, speedMin: number, speedMax: number, vzMax: number, aheadMin: number, aheadMax: number }} CrosserOptions
 * @typedef {{ k: number, time: number, side: -1 | 1, speed: number, vz: number, ahead: number }} CrosserEvent
 * @typedef {{ x: number, z: number, vx: number, vz: number, side: -1 | 1 }} Crosser
 * @typedef {{ leftX: number, rightX: number }} CorridorBounds
 */

/** 横断歩行者の出現・速度・出現距離の既定値 */
export const CROSSERS = Object.freeze({
  rate: 0.2, // 1 秒あたりの出現数の平均 [人/s]
  speedMin: 0.9, // 横断速度の下限 [m/s]
  speedMax: 1.4, // 横断速度の上限 [m/s]
  vzMax: 0.4, // 前進速度の上限 [m/s]（0 は真横）
  aheadMin: 6, // 出現時のプレイヤー前方距離の下限 [m]
  aheadMax: 10, // 出現時のプレイヤー前方距離の上限 [m]
});

/** 乱数の塩（時刻・左右・横速度・前速度・出現距離で別系列を使う） */
const SALT_TIME = 1;
const SALT_SIDE = 2;
const SALT_SPEED = 3;
const SALT_VZ = 4;
const SALT_AHEAD = 5;
/** 反対側の壁を越えて消えるまでの余白 [m] */
const EXIT_MARGIN = 0.5;

/**
 * seed・番号 k・塩 salt から決まる 0 以上 1 未満の決定的な乱数（footprints.js と同形）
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
 * 部分指定された options を CROSSERS で補完する
 * @param {Partial<CrosserOptions>} [options]
 * @returns {CrosserOptions}
 */
function resolveOptions(options) {
  if (!options) return CROSSERS;
  return {
    rate: options.rate ?? CROSSERS.rate,
    speedMin: options.speedMin ?? CROSSERS.speedMin,
    speedMax: options.speedMax ?? CROSSERS.speedMax,
    vzMax: options.vzMax ?? CROSSERS.vzMax,
    aheadMin: options.aheadMin ?? CROSSERS.aheadMin,
    aheadMax: options.aheadMax ?? CROSSERS.aheadMax,
  };
}

/**
 * 番号 k の横断者出現イベントを 1 件作る
 * @param {number} k
 * @param {number} time
 * @param {number} seed
 * @param {CrosserOptions} opts
 * @returns {CrosserEvent}
 */
function eventAt(k, time, seed, opts) {
  /** @type {-1 | 1} */
  const side = hash01(seed, k, SALT_SIDE) < 0.5 ? -1 : 1;
  const speed = opts.speedMin + (opts.speedMax - opts.speedMin) * hash01(seed, k, SALT_SPEED);
  const vz = opts.vzMax * hash01(seed, k, SALT_VZ);
  const ahead = opts.aheadMin + (opts.aheadMax - opts.aheadMin) * hash01(seed, k, SALT_AHEAD);
  return { k, time, side, speed, vz, ahead };
}

/**
 * 時刻区間 (prevTime, nextTime] に出現する横断歩行者を時刻昇順で返す。
 * k 番目の出現時刻を (k + u_k) / rate とすることで、区間の分割方法によらず同じ結果を保つ。
 * @param {number} prevTime 直前の時刻 [s]
 * @param {number} nextTime 現在の時刻 [s]
 * @param {number} seed     乱数シード
 * @param {Partial<CrosserOptions>} [options]
 * @returns {CrosserEvent[]}
 */
export function crossersBetween(prevTime, nextTime, seed, options) {
  const opts = resolveOptions(options);
  if (!Number.isFinite(prevTime) || !Number.isFinite(nextTime) || nextTime <= prevTime) return [];
  if (!Number.isFinite(opts.rate) || opts.rate <= 0) return [];
  const kStart = Math.max(0, Math.floor(prevTime * opts.rate) - 1);
  const kEnd = Math.max(0, Math.ceil(nextTime * opts.rate) + 1);
  /** @type {CrosserEvent[]} */
  const out = [];
  for (let k = kStart; k <= kEnd; k++) {
    const time = (k + hash01(seed, k, SALT_TIME)) / opts.rate;
    if (time > prevTime && time <= nextTime) out.push(eventAt(k, time, seed, opts));
  }
  return out;
}

/**
 * 出現イベントと壁の位置から、横断歩行者の初期状態を作る（z は呼び出し側が ahead を足す）
 * @param {CrosserEvent} event
 * @param {number} wallX 左壁なら CORRIDOR.leftX、右壁なら CORRIDOR.rightX [m]
 * @returns {Crosser}
 */
export function crosserStart(event, wallX) {
  return {
    x: wallX,
    z: 0,
    vx: -event.side * event.speed,
    vz: event.vz,
    side: event.side,
  };
}

/**
 * 横断歩行者を dt 秒だけ一定速度で進めた新しい状態を返す（入力は書き換えない）
 * @param {Crosser} c
 * @param {number} dt 経過時間 [s]
 * @returns {Crosser}
 */
export function stepCrosser(c, dt) {
  const step = Number.isFinite(dt) ? dt : 0;
  return {
    x: c.x + c.vx * step,
    z: c.z + c.vz * step,
    vx: c.vx,
    vz: c.vz,
    side: c.side,
  };
}

/**
 * 横断歩行者が反対側の壁を越えたか（余白 0.5m を含めて通過したか）を返す
 * @param {Crosser} c
 * @param {CorridorBounds} bounds
 * @returns {boolean}
 */
export function crosserDone(c, bounds) {
  if (c.vx > 0) return c.x >= bounds.rightX + EXIT_MARGIN;
  if (c.vx < 0) return c.x <= bounds.leftX - EXIT_MARGIN;
  return false;
}
