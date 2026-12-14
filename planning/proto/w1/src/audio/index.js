// 【T56 担当・T73 でつなぐ・T74 で効果音を sfx.js に移す】音の入口。最初のタップで音の経路・楽曲・効果音を作って再開し、差から鳴らす出来事を決め、焦点のミックスで環境音を変える。
// 拾う音は楽曲（music.js）が鍵盤の音で鳴らし、そのほかの効果音は sfx.js が和音から高さを選んで鳴らす。層 2・3 は経過時間・点数で入り、残り 10 秒では消してパッドを小さくする（T82）。AudioContext は unlock まで作らない。
// 裏に回ると止め、戻ると再開する。状態は読むだけ。AudioContext が無い環境（Node など）でも import と操作で落ちない。
import { createAmbience } from './ambience.js';
import { cuesFor } from './cues.js';
import { createEngine } from './engine.js';
import { createMusic } from './music.js';
import { layersFor, progressOf } from './music-plan.js';
import { mixFor } from './mix.js';
import { createSfx } from './sfx.js';

/** @typedef {import('./cues.js').Cue} Cue */
/** @typedef {import('./engine.js').Engine} Engine */
/** @typedef {import('./music.js').Music} Music */
/** @typedef {import('./sfx.js').Sfx} Sfx */
/** @typedef {ReturnType<typeof layersFor>} LayerState  層 2・3 が入っているかと、変えた時刻 */
/** @typedef {import('../core/types.js').WorldState} WorldState */
/** @typedef {import('../core/types.js').Tunables} Tunables */

/** 楽曲の乱数のシード（同じ値なら同じ音になる） */
const MUSIC_SEED = 1;
/** 効果音の乱数のシード（同じ値なら同じ音になる） */
const SFX_SEED = 2;
/** 残りの秒数がこれ以下になったら、BGM を静める（層 2・3 を消し、パッドを小さくする） */
const QUIET_SECONDS = 10;
/** 静けさのときのパッドの音量（通常は 1） */
const QUIET_PAD = 0.35;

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
 * 残り 10 秒（制限時間の終わりまで QUIET_SECONDS）以下か。結果の画面かどうかは見ない。
 * @param {WorldState} state
 * @param {Tunables} tunables
 * @returns {boolean}
 */
function isQuiet(state, tunables) {
  return tunables.roundSeconds - state.time <= QUIET_SECONDS;
}

/**
 * 今の状態での層 2・3。結果の画面と残り 10 秒は消す（静けさが優先）。ほかは経過時間と点数から決める。
 * @param {LayerState | null} last 前回の層（最初とやり直しの後は null）
 * @param {WorldState} state
 * @param {Tunables} tunables
 * @param {number} now [s]
 * @returns {LayerState}
 */
function layerFor(last, state, tunables, now) {
  if (state.phase === 'result' || isQuiet(state, tunables)) {
    return { layers: { 2: false, 3: false }, changedAt: { 2: now, 3: now } };
  }
  return layersFor(progressOf(state, tunables), last, now);
}

/**
 * 今のパッド（層 1）の目標の音量。プレイ中の残り 10 秒は小さく、ほかは 1（結果の画面の余韻も 1）。
 * @param {WorldState} state
 * @param {Tunables} tunables
 * @returns {number}
 */
function padLevelFor(state, tunables) {
  return state.phase === 'playing' && isQuiet(state, tunables) ? QUIET_PAD : 1;
}

/**
 * 出来事の列を鳴らす。拾う音は楽曲の鍵盤の音（種類によらず同じ音。擬態の見分けの手がかりにしない）、ほかは効果音（sfx.js）。
 * @param {import('./sfx.js').Sfx} s
 * @param {Music} m
 * @param {Cue[]} cues
 * @param {number} now [s]
 */
function playCues(s, m, cues, now) {
  for (const cue of cues) {
    if (cue.type === 'pickReal') m.pickup(now);
    else s.play(cue, now);
  }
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
  /** @type {Sfx | null} */
  let sfx = null;
  /** @type {LayerState | null} */
  let layerState = null;
  /** @type {number | null} 楽曲のパッドに最後に指示した音量（まだ無ければ null） */
  let padLevel = null;
  /** @type {WorldState | null} */
  let prev = null;
  let hidden = false;
  /** 最初の操作（タップ）で呼ぶ。経路と楽曲と効果音を作り、再開する。 */
  function unlock() {
    if (!engine) {
      engine = createEngine(makeContext);
      if (engine) {
        ambience = createAmbience(engine);
        music = createMusic(engine.ctx, engine.musicIn, { seed: MUSIC_SEED });
        sfx = createSfx(engine.ctx, music, { seed: SFX_SEED });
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
   * 毎 frame 呼ぶ。前回の状態を覚え、楽曲の層を決め、差から効果音を鳴らし、ミックスで環境音を変える。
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
    const s = sfx;
    if (!e || !a || !m || !s) return;
    const now = e.ctx.currentTime;
    const cues = cuesFor(before, state, tunables);
    // 新しいラウンドは層の状態を最初に戻す（前のラウンドの「変えた時刻」で待たせない）
    if (cues.some((c) => c.type === 'restart')) layerState = null;
    m.tick(now);
    const next = layerFor(layerState, state, tunables, now);
    const changed =
      !layerState || next.layers[2] !== layerState.layers[2] || next.layers[3] !== layerState.layers[3];
    if (changed) m.setLayers(next.layers, now);
    layerState = next;
    const pad = padLevelFor(state, tunables);
    if (pad !== padLevel) m.setPadLevel(pad, now);
    padLevel = pad;
    const mix = mixFor(state, tunables);
    e.setMix(mix);
    a.update(mix);
    playCues(s, m, cues, now);
  }

  return { unlock, setHidden, update };
}
