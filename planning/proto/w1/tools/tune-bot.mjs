// 模擬プレイヤー（dodger）の判断。人の遊び方を模す：近い擬態物（ウンコ）は進路から外れてよけ、
// 本物は進路が安全なときだけ寄る。判断は「見えている物」だけで行う（人に隠れた物は知らない）。
// 一度見えた物は、隠れてから ITEM_MEMORY_SEC 秒のあいだは覚えている。焦点は、よけている機会に限って跡の遠くへ合わせることがある。
// 犯人探し：見えている犯人が CLUE.range 以内にいれば、findRate ÷（犯人の周りで見えている紛らわしい人の数）の確率で見つけ、
// 見失う（人に隠れる）まで焦点を合わせ続ける。人が多いほど紛れて見つけにくい（群衆の人数＝見抜きの難しさ）。
// 乱数は createBrain が作る rnd だけを使う（同じシードなら同じ結果）。
import { CLUE, FOOT, FOOTPRINT, REAL_ITEM, SIDESTEP } from '../src/core/constants.js';
import { footDepth } from '../src/core/foot.js';
import { focusReach } from '../src/core/pace.js';
import { toCamera } from '../src/core/course.js';
import { createRng } from '../src/core/state.js';
import { ITEM_SEEN, viewOf } from './tune-vis.mjs';

/**
 * 'dodger' の既定（tune-targets.json の bot で上書きする）。missRate：よけ損なう確率、seekRate：焦点を跡の遠くに合わせる確率、
 * findRate：紛らわしい人がいないときに、見て回る1回（LOOK_SEC）で犯人を見つける確率（0 なら犯人を探さない）。
 * paceRate：反応の機会ごとに、足の前後を使う判断（paceAction）をする確率（0 なら使わない＝今までと同じ結果）
 * focusRate：反応の機会ごとに、見えている犯人（CLUE.range 以内）の距離へ焦点を合わせ直す確率（0 なら使わない＝今までと同じ結果。
 * 人は見えた人にピントを合わせにいく。毎回ではなく不完全にする）
 */
export const DEFAULT_BOT = Object.freeze({
  lookAhead: 2,
  reactionSec: 0.6,
  missRate: 0,
  seekRate: 0,
  readRate: 0.5,
  findRate: 0,
  paceRate: 0,
  focusRate: 0,
});
/** 足の方針：追っている犯人が、基準のピントの届く距離（focusReach(0)）よりこれだけ手前より遠ければ前へ出す [m] */
const PACE_MARGIN = 0.5;
/** 足の方針：前へ出すのは、足の点から先この距離までによける跡がないときだけ [m] */
const PACE_CLEAR_AHEAD = 3;
/** 足の方針：この距離以内によける跡があれば引いて遅くする [m] */
const PACE_NEAR = 1.5;
/** 犯人と紛らわしい人の範囲（犯人から見た奥行き zMin〜zMax・横 ±x [m]）。指標の ambiguityWindow と同じ考え方 */
const LOOKALIKE = Object.freeze({ zMin: -1, zMax: 2.5, x: 1.4 });
/** 乱数の流れを模擬プレイヤーごとに分けるための値（犯人や群衆の乱数と混ぜない） */
const BOT_SEED_SALT = 0x6b8b4567;
/** 一度見えた物を覚えている時間 [s]。隠れてもこの間はよける・寄る判断に使う（人の記憶のように） */
export const ITEM_MEMORY_SEC = 3;
/** 目で見直す間隔 [s]（見えている物の判定は重いので、この間隔でまとめて行う） */
const LOOK_SEC = 0.5;
/** 跡がこの横幅以内なら自分の進路にあるとみなす [m] */
const LANE_HALF = 0.3;
/** これより近い跡は、もう間に合わないので見ない [m]（足の点の前後で測る） */
const MIN_AHEAD = 0.5;
/** 足の点より手前このくらい（足の矩形の手前の縁 −depthHalf）までの跡は、まだ踏む範囲に入るので見る [m]（FOOTPRINT から出す） */
const FOOT_BACK = FOOTPRINT.depthHalf;
/** よける先を探す段数の上限（1段は SIDESTEP.step） */
const LANE_SEARCH = 6;

