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
    freq: 1568,
    endFreq: 2093,
    duration: 0.45,
    volume: 0.3,
    env: { attack: 0.002, decay: 0.3, sustain: 0, release: 0.1 },
    noise: 0,
    filter: { type: 'none', cutoff: 0 },
    fm: { ratio: 3.5, index: 3, decay: 0.15 },
    room: { mix: 0.35, time: 0.35 },
  },
  // チョコレート：木の軽い音。少し鼻にかかる三角波
  choco: {
    wave: 'triangle',
    freq: 880,
    endFreq: 1174,
    duration: 0.25,
    volume: 0.3,
    env: { attack: 0.002, decay: 0.15, sustain: 0, release: 0.05 },
    noise: 0.1,
    filter: { type: 'lowpass', cutoff: 3000 },
    fm: { ratio: 2.76, index: 1.6, decay: 0.03 },
    room: { mix: 0.15, time: 0.12 },
  },
  // カレーライス：温かい丸い音。低めで、余韻が残る
  curry: {
    wave: 'sine',
    freq: 659,
    endFreq: 784,
    duration: 0.35,
    volume: 0.3,
    env: { attack: 0.01, decay: 0.2, sustain: 0.2, release: 0.1 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 2000 },
    fm: { ratio: 1, index: 1.4, decay: 0.18 },
    room: { mix: 0.25, time: 0.25 },
  },
  // どんぐり：乾いた小さな音。矩形波にノイズを少し混ぜる
  acorn: {
    wave: 'square',
    freq: 1200,
    endFreq: 1500,
    duration: 0.12,
    volume: 0.2,
    env: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.03 },
    noise: 0.4,
    filter: { type: 'highpass', cutoff: 1200 },
    fm: { ratio: 5.4, index: 2.5, decay: 0.01 },
    room: { mix: 0.1, time: 0.08 },
  },
});

/**
 * 音色の数値表。キーは SE の種類（CONTRACT.md の Cue の type に対応）。
 * pickReal だけは拾った物の kind（gem・choco・curry・acorn）ごとに入れ子になっている。
 * @type {Readonly<{ focusTick: Patch, sidestep: Patch, pickReal: typeof PICK_REAL, stepFake: Patch, spotted: Patch, countdown: Patch, caught: Patch, failed: Patch }>}
 */
export const PATCHES = Object.freeze({
  // 焦点を 1/4 ディオプター回したときの小さな「カチ」。2〜4kHz の短いクリック
  focusTick: {
    wave: 'square',
    freq: 3000,
    endFreq: 3000,
    duration: 0.02,
    volume: 0.15,
    env: { attack: 0.001, decay: 0.01, sustain: 0, release: 0.005 },
    noise: 0.3,
    filter: { type: 'highpass', cutoff: 1500 },
    fm: { ratio: 7.1, index: 3, decay: 0.004 },
  },
  // よけの衣ずれ。ノイズを高い方だけ通した 80ms の「さっ」
  sidestep: {
    wave: 'sine',
    freq: 400,
    endFreq: 300,
    duration: 0.08,
    volume: 0.25,
    env: { attack: 0.01, decay: 0.03, sustain: 0.3, release: 0.04 },
    noise: 0.9,
    filter: { type: 'highpass', cutoff: 900 },
    room: { mix: 0.15, time: 0.08 },
  },
  pickReal: PICK_REAL,
  // ウンコを踏んだ「ぷしゅっ」。柔らかい低めの空気音で、200ms 程度の下がる音程
  stepFake: {
    wave: 'sine',
    freq: 220,
    endFreq: 110,
    duration: 0.2,
    volume: 0.35,
    env: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.06 },
    noise: 0.35,
    filter: { type: 'lowpass', cutoff: 900 },
    fm: { ratio: 0.5, index: 1.2, decay: 0.08 },
    room: { mix: 0.2, time: 0.15 },
  },
  // 見抜いた：澄んだ高めの音が上がる。上品に短く
  spotted: {
    wave: 'triangle',
    freq: 1046,
    endFreq: 1568,
    duration: 0.5,
    volume: 0.25,
    env: { attack: 0.005, decay: 0.3, sustain: 0.1, release: 0.15 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 4000 },
    fm: { ratio: 3.01, index: 2.2, decay: 0.2 },
    room: { mix: 0.4, time: 0.4 },
  },
  // 残り 10 秒からの 1 秒ごとの低い脈。時計の音にはしない
  countdown: {
    wave: 'sine',
    freq: 110,
    endFreq: 90,
    duration: 0.08,
    volume: 0.4,
    env: { attack: 0.002, decay: 0.06, sustain: 0, release: 0.015 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 600 },
    fm: { ratio: 1.5, index: 0.8, decay: 0.03 },
    room: { mix: 0.15, time: 0.1 },
  },
  // 追いついた（成功）：やわらかく上がる
  caught: {
    wave: 'triangle',
    freq: 523,
    endFreq: 784,
    duration: 0.6,
    volume: 0.3,
    env: { attack: 0.01, decay: 0.25, sustain: 0.2, release: 0.2 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 3000 },
    fm: { ratio: 2, index: 1.8, decay: 0.25 },
    room: { mix: 0.4, time: 0.45 },
  },
  // 踏みすぎ（失敗）：下がる音。悲しくしすぎず、少しとぼけた感じ
  failed: {
    wave: 'triangle',
    freq: 392,
    endFreq: 196,
    duration: 0.5,
    volume: 0.3,
    env: { attack: 0.01, decay: 0.3, sustain: 0.1, release: 0.15 },
    noise: 0,
    filter: { type: 'lowpass', cutoff: 1500 },
    fm: { ratio: 1.41, index: 1.5, decay: 0.2 },
    room: { mix: 0.3, time: 0.35 },
  },
});
