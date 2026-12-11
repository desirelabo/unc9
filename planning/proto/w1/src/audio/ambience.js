// 【T56 担当】駅の環境音を合成して、engine の 3 帯の入口へ流す（sound-w1.md 5.5）。実在の駅の録音は使わない。
// 空気（低い唸り）とざわめき（帯域を絞ったノイズ）をループで流し、反響は自作のインパルス応答を使う。
// ホーム（開けていて長め）と連絡通路（短く、初期反射あり）は別の反響で、区間の種類に応じて切り替える。
import { createRng } from '../core/state.js';

/** @typedef {import('./engine.js').Engine} Engine */
/** @typedef {import('./mix.js').Mix} Mix */

/** ノードのループの長さ [s] */
const NOISE_SECONDS = 2;
const NOISE_SEED = 11;
/** 空気と群衆のざわめきの音量（ごく小さく。初期案） */
const LEVEL = Object.freeze({ air: 0.03, crowd: 0.05 });
/** 区間を切り替えるときの反響のなめらかさ [s] */
const FADE_SECONDS = 0.2;
/** 反響の型。ホームは長め・薄く、通路は短め・初期反射あり（数値は初期案） */
const ROOM = Object.freeze({
  platform: Object.freeze({ seconds: 1.2, decay: 3, early: false }),
  corridor: Object.freeze({ seconds: 0.6, decay: 5, early: true }),
});
/** 通路の初期反射の遅れ [ms] と強さ */
const EARLY_MS = Object.freeze([12, 27, 41]);
const EARLY_LEVEL = 0.5;

/**
 * 長さ分の乱数の列（−1〜1）。
 * @param {number} length
 * @param {() => number} rnd
 * @returns {Float32Array}
 */
export function noiseSamples(length, rnd) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rnd() * 2 - 1;
  return out;
}

/**
 * 自作の反響（インパルス応答）。指数的に小さくなるノイズで、通路は初期反射を足す。
 * @param {number} rate  サンプリング周波数 [Hz]
 * @param {{ seconds: number, decay: number, early: boolean }} room
 * @param {() => number} rnd
 * @returns {Float32Array}
 */
export function impulseResponse(rate, room, rnd) {
  const n = Math.max(1, Math.round(room.seconds * rate));
  const out = noiseSamples(n, rnd);
  for (let i = 0; i < n; i++) out[i] *= (1 - i / n) ** room.decay;
  if (room.early) {
    for (const ms of EARLY_MS) {
      const at = Math.round((ms / 1000) * rate);
      if (at < n) out[at] += EARLY_LEVEL;
    }
  }
  return out;
}

/**
 * ノードを順につなぐ（a → b → c）。
 * @param {AudioNode[]} nodes
 */
function chain(nodes) {
  for (let i = 0; i + 1 < nodes.length; i++) nodes[i].connect(nodes[i + 1]);
}

/**
 * 1 種類の反響を作り、その出力（区間の音量）を返す。出力は 3 帯の入口へ流れる。
 * @param {Engine} engine
 * @param {AudioNode} input 反響に入る音（ノイズの合計）
 * @param {keyof typeof ROOM} key
 * @param {() => number} rnd
 * @returns {GainNode}
 */
function addRoom(engine, input, key, rnd) {
  const { ctx } = engine;
  const room = ROOM[key];
  const conv = ctx.createConvolver();
  const ir = ctx.createBuffer(1, Math.max(1, Math.round(room.seconds * ctx.sampleRate)), ctx.sampleRate);
  ir.getChannelData(0).set(impulseResponse(ctx.sampleRate, room, rnd));
  conv.buffer = ir;
  const zone = ctx.createGain();
  zone.gain.value = 0;
  chain([input, conv, zone]);
  for (const band of engine.inputs) zone.connect(band);
  return zone;
}

/**
 * 環境音を作って流し始める。返す update(mix) で、区間の種類に応じて反響を切り替える。
 * @param {Engine} engine
 * @returns {{ update: (mix: Mix) => void }}
 */
export function createAmbience(engine) {
  const { ctx } = engine;
  const rnd = createRng(NOISE_SEED);

  const length = Math.round(NOISE_SECONDS * ctx.sampleRate);
  const noise = ctx.createBuffer(1, length, ctx.sampleRate);
  noise.getChannelData(0).set(noiseSamples(length, rnd));
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;

  // 空気は低い唸り、群衆のざわめきは帯域を絞ったノイズ。両方を反響の入口へ合わせる
  const roomIn = ctx.createGain();
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = 300;
  const airGain = ctx.createGain();
  airGain.gain.value = LEVEL.air;
  const crowd = ctx.createBiquadFilter();
  crowd.type = 'bandpass';
  crowd.frequency.value = 1500;
  crowd.Q.value = 0.7;
  const crowdGain = ctx.createGain();
  crowdGain.gain.value = LEVEL.crowd;
  chain([src, air, airGain, roomIn]);
  chain([src, crowd, crowdGain, roomIn]);

  const zones = {
    platform: addRoom(engine, roomIn, 'platform', rnd),
    corridor: addRoom(engine, roomIn, 'corridor', rnd),
  };
  src.start();

  /**
   * 区間の種類に合わせて、ホームか通路の反響を、なめらかに入れ替える。
   * @param {Mix} mix
   */
  function update(mix) {
    const t = ctx.currentTime;
    for (const [key, zone] of Object.entries(zones)) {
      zone.gain.setTargetAtTime(mix.zone === key ? 1 : 0, t, FADE_SECONDS);
    }
  }

  return { update };
}
