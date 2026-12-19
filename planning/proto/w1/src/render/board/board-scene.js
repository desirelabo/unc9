// 掲示板がいま何を案内するか（純粋関数）。状態と調整値だけから場面を決める。犯人の位置・距離・正誤は扱わない（U-K12）。
import { CANCEL_SECONDS } from '../../core/designate.js';
import { clamp } from '../../core/math.js';

/** 出来事の案内を出す秒数・指名の開始を知らせる秒数・「まもなく」を出し始める秒数 [s] */
const SHOW = Object.freeze({ event: 2.6, open: 3, near: 8 });
/** これより遅ければ「止まっている」とみなす速さ */
const STOPPED = 0.05;
/** 歩いている間に、路線図へ替わる周期と、替わる時点 [s] */
const ROUTE = Object.freeze({ cycle: 16, from: 11 });

/**
 * @typedef {'count' | 'go' | 'judge' | 'lock' | 'open' | 'step' | 'gem' | 'boost' | 'confirm' | 'aim' | 'stop' | 'near' | 'walk' | 'route'} BoardKind
 * @typedef {object} BoardInfo いつも出す数
 * @property {number} round ラウンド番号
 * @property {number} sec 残り秒（切り上げ）
 * @property {number} stepsLeft 踏める残り
 * @property {number} stepLimit 踏める上限
 * @property {number} items 拾った本物
 * @property {number} itemGoal 速くなる数
 * @property {number} points 点数
 * @property {number} picked 直前に拾った点
 * @property {boolean} express 速くなっているか
 * @property {number} progress 指名の時間までの進み（0〜1）
 * @property {number} until 指名の時間が始まるまでの秒（切り上げ。指名なしの設定では残り秒と同じ）
 * @typedef {{ kind: BoardKind, age: number, count: number }} Moment 場面・始まってからの秒・大きく出す数
 * @typedef {BoardInfo & Moment} BoardScene
 * @typedef {{ state: Readonly<import('../../core/types.js').WorldState>, tunables: import('../../core/types.js').Tunables, countLeft: number | null, since: number }} Input since は指名の時間が始まってからの秒（前は負）
 */

/** @param {BoardKind} kind @param {number} age @param {number} [count] @returns {Moment} */
const moment = (kind, age, count = 0) => ({ kind, age, count });
/** 起きてからの秒（まだなら無限大） @param {number} time @param {number} at */
const ageOf = (time, at) => (at >= 0 && time >= at ? time - at : Infinity);

/** 開始の 3・2・1 @param {Input} i */
function counting({ countLeft }) {
  if (countLeft === null) return null;
  const n = Math.min(3, Math.ceil(countLeft));
  return countLeft > 0 ? moment('count', 3 - countLeft, n) : moment('go', -countLeft);
}

/** 判定中と、確定してからの猶予 @param {Input} i */
function judging({ state, tunables }) {
  if (state.phase === 'result') return moment('judge', state.time - state.score.endedAt);
  if (!state.player.locked) return null;
  const age = state.time - state.player.lockedAt;
  const left = Math.min(CANCEL_SECONDS - age, tunables.roundSeconds - state.time);
  return moment('lock', age, Math.max(1, Math.ceil(left)));
}

/** 指名の開始・踏んだ・拾った @param {Input} i */
function happening({ state, tunables, since }) {
  if (since >= 0 && since < SHOW.open && tunables.designateSeconds > 0) return moment('open', since);
  const { player, score, time } = state;
  const [step, gem] = [ageOf(time, player.steppedAt), ageOf(time, player.pickedAt)];
  if (Math.min(step, gem) >= SHOW.event) return null;
  if (step <= gem) return moment('step', step);
  return moment(score.items === tunables.itemGoal ? 'boost' : 'gem', gem);
}

/** 何も起きていないとき @param {Input} i */
function walking({ state, tunables, since }) {
  const { time, player } = state;
  const designating = tunables.designateSeconds > 0 && since >= 0;
  if (designating) return moment(player.pick >= 0 ? 'confirm' : 'aim', since);
  if (player.speedLevel < STOPPED) return moment('stop', time);
  if (tunables.designateSeconds > 0 && since > -SHOW.near) return moment('near', time);
  return moment(time % ROUTE.cycle > ROUTE.from ? 'route' : 'walk', time);
}

/** @param {Readonly<import('../../core/types.js').WorldState>} state @param {import('../../core/types.js').Tunables} tunables @returns {BoardInfo} */
export function boardInfo({ score, player, time }, tunables) {
  return {
    round: score.round,
    sec: Math.ceil(Math.max(0, tunables.roundSeconds - time)),
    stepsLeft: Math.max(0, tunables.stepLimit - player.stepped),
    stepLimit: tunables.stepLimit,
    items: Math.min(score.items, tunables.itemGoal),
    itemGoal: tunables.itemGoal,
    points: score.points,
    picked: player.pickedPoints,
    express: score.items >= tunables.itemGoal,
    until: Math.ceil(Math.max(0, tunables.roundSeconds - tunables.designateSeconds - time)),
    progress: clamp(time / Math.max(1, tunables.roundSeconds - tunables.designateSeconds), 0, 1),
  };
}

/**
 * いまの場面（先に当てはまったもの）。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').Tunables} tunables
 * @param {number | null} [countLeft] 開始カウントの残り秒（null ＝ カウント中ではない）
 * @returns {BoardScene}
 */
export function boardScene(state, tunables, countLeft = null) {
  const since = state.time - (tunables.roundSeconds - tunables.designateSeconds);
  const input = { state, tunables, countLeft, since };
  const now = counting(input) ?? judging(input) ?? happening(input) ?? walking(input);
  return { ...boardInfo(state, tunables), ...now };
}
