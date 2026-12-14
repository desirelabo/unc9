// 【T54 担当】SE の音色を数値で持つ表。音声ファイルは使わず、この数値から renderPatch で波形を作る。
// 値はすべて初期案。耳で調整する。実在の駅の発車メロディ・放送・有名な効果音は真似ない（sound-w1.md 2.5）。
// 排泄を思わせる水っぽい音・おならの音は使わない（sound-w1.md 5.4）。

/**
 * @typedef {import('./synth.js').Patch} Patch
 */

/**
 * 床の物を拾ったときの kind ごとの音色。高さと波形を変えて、どの物を拾ったか耳で分かるようにする。
 * @type {Readonly<Record<'gem' | 'choco' | 'curry' | 'acorn', Patch>>}
 */
const PICK_REAL = Object.freeze({
  // 宝石：澄んだ鐘。上がる 2 音の前半を一つの音程の上がりで表す
  gem: {
    wave: 'sine',
    freq: 784,
    endFreq: 880,
    duration: 0.4,
    volume: 0.2,
    env: { attack: 0.008, decay: 0.28, sustain: 0, release: 0.1 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2600 },
    fm: { ratio: 2, index: 0.35, decay: 0.1 },
    room: { mix: 0.2, time: 0.3 },
  },
  // チョコレート：木の軽い音。少し鼻にかかる三角波
  choco: {
    wave: 'sine',
    freq: 659,
    endFreq: 784,
    duration: 0.22,
    volume: 0.22,
    env: { attack: 0.008, decay: 0.14, sustain: 0, release: 0.06 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2200 },
    fm: { ratio: 2, index: 0.3, decay: 0.05 },
  },
  // カレーライス：温かい丸い音。低めで、余韻が残る
  curry: {
    wave: 'sine',
    freq: 523,
    endFreq: 587,
    duration: 0.32,
    volume: 0.22,
    env: { attack: 0.012, decay: 0.2, sustain: 0, release: 0.1 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 1800 },
  },
  // どんぐり：乾いた小さな音。矩形波にノイズを少し混ぜる
  acorn: {
    wave: 'triangle',
    freq: 880,
    endFreq: 1000,
    duration: 0.12,
    volume: 0.2,
    env: { attack: 0.007, decay: 0.07, sustain: 0, release: 0.04 },
    noise: 0.05,
    filter: { type: 'lowpass', cutoff: 2500 },
  },
});

/**
 * 音色の数値表。キーは SE の種類（CONTRACT.md の Cue の type に対応）。
 * pickReal だけは拾った物の kind（gem・choco・curry・acorn）ごとに入れ子になっている。
 * @type {Readonly<{ focusTick: Patch, sidestep: Patch, pickReal: typeof PICK_REAL, stepFake: Patch, spotted: Patch, countdown: Patch, caught: Patch, failed: Patch }>}
 */
export const PATCHES = Object.freeze({
  // 速さレバーが 0.1 の境目を越えたときの小さな「カチ」（名前 focusTick は速さレバーの音）。2〜4kHz の短いクリック
  focusTick: {
    wave: 'sine',
    freq: 900,
    endFreq: 800,
    duration: 0.045,
    volume: 0.17,
    env: { attack: 0.007, decay: 0.02, sustain: 0, release: 0.018 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2200 },
  },
  // よけの衣ずれ。ノイズを高い方だけ通した 80ms の「さっ」
  sidestep: {
    wave: 'sine',
    freq: 800,
    endFreq: 640,
    duration: 0.1,
    volume: 0.2,
    env: { attack: 0.012, decay: 0.04, sustain: 0, release: 0.04 },
    noise: 0.3,
    filter: { type: 'lowpass', cutoff: 1800 },
  },
  pickReal: PICK_REAL,
  // ウンコを踏んだ「ぷしゅっ」。柔らかい低めの空気音で、200ms 程度の下がる音程
  stepFake: {
    wave: 'sine',
    freq: 700,
    endFreq: 480,
    duration: 0.2,
    volume: 0.2,
    env: { attack: 0.01, decay: 0.12, sustain: 0, release: 0.07 },
    noise: 0.1,
    filter: { type: 'lowpass', cutoff: 1400 },
    room: { mix: 0.12, time: 0.12 },
  },
  // 見抜いた：澄んだ高めの音が上がる。上品に短く
  spotted: {
    wave: 'sine',
    freq: 784,
    endFreq: 1046,
    duration: 0.5,
    volume: 0.2,
    env: { attack: 0.012, decay: 0.3, sustain: 0, release: 0.15 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2600 },
    fm: { ratio: 2, index: 0.3, decay: 0.15 },
    room: { mix: 0.25, time: 0.35 },
  },
  // 残り 10 秒からの 1 秒ごとの低い脈。時計の音にはしない
  countdown: {
    wave: 'sine',
    freq: 560,
    endFreq: 480,
    duration: 0.09,
    volume: 0.2,
    env: { attack: 0.008, decay: 0.06, sustain: 0, release: 0.02 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 900 },
  },
  // 追いついた（成功）：やわらかく上がる
  caught: {
    wave: 'sine',
    freq: 523,
    endFreq: 784,
    duration: 0.6,
    volume: 0.22,
    env: { attack: 0.012, decay: 0.3, sustain: 0, release: 0.2 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2400 },
  },
  // 踏みすぎ（失敗）：下がる音。悲しくしすぎず、少しとぼけた感じ
  failed: {
    wave: 'sine',
    freq: 640,
    endFreq: 440,
    duration: 0.5,
    volume: 0.22,
    env: { attack: 0.012, decay: 0.3, sustain: 0, release: 0.15 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 1400 },
    room: { mix: 0.2, time: 0.3 },
  },
});
