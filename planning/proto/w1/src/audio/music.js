// 【T72 担当・T74 で効果音の入口を足す】楽曲の時計と層。tick(now) を毎フレーム呼ぶと先の小節を組む（setInterval は使わない）。
// 経路：各音 → 層の GainNode → 直接と残響 → out。効果音は sfxIn（直接）と reverbIn（残響）へ送る。
import { createRng } from '../core/state.js';
import {
  BAR,
  BEAT,
  CHORDS,
  EIGHTH,
  barHeadAt,
  barStart,
  chordIndexAt,
  emptyBags,
  pickPair,
} from './music-plan.js';
import { bassNote, buildRoute, keyVoice, mtof, padChord, reverbImpulse } from './music-voices.js';

/** 音量（lab.js の LEVEL。音色・音符は lab.js のまま） */
const LEVEL = Object.freeze({ key: 0.099, pad: 0.038, bass: 0.12 });
/** 分散和音：8 分音符の枠 0・2・5・7 番目に、使う音の 1・3・4・2 番目。ピークは拾う音より 6dB 小さく、時刻は ±8ms */
const ARP_SLOTS = [0, 2, 5, 7];
const ARP_IDX = [0, 2, 3, 1];
const ARP_RATIO = 10 ** (-6 / 20);
const ARP_JITTER = 0.008;
/** 拾う音の 2 音目の遅れ [s]。層 1 のパッドの揺れ（0.07Hz・±200Hz） */
const PICKUP_GAP = 0.07;
const PAD_LFO_HZ = 0.07;
const PAD_LFO_DEPTH = 200;
/** 層の入りと出の時間 [s]（小節の頭から）。停止の消す時間 [s] */
const LAYER_FADE = 2;
const STOP_FADE = 0.3;
/** パッド（層 1）の音量を動かす時間 [s]（when から） */
const PAD_FADE = 2;

/** 楽曲の状態（1 つに 1 つ）。layerOn は層 2・3 が入っているか。padLevel はパッドの目標の音量。base は 0 小節目の頭（最初の tick まで null） */
/** @typedef {{ ctx: BaseAudioContext, rnd: () => number, route: import('./music-voices.js').Route, bags: import('./music-plan.js').Bag[], layerOn: { 2: boolean, 3: boolean }, padLevel: number, base: number | null, nextBar: number, stopped: boolean, lfo: OscillatorNode | null }} Song */
/** 楽曲の操作。tick は now から 1 小節先まで組む。stop は 0.3 秒で消して以後は組まない。 chordAt は時刻 when の和音の番号。sfxIn・reverbIn は効果音の入口（直接・残響）。setPadLevel は層 1 の音量を when から 2 秒かけて level へ @typedef {{ tick: (now: number) => void, pickup: (when: number) => void, setLayers: (layers: { 2?: boolean, 3?: boolean }, when: number) => void, setPadLevel: (level: number, when: number) => void, stop: (when: number) => void, chordAt: (when: number) => number, sfxIn: GainNode, reverbIn: GainNode }} Music */

/** 楽曲を作る。音は鳴らさず、経路と乱数だけを用意する。 @param {BaseAudioContext} ctx @param {AudioNode} out 出力先（軟クリップと全体音量の入口） @param {{ seed: number }} opts 同じ seed なら同じ音になる @returns {Music} */
export function createMusic(ctx, out, { seed }) {
  const song = createSong(ctx, out, seed);
  const sfx = sfxPaths(ctx, out, seed);
  return {
    tick: (now) => tickSong(song, now),
    pickup: (when) => pickupAt(song, when),
    setLayers: (layers, when) => setLayers(song, layers, when),
    setPadLevel: (level, when) => setPadLevel(song, level, when),
    stop: (when) => stopSong(song, when),
    chordAt: (when) => chordIndexAt(song.base, when),
    sfxIn: sfx.sfxIn,
    reverbIn: sfx.reverbIn,
  };
}

/** 効果音の経路。sfxIn は直接だけ out へ。reverbIn は残響を通って out へ（送りの量は sfx.js が音ごとに決める）。 残響は楽曲のものとは別に持つ（music-voices.js の経路は変えない）。 @param {BaseAudioContext} ctx @param {AudioNode} out @param {number} seed @returns {{ sfxIn: GainNode, reverbIn: GainNode }} */
function sfxPaths(ctx, out, seed) {
  const sfxIn = ctx.createGain();
  sfxIn.connect(out);
  const reverbIn = ctx.createGain();
  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx, createRng(seed + 1));
  reverbIn.connect(reverb);
  reverb.connect(out);
  return { sfxIn, reverbIn };
}

/** 楽曲の状態と経路を作る @param {BaseAudioContext} ctx @param {AudioNode} out @param {number} seed @returns {Song} */
function createSong(ctx, out, seed) {
  const rnd = createRng(seed);
  return {
    ctx,
    rnd,
    route: buildRoute(ctx, out, rnd),
    bags: emptyBags(),
    layerOn: { 2: false, 3: false },
    padLevel: 1,
    base: null,
    nextBar: 0,
    stopped: false,
    lfo: null,
  };
}

/** 小節の時計の基準（最初の tick の前は、いまの時刻） @param {Song} song @returns {number} */
function origin(song) {
  return song.base ?? song.ctx.currentTime;
}