/** @param {number} v @param {number} lo @param {number} hi */
const within = (v, lo, hi) => v >= lo && v <= hi;

/**
 * 足（目の前 footDepth m）の矩形の手前の縁（FOOT_BACK）から先 ahead m までの、目から見た奥行きの範囲 [m]。
 * @param {import('../src/core/types.js').Player} player
 * @param {number} ahead [m]
 * @returns {[number, number]}
 */
const footWindow = (player, ahead) => [footDepth(player) - FOOT_BACK, footDepth(player) + ahead];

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
 * @param {number} [itemSpin] 床の物が 1 周する秒数（0 は回らない）。擬態を見分ける確率に効く
 */
export function createBrain(seed, itemSpin = 0) {
  return {
    rnd: createRng(seed ^ BOT_SEED_SALT),
    itemSpin,
    last: undefined,
    sidestepTimes: [],
    /** 物の id → 最後に見えた時刻 [s] */
    seen: new Map(),
    /** 物の id → 最初に見たときの見分けの結果（同じ物は 2 回目以降も同じ結果にする） */
    verdict: new Map(),
    nextLook: 0,
    /** 犯人を見つけて目で追っているか（人に隠れたら見失う） */
    tracking: false,
    /** 最後に見直したとき（LOOK_SEC ごと）に見えていた人の id */
    seenPeople: new Set(),
  };
}

/**
 * 擬態（ウンコ）を、見たときに擬態と見分けられる確率。結晶が回るほど、曇りが隠れている時間が長く、見分けにくい。
 * 式：p = min(1, 0.4 + 1.5 / max(itemSpin, 1.5))。理由：ゆっくり回る（秒数が大きい）ほど、曇りの見える向きが続く時間が
 * 長く空き、見分けにくくなる。1.5 秒より速くは頭打ちにして、速く回しても見分けが 1 のままにならないようにする
 * （0.4 は回っていても最低限見分けられる分）。5 秒で 0.7、12 秒で約 0.53。itemSpin 0 では 1（回らない）。
 * @param {number} itemSpin [s]
 */
export function recognizeRate(itemSpin) {
  return Math.min(1, 0.4 + 1.5 / Math.max(itemSpin, 1.5));
}

/**
 * 見たとき（perceive の 1 回）に、この物を覚えるか。本物は必ず覚える。擬態は itemSpin > 0 のときだけ、
 * recognizeRate の確率で見分けて覚える（見分けられなければ覚えない＝避けられず踏みうる）。itemSpin 0 では乱数を引かない。
 * @param {import('../src/core/types.js').TrailStamp} t
 * @param {ReturnType<typeof createBrain>} brain
 */
export function recognizes(t, brain) {
  if (!isFake(t) || !(brain.itemSpin > 0)) return true;
  return brain.rnd() < recognizeRate(brain.itemSpin);
}

/** 物を覚えるときの識別子（生成時刻と位置で決まる。床の物は動かない） */
const idOf = (t) => `${t.bornAt}:${t.x}:${t.z}`;

/**
 * 犯人の周り（LOOKALIKE）で見えている人の数（犯人を含む）。犯人が見えていない・CLUE.range より遠ければ 0。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {Set<number>} seen 隠れていない人の id
 */
export function lookalikesOf(state, seen) {
  const culprit = state.people.find((p) => p.kind === 'culprit');
  if (!culprit || !seen.has(culprit.id)) return 0;
  const dz = depthOf(state, culprit.z, culprit.x);
  if (dz <= 0 || dz > CLUE.range) return 0;
  return state.people.filter(
    (p) =>
      seen.has(p.id) &&
      within(p.z - culprit.z, LOOKALIKE.zMin, LOOKALIKE.zMax) &&
      Math.abs(p.x - culprit.x) <= LOOKALIKE.x,
  ).length;
}

