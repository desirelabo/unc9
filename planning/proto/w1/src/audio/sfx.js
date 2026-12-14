// 【T74 担当】効果音（速さレバーの「カチ」・踏んだ・見抜いた・残り秒・成功・失敗）。拾う音と同じ木の鍵盤の音（music-voices の keyVoice）で、
// そのときの和音の使う音（music-plan の CHORDS）から高さを選ぶ。数値は planning/sound-proto2-w1.md 8 節のとおり。
// よける（sidestep）・ゆっくり減速（slowStart）・やり直し（restart）は鳴らさない。拾う（pickReal）は楽曲（music.js）が鳴らす。
// 経路：音 →（直接）music.sfxIn、（残響の送り）music.reverbIn。圧縮はしない。乱数は core の createRng（シード付き）。

import { createRng } from '../core/state.js';
import { CHORDS } from './music-plan.js';
import { keyVoice, mtof } from './music-voices.js';

/** @typedef {import('./cues.js').Cue} Cue */
/** @typedef {{ play: (cue: Cue, when: number) => void }} Sfx  効果音の操作（play は出来事を時刻 when に鳴らす。鳴らさない種類や間隔が足りないときは何もしない） */
/** @typedef {{ chordAt: (when: number) => number, sfxIn: AudioNode, reverbIn: AudioNode }} SfxMusic  効果音が使う楽曲の入口（Music の一部） */
/** @typedef {{ freq: number, partials: readonly { ratio: number, amp: number }[], peak: number, attack: number, tau: number, t: number, drop?: { to: number, over: number }, rnd?: () => number }} PlainVoice  部分音を並べた音 1 つ。rnd があれば、音ごとにピッチ ±2.5%・音量 ±1dB の小さなゆらぎを足す（同じ音の連打の単調さと疲れを和らげる） */
/** @typedef {{ ctx: BaseAudioContext, t: number, use: readonly number[], rnd: () => number, route: (send: number) => AudioNode }} Env  1 回の再生に渡す材料。route は残響の送り量を受け、音をつなぐ入口を返す */

/** 同じ種類の音の最短の間隔 [s]。focusTick だけ短い */
const MIN_GAP = 0.15;
const FOCUS_GAP = 0.07;
/** 見抜き・成功の 1 音のピーク（設計の 0.11・0.1 の 0.6 倍。−18〜−12 dBFS に入れる） */
const SPOTTED_PEAK = 0.066;
const CAUGHT_PEAK = 0.06;
/** 止める前に音量を 0 へ下げる時間 [s] */
const FADE_OUT = 0.02;
/** 残り秒の音は残り 5 秒以下だけ。3 秒以下は 7 半音上げる */
const COUNTDOWN_MAX_SEC = 5;
const URGENT_SEC = 3;
const URGENT_SHIFT = 2 ** (7 / 12);

/** 部分音：速さレバーの「カチ」（1 つ）・踏んだ音（基音と 2 倍音 0.6）・残り秒（基音と 2.76 倍音 0.3） */
const SINGLE = Object.freeze([{ ratio: 1, amp: 1 }]);
const BELL = Object.freeze([
  { ratio: 1, amp: 1 },
  { ratio: 2, amp: 0.6 },
]);
const COUNTDOWN_PARTIALS = Object.freeze([
  { ratio: 1, amp: 1 },
  { ratio: 2.76, amp: 0.3 },
]);

/**
 * 立ち上がり（直線）→ 指数減衰（時定数 tau）→ 止める前の 20ms で 0。終わりの時刻（5 時定数）を返す。
 * @param {AudioParam} param
 * @param {{ peak: number, t: number, attack: number, tau: number }} env
 * @returns {number}
 */