/** tick：最初の tick の時刻を 0 小節目の頭にし、now から 1 小節先までの小節を組む @param {Song} song @param {number} now */
function tickSong(song, now) {
  if (song.stopped) return;
  if (song.base === null) startSong(song, now);
  while (barStart(origin(song), song.nextBar) < now + BAR) {
    buildBar(song, song.nextBar);
    song.nextBar += 1;
  }
}

/** 0 小節目の頭。パッドの揺れを始める @param {Song} song @param {number} now */
function startSong(song, now) {
  song.base = now;
  const lfo = song.ctx.createOscillator();
  lfo.frequency.value = PAD_LFO_HZ;
  const depth = song.ctx.createGain();
  depth.gain.value = PAD_LFO_DEPTH;
  lfo.connect(depth);
  depth.connect(song.route.padIn.frequency);
  lfo.start(now);
  song.lfo = lfo;
}

/** 小節 k の音（パッド・分散和音・低音）を組む。2・4 拍目は鳴らさない（拍の裏は「間」） @param {Song} song @param {number} k */
function buildBar(song, k) {
  const { ctx, rnd, route } = song;
  const chord = CHORDS[k % CHORDS.length];
  const tb = barStart(origin(song), k);
  padChord(ctx, route.padIn, { midis: chord.pad, t: tb, tNext: tb + BAR, level: LEVEL.pad });
  ARP_SLOTS.forEach((slot, i) => {
    const jitter = (rnd() * 2 - 1) * ARP_JITTER;
    const t = Math.max(tb, tb + slot * EIGHTH + jitter);
    const freq = mtof(chord.use[ARP_IDX[i]]);
    keyVoice(ctx, route.layers[2], { freq, peak: LEVEL.key * ARP_RATIO, t, rnd });
  });
  // 1 拍目と 3 拍目に根音
  for (const beat of [0, 2]) {
    bassNote(ctx, route.bassIn, { freq: mtof(chord.root), peak: LEVEL.bass, t: tb + beat * BEAT });
  }
}

/** 拾う音：鍵盤の音を 2 つ（下 → 上）、70ms ずらして when に鳴らす。拍には合わせない @param {Song} song @param {number} when */
function pickupAt(song, when) {
  if (song.stopped) return;
  const chord = chordIndexAt(song.base, when);
  const { pair, bag } = pickPair(song.bags[chord], CHORDS[chord].use, song.rnd);
  song.bags[chord] = bag;
  const [lo, hi] = pair;
  keyVoice(song.ctx, song.route.key, { freq: mtof(lo), peak: LEVEL.key, t: when, rnd: song.rnd });
  keyVoice(song.ctx, song.route.key, {
    freq: mtof(hi),
    peak: LEVEL.key,
    t: when + PICKUP_GAP,
    rnd: song.rnd,
  });
}

/** 層 2・3 の予定。層 1 は常に入っているので触らない @param {Song} song @param {{ 2?: boolean, 3?: boolean }} layers @param {number} when */
function setLayers(song, layers, when) {
  if (typeof layers[2] === 'boolean') setLayer(song, 2, layers[2], when);
  if (typeof layers[3] === 'boolean') setLayer(song, 3, layers[3], when);
}

/** 層 n を、when 以降の最初の小節の頭から 2 秒かけて入れる（on）か消す（off）。状態が変わらないなら何もしない @param {Song} song @param {2 | 3} n @param {boolean} on @param {number} when */
function setLayer(song, n, on, when) {
  if (song.stopped || song.layerOn[n] === on) return;
  song.layerOn[n] = on;
  const at = barHeadAt(origin(song), when);
  const g = song.route.layers[n].gain;
  g.cancelScheduledValues(at);
  g.setValueAtTime(on ? 0 : 1, at);
  g.linearRampToValueAtTime(on ? 1 : 0, at + LAYER_FADE);
}

/**
 * パッド（層 1）の音量を、when から PAD_FADE 秒かけて level へ動かす。同じ値なら何もしない。
 * 動かし始めの値は前に決めた目標の値（途中の値は使わない。短い間隔で続けて呼ぶと段差が出うる）。
 * @param {Song} song
 * @param {number} level 0〜1
 * @param {number} when [s]
 */
function setPadLevel(song, level, when) {
  if (song.stopped || song.padLevel === level) return;
  const g = song.route.layers[1].gain;
  g.cancelScheduledValues(when);
  g.setValueAtTime(song.padLevel, when);
  g.linearRampToValueAtTime(level, when + PAD_FADE);
  song.padLevel = level;
}

/** 音量を、止める直前の値から STOP_FADE 秒かけて 0 へ（予定は消して組み直す） @param {AudioParam} param @param {number} level @param {number} when */
function fadeOut(param, level, when) {
  param.cancelScheduledValues(when);
  param.setValueAtTime(level, when);
  param.linearRampToValueAtTime(0, when + STOP_FADE);
}

/** 全部の層と拾う音を 0.3 秒で 0 にする。以後は新しい小節を組まず、何も鳴らさない @param {Song} song @param {number} when */
function stopSong(song, when) {
  if (song.stopped) return;
  song.stopped = true;
  const { key, layers } = song.route;
  fadeOut(key.gain, 1, when);
  fadeOut(layers[1].gain, 1, when);
  fadeOut(layers[2].gain, song.layerOn[2] ? 1 : 0, when);
  fadeOut(layers[3].gain, song.layerOn[3] ? 1 : 0, when);
  song.lfo?.stop(when + STOP_FADE + 0.1);
}
