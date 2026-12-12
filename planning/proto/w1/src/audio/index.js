// 【T56 担当・T73 でつなぐ】音の入口。最初のタップで音の経路と楽曲を作って再開し、差から SE を鳴らし、焦点のミックスで環境音を変える。
// 拾う音は楽曲（music.js）が鍵盤の音で鳴らし（種類によらず同じ音）、層 2・3 は見抜き・点数で入る。AudioContext は unlock まで作らない。
// 裏に回ると止め、戻ると再開する。状態は読むだけ。AudioContext が無い環境（Node など）でも import と操作で落ちない。
import { createAmbience } from './ambience.js';
import { cuesFor } from './cues.js';
import { createEngine } from './engine.js';
import { createMusic } from './music.js';
import { layersFor, progressOf } from './music-plan.js';
import { mixFor } from './mix.js';
import { PATCHES } from './patches.js';
import { renderPatch } from './synth.js';

/** @typedef {import('./cues.js').Cue} Cue */
/** @typedef {import('./synth.js').Patch} Patch */
/** @typedef {import('./engine.js').Engine} Engine */
/** @typedef {import('./music.js').Music} Music */
/** @typedef {ReturnType<typeof layersFor>} LayerState  層 2・3 が入っているかと、変えた時刻 */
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
/** 楽曲の乱数のシード（同じ値なら同じ音になる） */
const MUSIC_SEED = 1;

/**
 * 高さだけを比の分ずらした音色（同じ数値表から作る）。
 * @param {Patch} patch
 * @param {number} ratio
 * @returns {Patch}
 */
function shifted(patch, ratio) {
  return { ...patch, freq: patch.freq * ratio, endFreq: patch.endFreq * ratio };
}

/** 1 つの名前の音を、1 回鳴らす列にする @param {string} key @param {Patch} patch @returns {Sound[]} */
function single(key, patch) {
  return [{ key, patch }];
}

/**
 * 出来事の種類ごとに、鳴らす音（one-shot）の列を返す。音のない出来事（slowStart・restart）は表に無い。
 * pickReal（拾う音）は楽曲が鳴らすので、ここには無い（playCues で music.pickup を使う）。
 * @type {{ [K in Cue['type']]?: (cue: Extract<Cue, { type: K }>) => Sound[] }}
 */
const SOUND_OF = {
  focusTick: (c) => single(`focusTick:${c.dir}`, shifted(PATCHES.focusTick, FOCUS_PITCH[c.dir])),
  sidestep: () => single('sidestep', PATCHES.sidestep),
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

/** 波形の作り置き。音の経路（Engine）ごとに 1 つ持つ */
const wavesByEngine = new WeakMap();

/**
 * 音の波形（作り置きがあればそれ）。
 * @param {Engine} e
 * @param {Sound} sound
 * @returns {Float32Array}
 */
function waveOf(e, sound) {
  const waves = wavesByEngine.get(e) ?? new Map();
  wavesByEngine.set(e, waves);
  let wave = waves.get(sound.key);
  if (!wave) {
    wave = renderPatch(sound.patch, e.ctx.sampleRate, WAVE_SEED);
    waves.set(sound.key, wave);
  }
  return wave;
}

/**
 * 出来事の列を鳴らす。拾う音は楽曲の鍵盤の音（種類で音を変えると擬態の見分けの手がかりになるため、種類によらず同じ音）。
 * @param {Engine} e
 * @param {Music} m
 * @param {Cue[]} cues
 * @param {number} now [s]
 */
function playCues(e, m, cues, now) {
  for (const cue of cues) {
    if (cue.type === 'pickReal') {
      m.pickup(now);
    } else {
      for (const sound of soundsFor(cue)) e.play(waveOf(e, sound));
    }
  }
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
 * 今の状態での層 2・3。結果の画面では消す（パッドは残す）。ほかは見抜きと点数から決める。
 * @param {LayerState | null} last 前回の層（最初とやり直しの後は null）
 * @param {WorldState} state
 * @param {number} progress 見抜きと点数から決まる育ち具合
 * @param {number} now [s]
 * @returns {LayerState}
 */
function layerFor(last, state, progress, now) {
  if (state.phase === 'result') return { layers: { 2: false, 3: false }, changedAt: { 2: now, 3: now } };
  return layersFor(progress, last, now);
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
  /** @type {Music | null} */
  let music = null;
  /** @type {LayerState | null} */
  let layerState = null;
  /** @type {WorldState | null} */
  let prev = null;
  let hidden = false;
  /** 最初の操作（タップ）で呼ぶ。経路と楽曲を作り、再開する。 */
  function unlock() {
    if (!engine) {
      engine = createEngine(makeContext);
      if (engine) {
        ambience = createAmbience(engine);
        music = createMusic(engine.ctx, engine.musicIn, { seed: MUSIC_SEED });
      }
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
   * 毎 frame 呼ぶ。前回の状態を覚え、楽曲の層を決め、差から SE を鳴らし、ミックスで環境音を変える。
   * unlock の前は状態だけ覚えて何も鳴らさない（後から一度に鳴り出さないため）。
   * @param {WorldState} state
   * @param {Tunables} tunables
   */
  function update(state, tunables) {
    const before = prev;
    prev = state;
    const e = engine;
    const a = ambience;
    const m = music;
    if (!e || !a || !m) return;
    const now = e.ctx.currentTime;
    const cues = cuesFor(before, state, tunables);
    // 新しいラウンドは層の状態を最初に戻す（前のラウンドの「変えた時刻」で待たせない）
    if (cues.some((c) => c.type === 'restart')) layerState = null;
    m.tick(now);
    const next = layerFor(layerState, state, progressOf(state, tunables), now);
    const changed =
      !layerState || next.layers[2] !== layerState.layers[2] || next.layers[3] !== layerState.layers[3];
    if (changed) m.setLayers(next.layers, now);
    layerState = next;
    const mix = mixFor(state, tunables);
    e.setMix(mix);
    a.update(mix);
    playCues(e, m, cues, now);
  }

  return { unlock, setHidden, update };
}