/**
 * 犯人探しの1回。見えていなければ見失う。追っていなければ findRate ÷ 紛らわしい人の数 の確率で見つける。
 * findRate 0 のときは乱数を引かない（犯人を探さない模擬プレイヤーの結果を変えない）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {Set<number>} seen
 * @param {{ findRate: number }} bot
 * @param {ReturnType<typeof createBrain>} brain
 */
function findCulprit(state, seen, bot, brain) {
  if (!(bot.findRate > 0)) return;
  const n = lookalikesOf(state, seen);
  if (n === 0) brain.tracking = false;
  else if (!brain.tracking) brain.tracking = brain.rnd() < bot.findRate / n;
}

/**
 * LOOK_SEC ごとに、今見えている床の物を覚え直し、犯人を探す。ITEM_MEMORY_SEC より古い記録は忘れる。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {{ findRate: number }} bot
 * @param {ReturnType<typeof createBrain>} brain
 */
function perceive(state, bot, brain) {
  if (state.time < brain.nextLook) return;
  brain.nextLook = state.time + LOOK_SEC;
  for (const [id, at] of brain.seen) if (state.time - at > ITEM_MEMORY_SEC) brain.seen.delete(id);
  const view = viewOf(state);
  for (const t of view.items.visible) {
    const id = idOf(t);
    if (!brain.verdict.has(id)) brain.verdict.set(id, recognizes(t, brain));
    if (brain.verdict.get(id)) brain.seen.set(id, state.time);
  }
  brain.seenPeople = view.seen;
  findCulprit(state, view.seen, bot, brain);
}

/**
 * 追っている犯人に焦点が合っていなければ（ずれが CLUE.maxDiopter の半分を超えたら）合わせ直す Action（なければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {boolean} tracking
 */
function trackAction(s, tracking) {
  const culprit = tracking ? s.people.find((p) => p.kind === 'culprit') : undefined;
  if (!culprit) return null;
  const dz = depthOf(s, culprit.z, culprit.x);
  if (dz <= 0 || Math.abs(1 / dz - 1 / s.player.focus) <= CLUE.maxDiopter / 2) return null;
  return { type: 'setFocus', focus: dz };
}

/**
 * 見えている犯人が CLUE.range 以内にいて、焦点が CLUE.maxDiopter の半分より外れていれば、犯人の距離へ合わせる Action（なければ null）。
 * 犯人が見えていない（最後の見直しで人に隠れていた）ときは、位置を知らないので合わせない。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {Set<number>} seenPeople
 */
