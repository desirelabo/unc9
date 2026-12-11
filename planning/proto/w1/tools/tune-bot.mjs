// 模擬プレイヤー（dodger）の判断。人の遊び方を模す：近い擬態物（ウンコ）は進路から外れてよけ、
// 本物は進路が安全なときだけ寄る。焦点は、よけている機会に限って跡の遠くへ合わせることがある。
// 乱数は呼び出し側が渡す rnd だけを使う（同じシードなら同じ結果）。
import { CLUE, REAL_ITEM, SIDESTEP } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { seenFrom } from './tune-vis.mjs';

/** 'dodger' の既定（tune-targets.json の bot で上書きする）。missRate：よけ損なう確率、seekRate：焦点を跡の遠くに合わせる確率 */
export const DEFAULT_BOT = Object.freeze({
  lookAhead: 2,
  reactionSec: 0.6,
  missRate: 0,
  seekRate: 0,
  readRate: 0.5,
});
/** 跡が「見えている」奥行き [m]（目からの距離。trailVisible と焦点合わせの両方で使う） */
const TRAIL_SEEN = Object.freeze({ near: 0.5, far: 6 });
/** 乱数の流れを模擬プレイヤーごとに分けるための値（犯人や群衆の乱数と混ぜない） */
export const BOT_SEED_SALT = 0x6b8b4567;
/** 跡がこの横幅以内なら自分の進路にあるとみなす [m] */
const LANE_HALF = 0.3;
/** これより近い跡は、もう間に合わないので見ない [m] */
const MIN_AHEAD = 0.5;
/** よける先を探す段数の上限（1段は SIDESTEP.step） */
const LANE_SEARCH = 6;

/** @param {number} v @param {number} lo @param {number} hi */
const within = (v, lo, hi) => v >= lo && v <= hi;

/** ウンコ（擬態物）かどうか。fake の省略時はウンコ扱い */
export const isFake = (t) => t.fake !== false;

/**
 * 人・跡の (s, x) を、プレイヤーの目から見たカメラ基準の奥行き dz に直す（カーブでも距離を正しく測る）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {number} z 弧長 s [m]
 * @param {number} x 横位置 [m]
 */
export const depthOf = (s, z, x) => toCamera(s.course, { s: s.player.z, x: s.player.x }, z, x).dz;

/** 跡が見えているか（奥行きが範囲内で、角の壁に遮られていない） */
export function trailSeen(s, t) {
  return within(depthOf(s, t.z, t.x), TRAIL_SEEN.near, TRAIL_SEEN.far) && seenFrom(s, t.z, t.x);
}

/**
 * 横位置 x の進路に、先 ahead m 以内（自分の足元を含む）のウンコがないか。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {number} x [m]
 * @param {number} ahead [m]
 */
function laneClear(state, x, ahead) {
  const { z } = state.player;
  return !state.trail.some((t) => isFake(t) && within(t.z - z, 0, ahead) && Math.abs(t.x - x) < LANE_HALF);
}

/**
 * 今の横位置 x から n 段ぶん進む途中の全ての段（壁の内側。n の符号が向き）が空いているか。
 * 途中の段が塞がっていれば、そこで立ち止まれず踏むので、途中も含めて確かめる。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {number} x
 * @param {number} n 段数（符号が向き。0 は不可）
 * @param {number} ahead [m]
 */
function laneRunClear(state, x, n, ahead) {
  const dir = Math.sign(n);
  for (let j = 1; j <= Math.abs(n); j++) {
    const c = x + dir * j * SIDESTEP.step;
    if (c < SIDESTEP.minX || c > SIDESTEP.maxX || !laneClear(state, c, ahead)) return false;
  }
  return true;
}

/**
 * 跡からよける向き。跡から遠ざかる側を優先し、進路の空いている段が近い側を選ぶ。
 * どちら側も途中まで空いていなければ、遠ざかる側。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {number} trailX 進路上の跡の横位置 [m]
 * @param {number} lookAhead
 */
function dodgeDir(state, trailX, lookAhead) {
  const x = state.player.targetX;
  const mid = (SIDESTEP.minX + SIDESTEP.maxX) / 2;
  const away = Math.abs(x - trailX) < 1e-9 ? (x < mid ? 1 : -1) : Math.sign(x - trailX);
  for (let k = 1; k <= LANE_SEARCH; k++) {
    const hit = [away, -away].find((d) => laneRunClear(state, x, d * k, lookAhead));
    if (hit !== undefined) return hit;
  }
  return away;
}

