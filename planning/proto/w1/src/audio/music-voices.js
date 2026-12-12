// 【T72 担当】音の部品（Web Audio）。鍵盤の音・低音・パッド 1 小節・残響・軟クリップの曲線・音の高さ・楽曲の経路。
// 数値は planning/sound-lab/lab.js と sound-proto2-w1.md 3 節のとおり。乱数は呼ぶ側から rnd で受け取る。

/** 鍵盤の音の部分音：周波数比・音量比・減衰の時定数 [s]（sound-proto2-w1.md 3.1） */
const KEY_PARTIALS = Object.freeze([
  { ratio: 1, amp: 1, tau: 0.4 },
  { ratio: 2, amp: 0.25, tau: 0.18 },
  { ratio: 3.98, amp: 0.08, tau: 0.06 },
]);
/** 鍵盤の音：立ち上がり 8ms、止める前の 20ms の減衰、揺らぎ（高さ ±0.3%・音量 ±15%） */
const KEY_ATTACK = 0.008;
const FADE_OUT = 0.02;
const PITCH_JITTER = 0.003;
const LEVEL_JITTER = 0.15;

/** 低音：立ち上がり 10ms、時定数 0.25 秒。部分音は基音・2 倍音 0.5・3 倍音 0.3 */
const BASS_ATTACK = 0.01;
const BASS_TAU = 0.25;
const BASS_PARTIALS = Object.freeze([
  { ratio: 1, amp: 1 },
  { ratio: 2, amp: 0.5 },
  { ratio: 3, amp: 0.3 },
]);

/** パッド：立ち上がり 1.2 秒・離し 1.5 秒（前の和音と重なる）・末尾の余裕 */
const PAD_ATTACK = 1.2;
const PAD_RELEASE = 1.5;
const PAD_TAIL = 0.05;
/** パッドの 1 声のずらし（セント）。sine は −4、triangle は +4 */
/** @type {readonly { type: OscillatorType, cents: number }[]} */
const PAD_DETUNE = Object.freeze([
  { type: 'sine', cents: -4 },
  { type: 'triangle', cents: 4 },
]);

/** 残響へ送る量（lab.js の SEND）。パッドのフィルタ（lowpass 1400Hz・Q 0.5）と、低音の低域通過（900Hz） */
const SEND = Object.freeze({ key: 0.15, pad: 0.25, arp: 0.2, bass: 0.08 });
const PAD_FILTER_HZ = 1400;
const PAD_Q = 0.5;
const BASS_CUTOFF_HZ = 900;

/**
 * 減衰の包絡を予定する。立ち上がり → 時定数で指数減衰 → 終わりの 20ms で 0 へ。終わりの時刻（5 時定数）を返す。
 * @param {AudioParam} param
 * @param {{ peak: number, t: number, tau: number, attack: number }} env
 * @returns {number}
 */
function decayEnv(param, env) {
  const { peak, t, tau, attack } = env;
  const t1 = t + attack;
  const tEnd = t1 + 5 * tau;
  const tFade = tEnd - FADE_OUT;
  const vFade = peak * Math.exp(-(tFade - t1) / tau);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t1);
  param.setTargetAtTime(0, t1, tau);
  param.setValueAtTime(vFade, tFade);
  param.linearRampToValueAtTime(0, tEnd);
  return tEnd;
}

/**
 * MIDI 番号を周波数 [Hz] にする。
 * @param {number} m
 * @returns {number}
 */
export function mtof(m) {
  return 440 * 2 ** ((m - 69) / 12);
}

/**
 * 鍵盤の音 1 音（拾う音・分散和音で共用）。部分音 3 つを dest へつなぐ。
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {{ freq: number, peak: number, t: number, rnd: () => number }} v freq は基音 [Hz]、peak は基音のピーク
 */
export function keyVoice(ctx, dest, { freq, peak, t, rnd }) {
  const f = freq * (1 + (rnd() * 2 - 1) * PITCH_JITTER);
  const amp = peak * (1 + (rnd() * 2 - 1) * LEVEL_JITTER);
  for (const p of KEY_PARTIALS) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * p.ratio;
    const g = ctx.createGain();
    const tEnd = decayEnv(g.gain, { peak: amp * p.amp, t, tau: p.tau, attack: KEY_ATTACK });
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(tEnd + 0.01);
  }
}

/**
 * 低音の 1 つ（基音・2 倍音・3 倍音）。
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {{ freq: number, peak: number, t: number }} v peak は基音のピーク
 */