export function focusCulpritAction(s, seenPeople) {
  const culprit = s.people.find((p) => p.kind === 'culprit');
  if (!culprit || !seenPeople.has(culprit.id)) return null;
  const dz = depthOf(s, culprit.z, culprit.x);
  if (dz <= 0 || dz > CLUE.range || Math.abs(1 / dz - 1 / s.player.focus) <= CLUE.maxDiopter / 2) return null;
  return { type: 'setFocus', focus: dz };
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
 * 横位置 x の進路に、足の点の少し手前から先 ahead m（足の点から測る）までのウンコがないか（知っている物だけで判断）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {number} x [m]
 * @param {number} ahead [m]
 */
function laneClear(state, x, ahead) {
  const { z } = state.player;
  const [lo, hi] = footWindow(state.player, ahead);
  return !state.trail.some((t) => isFake(t) && within(t.z - z, lo, hi) && Math.abs(t.x - x) < LANE_HALF);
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
 * 進路上の近いウンコ（足の点の −0.3m 以降から先 lookAhead m）があれば、よける Action を返す（なければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {number} lookAhead
 */
function dodgeAction(s, lookAhead) {
  const { z, targetX } = s.player;
  const [lo, hi] = footWindow(s.player, lookAhead);
  const ahead = s.trail
    .filter((t) => isFake(t) && within(t.z - z, lo, hi) && Math.abs(t.x - targetX) < LANE_HALF)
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
 * 進路に跡があればよける（機会のたびに乱数を2つ引く）。なければ、追っている犯人に焦点を合わせ直す。
 * それも要らなければ見分けのつく本物へ寄る（1つ引く）。
 * @param {import('../src/core/types.js').WorldState} state 知っている物だけを持つ状態
 * @param {typeof DEFAULT_BOT} bot
 * @param {() => number} rnd
 * @param {boolean} tracking 犯人を目で追っているか
 * @returns {{ actions: import('../src/core/types.js').Action[], dodged: boolean } | null}
 */
function reaction(state, bot, rnd, tracking) {
  const dodge = dodgeAction(state, bot.lookAhead);
  if (!dodge) {
    const track = trackAction(state, tracking);
    if (track) return { actions: [track], dodged: false };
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
 * 足の前後の方針（paceRate で使うときだけ呼ぶ）。追っている犯人が届く距離の手前より遠く、3m 以内に進路の跡がなければ、
 * 前へ出す（速く・遠くへ）。1.5m 以内によける跡があれば引く（遅く・余裕を作る）。それ以外は基準（0）に戻す。
 * 追っていなければ犯人は見ないので、跡だけで判断する。
 * @param {import('../src/core/types.js').WorldState} state 知っている物だけを持つ状態
 * @param {boolean} tracking 犯人を目で追っているか
 * @returns {import('../src/core/types.js').Action}
 */
export function paceAction(state, tracking) {
  const culprit = tracking ? state.people.find((p) => p.kind === 'culprit') : undefined;
  const far =
    culprit !== undefined && depthOf(state, culprit.z, culprit.x) > focusReach(0, FOOT.range) - PACE_MARGIN;
  const x = state.player.targetX;
  if (far && laneClear(state, x, PACE_CLEAR_AHEAD)) return { type: 'footTo', offset: FOOT.range };
  if (!laneClear(state, x, PACE_NEAR)) return { type: 'footTo', offset: -FOOT.range };
  return { type: 'footTo', offset: 0 };
}

/**
 * 足の方針を今の機会で使うか。paceRate が 0 のときは乱数を引かない（今までと同じ乱数の並びを保つ）。
 * @param {typeof DEFAULT_BOT} bot
 * @param {ReturnType<typeof createBrain>} brain
 */
const paceOn = (bot, brain) => bot.paceRate > 0 && brain.rnd() < bot.paceRate;

/**
 * 反応とは別の、犯人へ焦点を合わせる Action と足の Action（それぞれ focusRate・paceRate の確率。0 なら乱数を引かず空）。
 * @param {import('../src/core/types.js').WorldState} known 知っている物だけを持つ状態
 * @param {import('../src/core/types.js').WorldState} state
 * @param {typeof DEFAULT_BOT} bot
 * @param {ReturnType<typeof createBrain>} brain
 * @returns {import('../src/core/types.js').Action[]}
 */
function extraActions(known, state, bot, brain) {
  const focus =
    bot.focusRate > 0 && brain.rnd() < bot.focusRate ? focusCulpritAction(state, brain.seenPeople) : null;
  const pace = paceOn(bot, brain) ? paceAction(known, brain.tracking) : null;
  return [...(focus ? [focus] : []), ...(pace ? [pace] : [])];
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
  perceive(state, bot, brain);
  if (brain.last !== undefined && state.time - brain.last < bot.reactionSec) return [];
  const known = knownState(state, brain);
  const r = reaction(known, bot, brain.rnd, brain.tracking);
  const actions = [...(r ? r.actions : []), ...extraActions(known, state, bot, brain)];
  if (actions.length === 0) return [];
  brain.last = state.time;
  if (r?.dodged) brain.sidestepTimes.push(state.time);
  return actions;
}