function envelope(param, { peak, t, attack, tau }) {
  const t1 = t + attack;
  const tEnd = t1 + 5 * tau;
  const tFade = tEnd - FADE_OUT;
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t1);
  param.setTargetAtTime(0, t1, tau);
  param.setValueAtTime(peak * Math.exp(-(tFade - t1) / tau), tFade);
  param.linearRampToValueAtTime(0, tEnd);
  return tEnd;
}

/**
 * 部分音を並べた音を 1 つ鳴らす（sine。drop があれば周波数を途中まで下げる）。
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {PlainVoice} v
 */
function plainVoice(ctx, dest, v) {
  const pitch = v.rnd ? 1 + (v.rnd() * 2 - 1) * 0.025 : 1;
  const gain = v.rnd ? 10 ** ((v.rnd() * 2 - 1) / 20) : 1;
  for (const p of v.partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f0 = v.freq * p.ratio * pitch;
    osc.frequency.setValueAtTime(f0, v.t);
    if (v.drop) osc.frequency.linearRampToValueAtTime(f0 * v.drop.to, v.t + v.drop.over);
    const g = ctx.createGain();
    const tEnd = envelope(g.gain, { peak: v.peak * p.amp * gain, t: v.t, attack: v.attack, tau: v.tau });
    osc.connect(g).connect(dest);
    osc.start(v.t);
    osc.stop(tEnd + 0.01);
  }
}

/**
 * 使う音の番号 i の高さ（MIDI）。和音の音が足りないときは一番上の音を使う（Asus2 は 4 音）。
 * @param {readonly number[]} use
 * @param {number} i
 */
const note = (use, i) => use[Math.min(i, use.length - 1)];

/**
 * 鍵盤の音を鳴らす関数を作る。返す関数は、MIDI の高さ・e.t からの遅れ [s]・ピークを受け取る
 * @param {Env} e
 * @param {AudioNode} dest
 * @returns {(midi: number, dt: number, peak: number) => void}
 */
function keyPlayer(e, dest) {
  return (midi, dt, peak) => keyVoice(e.ctx, dest, { freq: mtof(midi), peak, t: e.t + dt, rnd: e.rnd });
}

/**
 * 1 つの効果音を鳴らす関数の表（種類ごと）。残響の送り量は音ごとに決める（指定のない音は 0）。
 * @type {Record<string, (c: Cue, e: Env) => void>}
 */
