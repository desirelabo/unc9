// 【T54 担当】数値の表（Patch）から波形（Float32Array）を作る純粋関数。
// 音声ファイルは使わず、すべてその場で合成する。ZzFX の考え方（数値の列 → 波形）を参考にしたが、コードは写していない。
// 乱数は core の createRng（シード付き）を使い、同じ引数なら同じ波形になる。状態には触れない。
import { createRng } from '../core/state.js';

/**
 * @typedef {object} Envelope  音量の形。attack・decay・release は秒、sustain は音量の比（0〜1）
 * @property {number} attack
 * @property {number} decay
 * @property {number} sustain
 * @property {number} release
 */

/**
 * @typedef {object} Patch  SE 1 つ分の数値
 * @property {'sine' | 'triangle' | 'square' | 'sawtooth'} wave  波形の種類
 * @property {number} freq      開始の高さ [Hz]
 * @property {number} endFreq   終わりの高さ [Hz]（freq と同じなら音程は変わらない。対数的に変わる）
 * @property {number} duration  長さ [s]（減衰の尾を含む。release は末尾に収まること）
 * @property {number} volume    全体の音量（0〜1）
 * @property {Envelope} env     音量の形
 * @property {number} noise     ノイズの混ざり方（0＝なし、1＝ノイズだけ）
 * @property {{ type: 'lowpass' | 'highpass' | 'none', cutoff: number }} filter  フィルタ（cutoff は [Hz]）
 */

/**
 * 1 周期の中の位置（0 以上 1 未満）から、波形の値（−1〜1）を返す。
 * @param {Patch['wave']} wave
 * @param {number} cycle
 * @returns {number}
 */
function oscSample(wave, cycle) {
  switch (wave) {
    case 'square':
      return cycle < 0.5 ? 1 : -1;
    case 'sawtooth':
      return 2 * cycle - 1;
    case 'triangle':
      return 1 - 4 * Math.abs(cycle - 0.5);
    default:
      return Math.sin(2 * Math.PI * cycle);
  }
}

/**
 * 区間の中の進み具合（0〜1 に収める）。長さが 0 なら、すぐ終わったとみなして 1 を返す。
 * @param {number} x    区間の中の時刻 [s]
 * @param {number} len  区間の長さ [s]
 * @returns {number}
 */
function ramp(x, len) {
  if (len <= 0) return 1;
  return Math.min(1, Math.max(0, x / len));
}

/**
 * 時刻 t での音量の比（0〜1）。attack で立ち上がり、decay で sustain まで下がり、
 * 末尾の release で 0 へ消える。
 * @param {Envelope} env
 * @param {number} t         時刻 [s]
 * @param {number} duration  全体の長さ [s]
 * @returns {number}
 */
function envelopeAt(env, t, duration) {
  if (t >= duration) return 0;
  const releaseStart = duration - env.release;
  if (t >= releaseStart) return env.sustain * (1 - ramp(t - releaseStart, env.release));
  if (t < env.attack) return ramp(t, env.attack);
  if (t < env.attack + env.decay) return 1 - (1 - env.sustain) * ramp(t - env.attack, env.decay);
  return env.sustain;
}

/**
 * 時刻 t での高さ [Hz]。freq から endFreq へ、対数的に（耳の感じ方に合わせて）変わる。
 * @param {Patch} patch
 * @param {number} t 時刻 [s]
 * @returns {number}
 */
function freqAt(patch, t) {
  return patch.freq * (patch.endFreq / patch.freq) ** ramp(t, patch.duration);
}

/**
 * 1 サンプルずつ通す一次のフィルタを作る。lowpass は高い音を削り、highpass は低い音を削る。
 * @param {Patch['filter']} filter
 * @param {number} sampleRate
 * @returns {(x: number) => number}
 */
function makeFilter(filter, sampleRate) {
  if (filter.type === 'none') return (x) => x;
  const a = 1 - Math.exp((-2 * Math.PI * filter.cutoff) / sampleRate);
  let y = 0;
  /** @param {number} x */
  const lowpass = (x) => {
    y += a * (x - y);
    return y;
  };
  return filter.type === 'highpass' ? (x) => x - lowpass(x) : lowpass;
}

/**
 * 数値の表 1 つから波形を作る。引数は書き換えない。
 * @param {Patch} patch
 * @param {number} sampleRate  サンプリング周波数 [Hz]
 * @param {number} seed        ノイズの乱数のシード（同じ値なら同じ波形）
 * @returns {Float32Array}     −1〜1 に収まる波形。長さは round(duration × sampleRate)
 */
export function renderPatch(patch, sampleRate, seed) {
  const n = Math.max(0, Math.round(patch.duration * sampleRate));
  const out = new Float32Array(n);
  const rnd = createRng(seed);
  const filter = makeFilter(patch.filter, sampleRate);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    phase = (phase + freqAt(patch, t) / sampleRate) % 1;
    const tone = oscSample(patch.wave, phase);
    const hiss = rnd() * 2 - 1;
    const mixed = tone * (1 - patch.noise) + hiss * patch.noise;
    const shaped = filter(mixed) * envelopeAt(patch.env, t, patch.duration) * patch.volume;
    out[i] = Math.max(-1, Math.min(1, shaped));
  }
  return out;
}
