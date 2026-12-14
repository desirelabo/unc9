// 【T53 担当】前と今の WorldState の差から、鳴らす出来事（Cue）の一覧を作る。純粋関数（状態を書き換えず、音も鳴らさない）。
// 読み取り方は planning/sound-w1.md 5.3 の表に従う。audio 層は core だけを import する。

import { ITEM_KINDS, ITEM_POINTS, SIDESTEP } from '../core/constants.js';

/** @typedef {import('../core/types.js').WorldState} WorldState */
/** @typedef {import('../core/types.js').Tunables} Tunables */
/** @typedef {import('../core/types.js').ItemKind} ItemKind */

/**
 * 音の出来事 1 つ。type で種類を分け、音の作り分けに必要な値を添える。
 * @typedef {{ type: 'focusTick', dir: 'near' | 'far' }
 *   | { type: 'sidestep', dir: -1 | 1 }
 *   | { type: 'pickReal', kind: ItemKind }
 *   | { type: 'stepFake' }
 *   | { type: 'slowStart' }
 *   | { type: 'spotted' }
 *   | { type: 'countdown', sec: number }
 *   | { type: 'caught' }
 *   | { type: 'failed' }
 *   | { type: 'restart' }} Cue
 */

/** 速さレバーの「カチ」を鳴らす間隔（レバーの値）。0.1 ごとに 1 回 */
const LEVER_STEP = 0.1;

/** 残り秒数の表示を始める秒数（残り 10 秒から 1 秒ごと） */
const COUNTDOWN_FROM = 10;

/** 1 フレームで同時に拾えると見なす本物の個数の上限（組み合わせを探す深さ。探索を小さく保つ） */
const MAX_PICKS_PER_FRAME = 4;

/**
 * 速さレバーの位置を、0.1 ごとの境目の番号に直す。番号が変わったら境目を越えた。
 * @param {number} level 速さレバー（0〜1）
 * @returns {number}
 */
function leverBin(level) {
  return Math.floor(level / LEVER_STEP + 1e-9);
}

/**
 * レバーが境目を越えた数だけ focusTick（音の名前はピント時代のまま）。遅くする向きなら near、速くする向きなら far。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function focusCues(prev, next) {
  const crossings = Math.abs(leverBin(next.player.speedLevel) - leverBin(prev.player.speedLevel));
  const dir = next.player.speedLevel < prev.player.speedLevel ? 'near' : 'far';
  return Array.from({ length: crossings }, () => /** @type {Cue} */ ({ type: 'focusTick', dir }));
}

/**
 * よける目標（targetX）が半歩（SIDESTEP.step）の境目をまたいだら sidestep を 1 回（足音のように）。右へ向かえば 1、左なら -1。
 * 指で横に動かしている間は毎フレーム targetX が少しずつ変わるので、変わるたびには鳴らさない。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function sidestepCues(prev, next) {
  const from = prev.player.targetX;
  const to = next.player.targetX;
  if (Math.floor(to / SIDESTEP.step) === Math.floor(from / SIDESTEP.step)) return [];
  const dir = to > from ? 1 : -1;
  return [{ type: 'sidestep', dir }];
}

/**
 * 増えた点数を、拾った本物の種類の列に直す。1 個と一致すればその 1 種類を、
 * 合わないときは ITEM_POINTS の組み合わせを探す（1 個の一致を優先する）。見つからなければ null。
 * @param {number} points 増えた点数
 * @param {number} picks  使ってよい残りの個数
 * @returns {ItemKind[] | null}
 */
function kindsForPoints(points, picks) {
  if (points === 0) return [];
  if (picks === 0) return null;
  for (const kind of ITEM_KINDS) {
    const value = ITEM_POINTS[kind];
    const tail = value <= points ? kindsForPoints(points - value, picks - 1) : null;
    if (tail) return [kind, ...tail];
  }
  return null;
}

/**
 * 点数が増えたら、拾った種類ごとに pickReal。点数が減ったとき（やり直し）は鳴らさない。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function pickCues(prev, next) {
  const gained = next.score.points - prev.score.points;
  if (gained <= 0) return [];
  const kinds = kindsForPoints(gained, MAX_PICKS_PER_FRAME) ?? [];
  return kinds.map((kind) => /** @type {Cue} */ ({ type: 'pickReal', kind }));
}

/**
 * ウンコを踏んだ回数の増え分だけ stepFake。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function stepCues(prev, next) {
  const n = Math.max(0, next.player.stepped - prev.player.stepped);
  return Array.from({ length: n }, () => /** @type {Cue} */ ({ type: 'stepFake' }));
}

/**
 * 減速の終わる時刻が伸びたら slowStart（ウンコを踏んで減速が始まった）。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function slowCues(prev, next) {
  return next.player.slowUntil > prev.player.slowUntil ? [{ type: 'slowStart' }] : [];
}

/**
 * 見抜きの累計が clueSeconds を越えた瞬間だけ spotted（越えたあとは鳴らさない）。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @param {Tunables} tunables
 * @returns {Cue[]}
 */
function spottedCues(prev, next, tunables) {
  const goal = tunables.clueSeconds;
  return prev.player.clue < goal && next.player.clue >= goal ? [{ type: 'spotted' }] : [];
}

/**
 * 残り時間（制限時間 − 経過時間）。
 * @param {WorldState} state
 * @param {Tunables} tunables
 * @returns {number}
 */
function remainingOf(state, tunables) {
  return tunables.roundSeconds - state.time;
}

/**
 * 残りが整数の秒（10 から 1）を下回った frame ごとに countdown。大きい秒から順に並べる。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @param {Tunables} tunables
 * @returns {Cue[]}
 */
function countdownCues(prev, next, tunables) {
  const before = remainingOf(prev, tunables);
  const after = remainingOf(next, tunables);
  /** @type {Cue[]} */
  const cues = [];
  for (let sec = COUNTDOWN_FROM; sec >= 1; sec--) {
    if (after <= sec && sec < before) cues.push({ type: 'countdown', sec });
  }
  return cues;
}

/**
 * 結果画面に切り替わった瞬間だけ、成功なら caught、失敗なら failed。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function resultCues(prev, next) {
  if (prev.phase === 'result' || next.phase !== 'result') return [];
  if (next.score.caught === true) return [{ type: 'caught' }];
  if (next.score.caught === false) return [{ type: 'failed' }];
  return [];
}

/**
 * 時刻が戻ったら restart（やり直し）。
 * @param {WorldState} prev
 * @param {WorldState} next
 * @returns {Cue[]}
 */
function restartCues(prev, next) {
  return next.time < prev.time ? [{ type: 'restart' }] : [];
}

/**
 * 前と今の状態の差から、この frame に鳴らす出来事の一覧を返す（純粋関数）。
 * 初回（prev が null）は空配列。1 frame で複数のステップが進んでも、個数が合うように作る。
 * @param {WorldState | null} prev 前の状態（初回は null）
 * @param {WorldState} next       今の状態
 * @param {Tunables} tunables
 * @returns {Cue[]}
 */
export function cuesFor(prev, next, tunables) {
  if (prev === null) return [];
  return [
    ...restartCues(prev, next),
    ...focusCues(prev, next),
    ...sidestepCues(prev, next),
    ...pickCues(prev, next),
    ...stepCues(prev, next),
    ...slowCues(prev, next),
    ...spottedCues(prev, next, tunables),
    ...countdownCues(prev, next, tunables),
    ...resultCues(prev, next),
  ];
}