const VOICES = {
  // 速さレバーが境目を越えた「カチ」。近くへ 1175Hz・遠くへ 988Hz。残響なし。
  // 実測で −36 dBFS と小さすぎ・立ち上がり 2.4ms と速すぎたため、ピーク 0.02→0.08（約 −24 dBFS）・立ち上がり 3→6ms に直した（ライブウンコ８）
  focusTick: (c, e) =>
    plainVoice(e.ctx, e.route(0), {
      freq: c.type === 'focusTick' && c.dir === 'near' ? 1175 : 988,
      partials: SINGLE,
      peak: 0.08,
      attack: 0.006,
      tau: 0.03,
      t: e.t,
      rnd: e.rnd,
    }),
  // 擬態を踏んだ「ぼわん」。半音でぶつかる鈍さは保つ（MIDI 74 と 75 を同時に）。周波数は 0.15 秒で 8% 下がる。
  // 設計の表（sound-proto2-w1.md 8 節）は 69 と 70 だが、500-4k を 50% 以上にするため 74・75 へ上げた（T74 の指揮役の判断）
  stepFake: (_c, e) => {
    const dest = e.route(0);
    for (const m of [74, 75]) {
      plainVoice(e.ctx, dest, {
        freq: mtof(m),
        partials: BELL,
        peak: 0.09,
        attack: 0.008,
        tau: 0.15,
        t: e.t,
        rnd: e.rnd,
        drop: { to: 0.92, over: 0.15 },
      });
    }
  },
  // 見抜いた：使う音の 1・2・4 番目を 80ms おき、最後（240ms）は 1 番目の +12
  spotted: (_c, e) => {
    const key = keyPlayer(e, e.route(0.3));
    // ピークは設計（0.11）の 0.6 倍。−18〜−12 dBFS に入れるため（T74 の指揮役の判断）
    key(note(e.use, 1), 0, SPOTTED_PEAK);
    key(note(e.use, 2), 0.08, SPOTTED_PEAK);
    key(note(e.use, 4), 0.16, SPOTTED_PEAK);
    key(note(e.use, 1) + 12, 0.24, SPOTTED_PEAK);
  },
  // 残り秒：残り 5 秒以下だけ。使う音の 0 番目を 1 オクターブ上げる（実測で基音が低く 500Hz〜4kHz の割合が 8% しかなかったため）。3 秒以下は 7 半音上げて少し強く
  countdown: (c, e) => {
    const urgent = c.type === 'countdown' && c.sec <= URGENT_SEC;
    plainVoice(e.ctx, e.route(0), {
      freq: mtof(note(e.use, 0)) * 2 * (urgent ? URGENT_SHIFT : 1),
      partials: COUNTDOWN_PARTIALS,
      peak: urgent ? 0.1 : 0.075,
      attack: 0.008,
      tau: 0.08,
      t: e.t,
      rnd: e.rnd,
    });
  },
  // 成功：使う音を下から 70ms おきに鳴らし、最後（420ms）は 0 番目の +12
  caught: (_c, e) => {
    // ピークは設計（0.1）の 0.6 倍。−18〜−12 dBFS に入れるため（T74 の指揮役の判断）
    const key = keyPlayer(e, e.route(0.35));
    e.use.forEach((midi, i) => key(midi, i * 0.07, CAUGHT_PEAK));
    key(note(e.use, 0) + 12, 0.42, CAUGHT_PEAK);
  },
  // 失敗：使う音の 3・1・0 番目を 120ms おきに、ゆっくり下がる
  failed: (_c, e) => {
    const key = keyPlayer(e, e.route(0));
    [3, 1, 0].forEach((i, k) => key(note(e.use, i), k * 0.12, 0.08));
  },
};

/**
 * 残響の送りの量 send を通す入口を作る。音は直接 sfxIn へ、送りの分だけ reverbIn へ。
 * @param {BaseAudioContext} ctx
 * @param {SfxMusic} music
 * @param {number} send
 * @returns {AudioNode}
 */
function routeFor(ctx, music, send) {
  const bus = ctx.createGain();
  bus.connect(music.sfxIn);
  if (send > 0) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = send;
    bus.connect(sendGain).connect(music.reverbIn);
  }
  return bus;
}

/**
 * 効果音を作る。音は play で鳴らす（鳴らさない種類・間隔が足りないときは何もしない）。
 * @param {BaseAudioContext} ctx
 * @param {SfxMusic} music 効果音の入口と、和音の番号を返す楽曲
 * @param {{ seed: number }} opts 同じ seed なら同じ音になる
 * @returns {Sfx}
 */
export function createSfx(ctx, music, { seed }) {
  const rnd = createRng(seed);
  /** @type {Map<string, number>} 種類ごとに最後に鳴らした時刻 [s] */
  const lastAt = new Map();

  /**
   * 出来事を 1 つ鳴らす。種類ごとの間隔が足りなければ何もしない。
   * @param {Cue} cue
   * @param {number} when [s]
   */
  function play(cue, when) {
    const voice = VOICES[cue.type];
    if (!voice) return;
    if (cue.type === 'countdown' && cue.sec > COUNTDOWN_MAX_SEC) return;
    const gap = cue.type === 'focusTick' ? FOCUS_GAP : MIN_GAP;
    if (when - (lastAt.get(cue.type) ?? -Infinity) < gap) return;
    lastAt.set(cue.type, when);
    const use = CHORDS[music.chordAt(when)].use;
    voice(cue, { ctx, t: when, use, rnd, route: (send) => routeFor(ctx, music, send) });
  }

  return { play };
}
