// 【T56 担当・T73 で変更】駅の環境音を合成して、engine の 3 帯の入口へ流す（sound-w1.md 5.5・3.6）。実在の駅の録音は使わない。
// 静かなピンクノイズ（lab.js の startAmbience と同じ：Paul Kellet の簡易版を 12 秒のループにし、継ぎ目は交差フェードで消す。lowpass 2000Hz・7 秒周期で ±2dB 揺らす）。
// ホーム（開けていて長め）と連絡通路（短く、初期反射あり）は別の反響で、区間の種類に応じて切り替える。
import { createRng } from '../core/state.js';

/** @typedef {import('./engine.js').Engine} Engine */
/** @typedef {import('./mix.js').Mix} Mix */

/** ピンクノイズのループの長さ [s]。継ぎ目は LOOP_FADE_SECONDS の交差フェードで作る */
const LOOP_SECONDS = 12;
const LOOP_FADE_SECONDS = 1;
const NOISE_SEED = 11;
/** ピンクノイズの lowpass の境目 [Hz]（lab.js と同じ） */
const PINK_LOWPASS_HZ = 2000;
/** 揺れの周期 [Hz]（7 秒周期）と深さ（±2dB を線形にした値。lab.js と同じ） */
const LFO_HZ = 1 / 7;
const LFO_DEPTH = 0.2589;
/**
 * 環境音の音量（lab.js の ambience 0.26 を 3 帯に分けるため 3 で割る。3 帯を足すと、ほぼ同じ大きさになるよう）。
 * 約 −32 LUFS の目安は設計どおりだが、ゲーム中の実測はまだ（耳と sound-meter で後日確かめる）。
 */
const LEVEL = Object.freeze({ ambience: 0.26 / 3 });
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
function noiseSamples(length, rnd) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rnd() * 2 - 1;
  return out;
}

/**
 * Paul Kellet の簡易ピンクノイズ（3dB/oct）の 1 標本を、白色ノイズの値 w から作る状態つきの関数。
 * @returns {(w: number) => number}
 */
function pinkFilter() {
  const b = [0, 0, 0, 0, 0, 0, 0];
  return (w) => {
    b[0] = 0.99886 * b[0] + w * 0.0555179;
    b[1] = 0.99332 * b[1] + w * 0.0750759;
    b[2] = 0.969 * b[2] + w * 0.153852;
    b[3] = 0.8665 * b[3] + w * 0.3104856;
    b[4] = 0.55 * b[4] + w * 0.5329522;
    b[5] = -0.7616 * b[5] - w * 0.016898;
    const y = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.11;
    b[6] = w * 0.115926;
    return y;
  };
}

/**
 * 継ぎ目なしのピンクノイズのループ（lab.js の pinkNoiseBuffer と同じ作り。モノラル）。
 * 余分に作った末尾を、先頭へ交差フェードで重ねて継ぎ目を消す。
 * @param {BaseAudioContext} ctx
 * @param {() => number} rnd
 * @returns {AudioBuffer}
 */
function pinkLoop(ctx, rnd) {
  const sr = ctx.sampleRate;
  const n = Math.round(LOOP_SECONDS * sr);
  const f = Math.round(LOOP_FADE_SECONDS * sr);
  const pink = pinkFilter();
  const y = new Float32Array(n + f);
  for (let i = 0; i < n + f; i++) y[i] = pink(rnd() * 2 - 1);
  const buf = ctx.createBuffer(1, n, sr);
  const out = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    if (i < f) {
      const a = ((i / f) * Math.PI) / 2;
      out[i] = y[i] * Math.sin(a) + y[n + i] * Math.cos(a);
    } else {
      out[i] = y[i];
    }
  }
  return buf;
}

/**
 * 自作の反響（インパルス応答）。指数的に小さくなるノイズで、通路は初期反射を足す。
 * @param {number} rate  サンプリング周波数 [Hz]
 * @param {{ seconds: number, decay: number, early: boolean }} room
 * @param {() => number} rnd
 * @returns {Float32Array}
 */
function impulseResponse(rate, room, rnd) {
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
 * @param {AudioNode} input 反響に入る音（ピンクノイズ）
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

  // ピンクノイズを lowpass 2000Hz に通し、7 秒周期で音量を揺らして、反響の入口へ流す
  const src = ctx.createBufferSource();
  src.buffer = pinkLoop(ctx, rnd);
  src.loop = true;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = PINK_LOWPASS_HZ;
  const level = ctx.createGain();
  level.gain.value = LEVEL.ambience;
  const roomIn = ctx.createGain();
  const lfo = ctx.createOscillator();
  lfo.frequency.value = LFO_HZ;
  const depth = ctx.createGain();
  depth.gain.value = LEVEL.ambience * LFO_DEPTH;
  lfo.connect(depth);
  depth.connect(level.gain);
  chain([src, lowpass, level, roomIn]);

  const zones = {
    platform: addRoom(engine, roomIn, 'platform', rnd),
    corridor: addRoom(engine, roomIn, 'corridor', rnd),
  };
  src.start();
  lfo.start();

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