export function bassNote(ctx, dest, { freq, peak, t }) {
  for (const p of BASS_PARTIALS) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * p.ratio;
    const g = ctx.createGain();
    const tEnd = decayEnv(g.gain, { peak: peak * p.amp, t, tau: BASS_TAU, attack: BASS_ATTACK });
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(tEnd + 0.01);
  }
}

/**
 * パッド 1 小節。4 声それぞれに sine と triangle を 1 つずつ（±4 セント）。tNext から離して次の和音と重ねる。
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {{ midis: number[], t: number, tNext: number, level: number }} v level は 1 声の音量
 */
export function padChord(ctx, dest, { midis, t, tNext, level }) {
  const group = ctx.createGain();
  group.gain.setValueAtTime(0, t);
  group.gain.linearRampToValueAtTime(1, t + PAD_ATTACK);
  group.gain.setValueAtTime(1, tNext);
  group.gain.linearRampToValueAtTime(0, tNext + PAD_RELEASE);
  group.connect(dest);
  const stopAt = tNext + PAD_RELEASE + PAD_TAIL;
  for (const m of midis) {
    for (const { type, cents } of PAD_DETUNE) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = mtof(m) * 2 ** (cents / 1200);
      const g = ctx.createGain();
      g.gain.value = level / 2;
      osc.connect(g).connect(group);
      osc.start(t);
      osc.stop(stopAt);
    }
  }
}

/**
 * 残響のインパルス応答：ノイズ × 指数減衰（1.2 秒で −60dB）を一次の低域通過に通したもの。左右は別のノイズ。
 * @param {BaseAudioContext} ctx
 * @param {() => number} rnd
 * @returns {AudioBuffer}
 */
export function reverbImpulse(ctx, rnd) {
  const sr = ctx.sampleRate;
  const n = Math.round(1.2 * sr); // 残響時間 1.2 秒
  const ir = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y += 0.25 * (rnd() * 2 - 1 - y); // 高域を弱める一次の係数（約 2.5kHz より上）
      d[i] = y * Math.exp((-6.9078 * i) / n);
    }
  }
  return ir;
}

/**
 * 軟クリップの曲線（tanh）。入力 1.0 で出力 0.76 程度。WaveShaper に渡す。
 * @returns {Float32Array}
 */
export function softClipCurve() {
  const size = 4096;
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i++) curve[i] = Math.tanh((i / (size - 1)) * 2 - 1);
  return curve;
}

/**
 * 楽曲の経路の部品。key は拾う音、layers は層 1・2・3 の入口（音量で on/off）、padIn・bassIn は音の入口（フィルタ付き）
 * @typedef {object} Route
 * @property {GainNode} key
 * @property {{ 1: GainNode, 2: GainNode, 3: GainNode }} layers
 * @property {BiquadFilterNode} padIn
 * @property {BiquadFilterNode} bassIn
 */

/**
 * 楽曲の経路を組む。残響（送りを受けて out へ）、層ごとの GainNode、拾う音の GainNode、パッドと低音のフィルタ。
 * 直接の音と残響の出力は、どちらも out へ。層 1 は常に入り、層 2・3 は最初は消えている。
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} out
 * @param {() => number} rnd 残響の乱数
 * @returns {Route}
 */
export function buildRoute(ctx, out, rnd) {
  const reverbIn = ctx.createGain();
  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx, rnd);
  reverbIn.connect(reverb);
  reverb.connect(out);
  // 入口（音量で on/off）から、直接は out へ、送りは reverbIn へ
  /** @type {(gain: number, send: number) => GainNode} */
  const bus = (gain, send) => {
    const input = ctx.createGain();
    input.gain.value = gain;
    const sendGain = ctx.createGain();
    sendGain.gain.value = send;
    input.connect(out);
    input.connect(sendGain);
    sendGain.connect(reverbIn);
    return input;
  };
  const layer1 = bus(1, SEND.pad);
  const layer2 = bus(0, SEND.arp);
  const layer3 = bus(0, SEND.bass);
  const padIn = ctx.createBiquadFilter();
  padIn.type = 'lowpass';
  padIn.frequency.value = PAD_FILTER_HZ;
  padIn.Q.value = PAD_Q;
  padIn.connect(layer1);
  const bassIn = ctx.createBiquadFilter();
  bassIn.type = 'lowpass';
  bassIn.frequency.value = BASS_CUTOFF_HZ;
  bassIn.connect(layer3);
  return { key: bus(1, SEND.key), layers: { 1: layer1, 2: layer2, 3: layer3 }, padIn, bassIn };
}
