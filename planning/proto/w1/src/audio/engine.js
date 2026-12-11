// 【T56 担当】Web Audio の音の経路を組む。SE は圧縮と全体音量へ直接つなぎ、環境音は 3 帯それぞれのローパスを通ってから圧縮へ入る。
// SE は帯のローパスを通らない（情報の音をこもらせないため）。同時に鳴らす SE は 16 個まで。鳴り終わった音のノードは外す。
// 状態は読まない（Mix の値を受け取るだけ）。AudioContext は makeContext() で作り、テストでは偽物を渡す。

/** @typedef {import('./mix.js').Mix} Mix */

/** 同時に鳴らす SE の上限 */
const MAX_VOICES = 16;
/** 焦点・帯の値を切り替えるときのなめらかさ [s]（sound-w1.md 5.2 の 50ms） */
const RAMP_SECONDS = 0.05;
/** 全体音量の初期値（耳で調整する） */
const MASTER_GAIN = 0.8;
/** 減速中（muffle が 1）にローパスの境目を下げる割合 */
const MUFFLE_DEPTH = 0.6;
/** ローパスの境目の下限 [Hz]（これより下げるとこもりすぎる） */
const MIN_CUTOFF_HZ = 300;
/** 帯の数（Mix.bands の順は 近く・中・遠く） */
const BAND_COUNT = 3;

/**
 * 音の経路の入口。環境音の入力（inputs）は帯の順に並ぶ。
 * @typedef {object} Engine
 * @property {AudioContext} ctx
 * @property {GainNode[]} inputs  環境音をつなぐ入口（近く・中・遠く）
 * @property {(samples: Float32Array, opts?: { volume?: number }) => boolean} play  one-shot の SE を鳴らす。上限なら false
 * @property {(mix: Mix) => void} setMix  帯のローパスと音量を、なめらかに目標へ寄せる
 * @property {() => number} voiceCount    いま鳴っている SE の数
 * @property {() => void} suspend         裏に回ったときに止める（失敗しても落とさない）
 * @property {() => void} resume          戻ったときに再開する（失敗しても落とさない）
 */

/**
 * 焦点に連動する境目を、減速の強さで少し下げる。下限より下へは下げない。
 * @param {number} cutoffHz
 * @param {number} muffle 0〜1
 * @returns {number}
 */
function effectiveCutoff(cutoffHz, muffle) {
  return Math.max(MIN_CUTOFF_HZ, cutoffHz * (1 - MUFFLE_DEPTH * muffle));
}

/**
 * 3 帯それぞれの経路（入口 → ローパス → 音量 → 圧縮）を作る。
 * @param {AudioContext} ctx
 * @param {AudioNode} out 圧縮（すべての帯がつながる先）
 * @returns {{ input: GainNode, filter: BiquadFilterNode, gain: GainNode }[]}
 */
function buildBands(ctx, out) {
  return Array.from({ length: BAND_COUNT }, () => {
    const input = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const gain = ctx.createGain();
    input.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    return { input, filter, gain };
  });
}

/**
 * 音をならさない操作（suspend・resume）を、失敗しても例外を外へ出さずに行う。
 * @param {() => Promise<void>} action
 */
function quietly(action) {
  try {
    action().catch(() => {});
  } catch {
    // 失敗してもゲームは止めない
  }
}

/**
 * Web Audio の音の経路を組む。AudioContext が作れない（null）ときは何も作らず null を返す。
 * @param {() => AudioContext | null} makeContext
 * @returns {Engine | null}
 */
export function createEngine(makeContext) {
  const ctx = makeContext();
  return ctx ? buildEngine(ctx) : null;
}

/**
 * 与えられた AudioContext の上に、音の経路を組む。
 * @param {AudioContext} ctx
 * @returns {Engine}
 */
function buildEngine(ctx) {
  const master = ctx.createGain();
  master.gain.value = MASTER_GAIN;
  const limiter = ctx.createDynamicsCompressor();
  limiter.connect(master);
  master.connect(ctx.destination);

  const seBus = ctx.createGain();
  seBus.connect(limiter);

  const bands = buildBands(ctx, limiter);
  let voices = 0;

  /**
   * one-shot の SE を 1 つ鳴らす。終わったらノードを外して空きを作る。
   * @param {Float32Array} samples
   * @param {{ volume?: number }} [opts]
   * @returns {boolean} 鳴らせたら true（上限に達していたら false）
   */
  function play(samples, opts = {}) {
    if (voices >= MAX_VOICES) return false;
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const amp = ctx.createGain();
    amp.gain.value = opts.volume ?? 1;
    src.connect(amp);
    amp.connect(seBus);
    voices += 1;
    src.onended = () => {
      voices -= 1;
      src.disconnect();
      amp.disconnect();
    };
    src.start();
    return true;
  }

  /**
   * 帯の境目と音量を、現在の時刻から 50ms かけて目標へ寄せる。
   * @param {Mix} mix
   */
  function setMix(mix) {
    const t = ctx.currentTime;
    bands.forEach((band, i) => {
      const target = mix.bands[i];
      if (!target) return;
      band.filter.frequency.setTargetAtTime(effectiveCutoff(target.cutoffHz, mix.muffle), t, RAMP_SECONDS);
      band.gain.gain.setTargetAtTime(target.gain, t, RAMP_SECONDS);
    });
  }

  return {
    ctx,
    inputs: bands.map((band) => band.input),
    play,
    setMix,
    voiceCount: () => voices,
    suspend: () => quietly(() => ctx.suspend()),
    resume: () => quietly(() => ctx.resume()),
  };
}
