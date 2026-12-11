// 【T56 担当】音の入口。最初のタップで音の経路を作って再開し、前と今の状態の差から SE を鳴らし、焦点のミックスで環境音を変える。
// AudioContext は unlock まで作らない。裏に回ると止め、戻ると再開する（iPhone のマナーモードは尊重し、特別な回避はしない）。
// 状態は読むだけ。Node など AudioContext が無い環境でも、import と操作で落ちない。
import { createAmbience } from './ambience.js';
import { cuesFor } from './cues.js';
import { createEngine } from './engine.js';
import { mixFor } from './mix.js';
import { PATCHES } from './patches.js';
import { renderPatch } from './synth.js';

/** @typedef {import('./cues.js').Cue} Cue */
/** @typedef {import('./synth.js').Patch} Patch */
/** @typedef {import('./engine.js').Engine} Engine */
/** @typedef {import('../core/types.js').WorldState} WorldState */
/** @typedef {import('../core/types.js').Tunables} Tunables */
/** @typedef {{ key: string, patch: Patch }} Sound  one-shot 1 つ分。key は波形の作り置きの名前 */

/** 見抜いたときの和音：1 音の高さに掛ける比（長三和音。sound-w1.md 5.3 の 3 音） */
const SPOTTED_CHORD = [1, 5 / 4, 3 / 2];
/** 残りがこの秒数以下の countdown は少し強くする */
const URGENT_SEC = 3;
const URGENT_GAIN = 1.3;
/** focusTick の高さ：近くへ回すと少し高く、遠くへ回すと少し低く */
const FOCUS_PITCH = Object.freeze({ near: 1.1, far: 0.9 });
/** 波形の乱数のシード（同じ SE は毎回同じ波形になる） */
const WAVE_SEED = 1;

/**
 * 高さだけを比の分ずらした音色（同じ数値表から作る）。
 * @param {Patch} patch
 * @param {number} ratio
 * @returns {Patch}
 */
function shifted(patch, ratio) {
  return { ...patch, freq: patch.freq * ratio, endFreq: patch.endFreq * ratio };
}

/**
 * 1 つの名前の音を、1 回鳴らす列にする。
 * @param {string} key
 * @param {Patch} patch
 * @returns {Sound[]}
 */
function single(key, patch) {
  return [{ key, patch }];
}

/**
 * 出来事の種類ごとに、鳴らす音（one-shot）の列を返す。音のない出来事（slowStart・restart）は表に無い。
 * @type {{ [K in Cue['type']]?: (cue: Extract<Cue, { type: K }>) => Sound[] }}
 */
const SOUND_OF = {
  focusTick: (c) => single(`focusTick:${c.dir}`, shifted(PATCHES.focusTick, FOCUS_PITCH[c.dir])),
  sidestep: () => single('sidestep', PATCHES.sidestep),
  pickReal: (c) => single(`pickReal:${c.kind}`, PATCHES.pickReal[c.kind]),
  stepFake: () => single('stepFake', PATCHES.stepFake),
  spotted: () =>
    SPOTTED_CHORD.map((ratio) => ({ key: `spotted:${ratio}`, patch: shifted(PATCHES.spotted, ratio) })),
  countdown: (c) => {
    const urgent = c.sec <= URGENT_SEC;
    const patch = urgent
      ? { ...PATCHES.countdown, volume: PATCHES.countdown.volume * URGENT_GAIN }
      : PATCHES.countdown;
    return single(`countdown:${urgent}`, patch);
  },
  caught: () => single('caught', PATCHES.caught),
  failed: () => single('failed', PATCHES.failed),
};

/**
 * 1 つの出来事を、鳴らす音の列に直す（音のない出来事は空配列）。
 * @param {Cue} cue
 * @returns {Sound[]}
 */
function soundsFor(cue) {
  const table = /** @type {Record<string, (c: Cue) => Sound[] | undefined>} */ (
    /** @type {unknown} */ (SOUND_OF)
  );
  const handler = table[cue.type];
  return handler ? (handler(cue) ?? []) : [];
}

/**
 * 既定の AudioContext。ブラウザに無い環境（Node など）では null を返す。
 * @returns {AudioContext | null}
 */
function defaultContext() {
  const g =
    /** @type {{ AudioContext?: new () => AudioContext, webkitAudioContext?: new () => AudioContext }} */ (
      /** @type {unknown} */ (globalThis)
    );
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

/**
 * 音の入口を作る。音は unlock（最初のタップ）まで鳴らず、AudioContext も作らない。
 * @param {() => AudioContext | null} [makeContext] 既定はブラウザの AudioContext（テストでは偽物を渡す）
 * @returns {{ unlock: () => void, setHidden: (hidden: boolean) => void, update: (state: WorldState, tunables: Tunables) => void }}
 */
export function createAudio(makeContext = defaultContext) {
  /** @type {Engine | null} */
  let engine = null;
  /** @type {{ update: (mix: import('./mix.js').Mix) => void } | null} */
  let ambience = null;
  /** @type {WorldState | null} */
  let prev = null;
  let hidden = false;
  /** @type {Map<string, Float32Array>} 波形の作り置き */
  const waves = new Map();

  /**
   * 音の波形を、作り置きがあればそれを返す。
   * @param {Engine} e
   * @param {Sound} sound
   * @returns {Float32Array}
   */
  function waveOf(e, sound) {
    let wave = waves.get(sound.key);
    if (!wave) {
      wave = renderPatch(sound.patch, e.ctx.sampleRate, WAVE_SEED);
      waves.set(sound.key, wave);
    }
    return wave;
  }

  /**
   * 出来事の列を、順に鳴らす。
   * @param {Engine} e
   * @param {Cue[]} cues
   */
  function playCues(e, cues) {
    for (const cue of cues) {
      for (const sound of soundsFor(cue)) e.play(waveOf(e, sound));
    }
  }

  /** 最初の操作（タップ）で呼ぶ。経路を作り、再開する。 */
  function unlock() {
    if (!engine) {
      engine = createEngine(makeContext);
      if (engine) ambience = createAmbience(engine);
    }
    if (engine && !hidden) engine.resume();
  }

  /**
   * 裏に回ったら止め、戻ったら再開する。
   * @param {boolean} h
   */
  function setHidden(h) {
    hidden = h;
    if (!engine) return;
    if (h) engine.suspend();
    else engine.resume();
  }

  /**
   * 毎 frame 呼ぶ。前回の状態を覚え、差から SE を鳴らし、ミックスで環境音を変える。
   * unlock の前は状態だけ覚えて何も鳴らさない（後から一度に鳴り出さないため）。
   * @param {WorldState} state
   * @param {Tunables} tunables
   */
  function update(state, tunables) {
    const before = prev;
    prev = state;
    const e = engine;
    const a = ambience;
    if (!e || !a) return;
    const mix = mixFor(state, tunables);
    e.setMix(mix);
    a.update(mix);
    playCues(e, cuesFor(before, state, tunables));
  }

  return { unlock, setHidden, update };
}
