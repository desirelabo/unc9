// 模擬プレイヤー（dodger）の判断。人の遊び方を模す：近い擬態物（ウンコ）は進路から外れてよけ、
// 本物は進路が安全なときだけ寄る。判断は「見えている物」だけで行う（人に隠れた物は知らない）。
// 一度見えた物は、隠れてから ITEM_MEMORY_SEC 秒のあいだは覚えている。焦点は、よけている機会に限って跡の遠くへ合わせることがある。
// 乱数は createBrain が作る rnd だけを使う（同じシードなら同じ結果）。
import { CLUE, REAL_ITEM, SIDESTEP } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { createRng } from '../src/core/state.js';
import { ITEM_SEEN, seeItems } from './tune-vis.mjs';

/** 'dodger' の既定（tune-targets.json の bot で上書きする）。missRate：よけ損なう確率、seekRate：焦点を跡の遠くに合わせる確率 */
export const DEFAULT_BOT = Object.freeze({
  lookAhead: 2,
  reactionSec: 0.6,
  missRate: 0,
  seekRate: 0,
  readRate: 0.5,
});
/** 乱数の流れを模擬プレイヤーごとに分けるための値（犯人や群衆の乱数と混ぜない） */
const BOT_SEED_SALT = 0x6b8b4567;
/** 一度見えた物を覚えている時間 [s]。隠れてもこの間はよける・寄る判断に使う（人の記憶のように） */
export const ITEM_MEMORY_SEC = 3;
/** 目で見直す間隔 [s]（見えている物の判定は重いので、この間隔でまとめて行う） */
const LOOK_SEC = 0.5;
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

/**
 * 模擬プレイヤーの脳（乱数・前回の反応・よけた時刻・見た物の記録）を作る。
 * @param {number} seed
 */
export function createBrain(seed) {
  return {
    rnd: createRng(seed ^ BOT_SEED_SALT),
    last: undefined,
    sidestepTimes: [],
    /** 物の id → 最後に見えた時刻 [s] */
    seen: new Map(),
    nextLook: 0,
  };
}

/** 物を覚えるときの識別子（生成時刻と位置で決まる。床の物は動かない） */
const idOf = (t) => `${t.bornAt}:${t.x}:${t.z}`;

/**
 * LOOK_SEC ごとに、今見えている床の物を覚え直す。ITEM_MEMORY_SEC より古い記録は忘れる。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {ReturnType<typeof createBrain>} brain
 */
function perceive(state, brain) {
  if (state.time < brain.nextLook) return;
  brain.nextLook = state.time + LOOK_SEC;
  for (const [id, at] of brain.seen) if (state.time - at > ITEM_MEMORY_SEC) brain.seen.delete(id);
  for (const t of seeItems(state).visible) brain.seen.set(idOf(t), state.time);
}

/**
 * 模擬プレイヤーが知っている状態（覚えている床の物だけを trail に入れたもの）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {ReturnType<typeof createBrain>} brain
 * @returns {import('../src/core/types.js').WorldState}
 */
function knownState(state, brain) {
  const trail = state.trail.filter((t) => {
    const at = brain.seen.get(idOf(t));
    return at !== undefined && state.time - at <= ITEM_MEMORY_SEC;
  });
  return { ...state, trail };
}

/**
 * 横位置 x の進路に、先 ahead m 以内（自分の足元を含む）のウンコがないか（知っている物だけで判断）。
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
 * 知っている跡のうち一番遠いものまでの距離に焦点を合わせる Action（なければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 */
function seekAction(s) {
  const eye = s.player.z;
  const far = s.trail
    .filter((t) => isFake(t) && within(t.z - eye, ITEM_SEEN.near, ITEM_SEEN.far))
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
 * 反応の機会の1回ぶん（反応時間は呼び出し側で確かめ済み）。機会でなければ null。
 * 進路に跡があればよける（機会のたびに乱数を2つ引く）。なければ見分けのつく本物へ寄る（1つ引く）。
 * @param {import('../src/core/types.js').WorldState} state 知っている物だけを持つ状態
 * @param {typeof DEFAULT_BOT} bot
 * @param {() => number} rnd
 * @returns {{ actions: import('../src/core/types.js').Action[], dodged: boolean } | null}
 */
function reaction(state, bot, rnd) {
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
 * 見た物の記録は LOOK_SEC ごとに更新する（dodger のときだけ）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {'straight' | 'dodger'} kind
 * @param {typeof DEFAULT_BOT} bot
 * @param {ReturnType<typeof createBrain>} brain
 * @returns {import('../src/core/types.js').Action[]}
 */
export function reactFrame(state, kind, bot, brain) {
  if (kind !== 'dodger') return [];
  perceive(state, brain);
  if (brain.last !== undefined && state.time - brain.last < bot.reactionSec) return [];
  const r = reaction(knownState(state, brain), bot, brain.rnd);
  if (!r) return [];
  brain.last = state.time;
  if (r.dodged) brain.sidestepTimes.push(state.time);
  return r.actions;
}