/**
 * 進路上の近いウンコがあれば、よける Action を返す（なければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {number} lookAhead
 */
function dodgeAction(s, lookAhead) {
  const { z, targetX } = s.player;
  const ahead = s.trail
    .filter((t) => isFake(t) && within(t.z - z, MIN_AHEAD, lookAhead) && Math.abs(t.x - targetX) < LANE_HALF)
    .sort((a, b) => a.z - b.z)[0];
  return ahead ? { type: 'sidestep', dir: dodgeDir(s, ahead.x, lookAhead) } : null;
}

/**
 * 見えている跡のうち一番遠いものまでの距離に焦点を合わせる Action（見えている跡が無ければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 */
function seekAction(s) {
  const eye = s.player.z;
  const far = s.trail
    .filter((t) => isFake(t) && within(t.z - eye, TRAIL_SEEN.near, TRAIL_SEEN.far) && seenFrom(s, t.z, t.x))
    .sort((a, b) => b.z - a.z)[0];
  return far ? { type: 'setFocus', focus: far.z - eye } : null;
}

/**
 * 焦点が合っている（焦点とのずれが CLUE.maxDiopter 以下の）本物のうち一番近いものへ、readRate の確率で寄る Action。
 * 寄る先の段に、先 lookAhead m の間ウンコがないときだけ寄る（踏みに行かない）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {{ lookAhead: number, readRate: number }} bot
 * @param {() => number} rnd
 */
function itemAction(state, bot, rnd) {
  const sharp = (dz) =>
    within(dz, MIN_AHEAD, REAL_ITEM.aheadMax) && Math.abs(1 / dz - 1 / state.player.focus) <= CLUE.maxDiopter;
  const near = state.trail
    .filter((t) => t.fake === false)
    .map((t) => ({ x: t.x, dz: depthOf(state, t.z, t.x) }))
    .filter((o) => sharp(o.dz))
    .sort((a, b) => a.dz - b.dz)[0];
  const dir = near ? Math.sign(near.x - state.player.targetX) : 0;
  const safe = dir !== 0 && laneClear(state, state.player.targetX + dir * SIDESTEP.step, bot.lookAhead);
  return rnd() < bot.readRate && safe ? { type: 'sidestep', dir } : null;
}

/**
 * 反応の機会（反応時間が空いている）の1回ぶん。機会でなければ null。
 * 進路に跡があればよける（機会のたびに乱数を2つ引く）。なければ見分けのつく本物へ寄る（1つ引く）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {{ lookAhead: number, reactionSec: number, missRate: number, seekRate: number, readRate: number }} bot
 * @param {number | undefined} last 直前の反応の機会の時刻
 * @param {() => number} rnd
 * @returns {{ actions: import('../src/core/types.js').Action[], dodged: boolean } | null}
 */
function reaction(state, bot, last, rnd) {
  const ready = last === undefined || state.time - last >= bot.reactionSec;
  if (!ready) return null;
  const dodge = dodgeAction(state, bot.lookAhead);
  if (!dodge) {
    const pick = itemAction(state, bot, rnd);
    return pick ? { actions: [pick], dodged: false } : null;
  }
  const seekRoll = rnd();
  const missRoll = rnd();
  const seek = seekRoll < bot.seekRate ? seekAction(state) : null;
  const missed = missRoll < bot.missRate;
  return { actions: [...(seek ? [seek] : []), ...(missed ? [] : [dodge])], dodged: !missed };
}

/**
 * 1フレームぶんの模擬プレイヤーの Action。機会でなければ空。よけた時刻と反応の機会の時刻は brain に記録する。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {'straight' | 'dodger'} kind
 * @param {{ lookAhead: number, reactionSec: number, missRate: number, seekRate: number, readRate: number }} bot
 * @param {{ rnd: () => number, last: number | undefined, sidestepTimes: number[] }} brain
 * @returns {import('../src/core/types.js').Action[]}
 */
export function reactFrame(state, kind, bot, brain) {
  const r = kind === 'dodger' ? reaction(state, bot, brain.last, brain.rnd) : null;
  if (!r) return [];
  brain.last = state.time;
  if (r.dodged) brain.sidestepTimes.push(state.time);
  return r.actions;
}
