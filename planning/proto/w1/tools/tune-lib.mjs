// 自動調整の部品（DOM なしの純粋関数＋定数ファイルの書き換え）。
// 乱数は createRng（シード固定）だけを使うので、同じ引数なら同じ結果になる。
import { readFileSync, writeFileSync } from 'node:fs';
import { CLUE, DEFAULT_TUNABLES, REAL_ITEM, SIDESTEP } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { blurForDepth } from '../src/core/focus.js';
import { startRound } from '../src/core/rules.js';
import { createRng } from '../src/core/state.js';
import { TUNABLE_KEYS, TUNABLE_RANGES, clampTunable, formatTunables } from '../src/core/tunables.js';
import { update } from '../src/core/update.js';
import { seenFrom, visiblePeople } from './tune-vis.mjs';

const MAX_ROUND_SECONDS = 120;
/** 上位何件を山登りの出発点にするか */
const CLIMB_STARTS = 3;

/** @param {number} v @param {number} lo @param {number} hi */
const within = (v, lo, hi) => v >= lo && v <= hi;

/** 紛らわしさを数える範囲の既定値（最新の跡の点から。人同士の間隔の規則 CROWD_GAP に合わせる） */
const AMBIGUITY_DEFAULT = Object.freeze({ zMin: -1, zMax: 2.5, x: 1.4 });

/**
 * tune-targets.json の ambiguityWindow を、書かれていない項目だけ既定値で補って返す。
 * @param {{ ambiguityWindow?: Partial<typeof AMBIGUITY_DEFAULT> }} targets
 */
export function ambiguityWindowOf(targets) {
  return { ...AMBIGUITY_DEFAULT, ...targets.ambiguityWindow };
}

/**
 * 人・跡の (s, x) を、プレイヤーの目から見たカメラ基準の奥行き dz に直す。
 * カーブでは弧長 s と奥行きがずれるので、距離の判定はこの値で行う。
 */
const depthOf = (s, z, x) => toCamera(s.course, { s: s.player.z, x: s.player.x }, z, x).dz;

/** 隠れ判定（visiblePeople）を使う指標。判定したフレームだけ計算する */
function visibilityOf(s, win) {
  const seen = visiblePeople(s);
  const latest = s.trail.filter(isFake).at(-1);
  const ambiguity = latest
    ? s.people.filter(
        (p) =>
          seen.has(p.id) && within(p.z - latest.z, win.zMin, win.zMax) && Math.abs(p.x - latest.x) <= win.x,
      ).length
    : null;
  const culprit = s.people.find((p) => p.kind === 'culprit');
  return {
    ambiguity,
    visible: seen.size,
    culpritSeen: culprit !== undefined && seen.has(culprit.id),
  };
}

const isFake = (t) => t.fake !== false;

/**
 * 1フレームぶんの計測値（人数・個数）を返す。隠れ判定は judge のフレームだけ行う。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {typeof AMBIGUITY_DEFAULT} win
 * @param {boolean} judge
 */
function measureFrame(s, win, judge) {
  const culprit = s.people.find((p) => p.kind === 'culprit');
  const base = {
    inView: culprit !== undefined && within(depthOf(s, culprit.z, culprit.x), 2, 12),
    trailVisible: s.trail.filter((t) => isFake(t) && trailSeen(s, t)).length,
  };
  return judge ? { ...base, judged: true, ...visibilityOf(s, win) } : { ...base, judged: false };
}

/** 'dodger' の既定（tune-targets.json の bot で上書きする）。missRate：よけ損なう確率、seekRate：焦点を跡の遠くに合わせる確率 */
const DEFAULT_BOT = { lookAhead: 2, reactionSec: 0.6, missRate: 0, seekRate: 0, readRate: 0.5 };
/** 跡が「見えている」奥行き [m]（目からの距離。trailVisible と焦点合わせの両方で使う） */
const TRAIL_SEEN = { near: 0.5, far: 6 };
/** 乱数の流れを模擬プレイヤーごとに分けるための値（犯人や群衆の乱数と混ぜない） */
const BOT_SEED_SALT = 0x6b8b4567;
/** 跡がこの横幅以内なら自分の進路にあるとみなす [m] */
const LANE_HALF = 0.3;
/** これより近い跡は、もう間に合わないので見ない [m] */
const MIN_AHEAD = 0.5;

/** 跡から遠ざかる向き（同じ位置なら空いている側）。壁に当たるなら逆向き */
function dodgeDir(targetX, trailX) {
  const away =
    Math.abs(targetX - trailX) < 1e-9
      ? (SIDESTEP.minX + SIDESTEP.maxX) / 2 > targetX
        ? 1
        : -1
      : Math.sign(targetX - trailX);
  const next = targetX + away * SIDESTEP.step;
  return next < SIDESTEP.minX || next > SIDESTEP.maxX ? -away : away;
}

/**
 * 進路上の近い跡があれば、よける Action を返す（なければ null）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {number} lookAhead
 */
function dodgeAction(s, lookAhead) {
  const { z, targetX } = s.player;
  const ahead = s.trail
    .filter((t) => isFake(t) && within(t.z - z, MIN_AHEAD, lookAhead) && Math.abs(t.x - targetX) < LANE_HALF)
    .sort((a, b) => a.z - b.z)[0];
  return ahead ? { type: 'sidestep', dir: dodgeDir(targetX, ahead.x) } : null;
}

/** 1フレームの計測値を合計に足す。隠れ判定の値は、判定したフレームだけ足す */
function tally(sum, f) {
  if (f.inView) sum.inView++;
  sum.trail += f.trailVisible;
  if (!f.judged) return;
  sum.judged++;
  sum.vis += f.visible;
  if (f.culpritSeen) sum.culpritSeen++;
  if (f.ambiguity !== null) {
    sum.amb += f.ambiguity;
    sum.ambFrames++;
  }
}

/** 跡が見えているか（奥行きが範囲内で、角の壁に遮られていない） */
function trailSeen(s, t) {
  return within(depthOf(s, t.z, t.x), TRAIL_SEEN.near, TRAIL_SEEN.far) && seenFrom(s, t.z, t.x);
}

/** 見えている跡のうち一番遠いものまでの距離に焦点を合わせる Action（見えている跡が無ければ null） */
function seekAction(s) {
  const eye = s.player.z;
  const far = s.trail
    .filter((t) => isFake(t) && within(t.z - eye, TRAIL_SEEN.near, TRAIL_SEEN.far) && seenFrom(s, t.z, t.x))
    .sort((a, b) => b.z - a.z)[0];
  return far ? { type: 'setFocus', focus: far.z - eye } : null;
}

/**
 * 反応の機会（反応時間が空いている）の1回ぶん。機会でなければ null。
 * 進路に跡があればよける（機会のたびに乱数を2つ引く）。なければ見分けのつく本物へ寄る（1つ引く）。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {{ lookAhead: number, reactionSec: number, missRate: number, seekRate: number, readRate: number }} bot
 * @param {number | undefined} last 直前の反応の機会の時刻
 * @param {() => number} rnd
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

/** 焦点が合っている（焦点とのずれが CLUE.maxDiopter 以下の）本物のうち一番近いものへ、readRate の確率で寄る Action */
function itemAction(state, bot, rnd) {
  const sharp = (dz) =>
    within(dz, MIN_AHEAD, REAL_ITEM.aheadMax) && Math.abs(1 / dz - 1 / state.player.focus) <= CLUE.maxDiopter;
  const near = state.trail
    .filter((t) => t.fake === false)
    .map((t) => ({ x: t.x, dz: depthOf(state, t.z, t.x) }))
    .filter((o) => sharp(o.dz))
    .sort((a, b) => a.dz - b.dz)[0];
  const dir = near ? Math.sign(near.x - state.player.targetX) : 0;
  return rnd() < bot.readRate && dir !== 0 ? { type: 'sidestep', dir } : null;
}

function pickedBetween(prev, next) {
  return prev.trail.filter((t) => t.fake === false && !next.trail.includes(t) && t.z > next.player.z - 1)
    .length;
}

/** straight（よけない人）は踏みすぎても止めない。踏む回数の多さを測るための大きな値 */
const STRAIGHT_STEP_LIMIT = 1e9;

/**
 * 模擬プレイヤーで制限時間（最大 120 秒）まで進める。途中で終わった（失敗・成功の確定）ら止める。
 * kind: 'straight'＝何もしない（stepLimit で止めない）、'dodger'＝近い跡をよける（人の反応を模して reactionSec 空ける）。
 * frames は実際に進めたフレーム数。visEvery: 隠れ判定を何フレームに1回行うか（既定 1）
 * @param {import('../src/core/types.js').Tunables} tunables
 * @param {number} seed
 * @param {number} dt
 * @param {{ kind?: 'straight' | 'dodger', bot?: { lookAhead: number, reactionSec: number }, window?: typeof AMBIGUITY_DEFAULT, visEvery?: number }} [player]
 */
export function simulate(tunables, seed, dt, player = {}) {
  const { kind = 'straight', visEvery = 1 } = player;
  const bot = { ...DEFAULT_BOT, ...player.bot };
  const win = { ...AMBIGUITY_DEFAULT, ...player.window };
  const rules = kind === 'straight' ? { ...tunables, stepLimit: STRAIGHT_STEP_LIMIT } : tunables;
  // 浮動小数点の誤差で最後の1フレームが余ることがあるので、少し余裕を持たせる（止まるのは phase で決まる）
  const maxFrames = Math.round(Math.min(tunables.roundSeconds, MAX_ROUND_SECONDS) / dt) + 2;
  // 曲がり具合は rules.curviness に従う（0 なら直線、1 ならカーブ入りのコース）
  let state = startRound(seed, rules);
  const brain = { rnd: createRng(seed ^ BOT_SEED_SALT), last: undefined, sidestepTimes: [] };
  const sum = { amb: 0, ambFrames: 0, inView: 0, judged: 0, culpritSeen: 0, trail: 0, vis: 0 };
  const extra = { picked: 0, slow: 0 };
  let frames = 0;
  while (state.phase === 'playing' && frames < maxFrames) {
    const prev = state;
    state = update(state, reactFrame(state, kind, bot, brain), dt, rules);
    tally(sum, measureFrame(state, win, frames % visEvery === 0));
    extra.picked += pickedBetween(prev, state);
    if (state.time < state.player.slowUntil) extra.slow += dt;
    frames++;
  }
  return { state, frames, sidestepTimes: brain.sidestepTimes, sum, extra };
}

/**
 * 1フレームぶんの模擬プレイヤーの Action。機会でなければ空。よけた時刻と反応の機会の時刻は brain に記録する。
 * @param {import('../src/core/types.js').WorldState} state
 * @param {'straight' | 'dodger'} kind
 * @param {{ lookAhead: number, reactionSec: number, missRate: number, seekRate: number }} bot
 * @param {{ rnd: () => number, last: number | undefined, sidestepTimes: number[] }} brain
 * @returns {import('../src/core/types.js').Action[]}
 */
function reactFrame(state, kind, bot, brain) {
  const r = kind === 'dodger' ? reaction(state, bot, brain.last, brain.rnd) : null;
  if (!r) return [];
  brain.last = state.time;
  if (r.dodged) brain.sidestepTimes.push(state.time);
  return r.actions;
}

/** 制限時間まで成功したら 1（dodger だけ数える）。 */
function clearRateOf(state, dodger) {
  return dodger && state.score.caught === true ? 1 : 0;
}

/** 犯人の靴底の欠けを見抜けたら 1（dodger だけ数える）。 */
function spottedRateOf(state, dodger) {
  return dodger && state.score.spotted === true ? 1 : 0;
}

/**
 * 指標を返す。dodger の dodgesPerMin・steppedWhenDodging・clearRate は dodger のときだけ入る（straight は 0）。
 * per-minute は実際に進んだ時間（state.time）で割る。clearRate は制限時間まで成功したシードなら 1、そうでなければ 0。
 * @param {import('../src/core/types.js').Tunables} tunables
 * @param {number} seed
 * @param {number} dt
 * @param {{ kind?: 'straight' | 'dodger', bot?: { lookAhead: number, reactionSec: number }, window?: typeof AMBIGUITY_DEFAULT, visEvery?: number }} [player]
 */
export function runEpisode(tunables, seed, dt, player = {}) {
  const { state, frames, sidestepTimes, sum, extra } = simulate(tunables, seed, dt, player);
  const minutes = state.time / 60;
  const dodger = player.kind === 'dodger';
  const onlyDodger = (v) => (dodger ? v : 0);
  const s = tunables.blurStrength;
  return {
    ambiguity: sum.ambFrames ? sum.amb / sum.ambFrames : 0,
    culpritInView: frames ? sum.inView / frames : 0,
    culpritVisible: sum.judged ? sum.culpritSeen / sum.judged : 0,
    steppedPerMin: state.player.stepped / minutes,
    trailVisible: frames ? sum.trail / frames : 0,
    visibleCrowd: sum.judged ? sum.vis / sum.judged : 0,
    focusContrast: Math.min(blurForDepth(1, 6, s), blurForDepth(6, 1, s)),
    dodgesPerMin: onlyDodger(sidestepTimes.length / minutes),
    steppedWhenDodging: onlyDodger(state.player.stepped / minutes),
    clearRate: clearRateOf(state, dodger),
    spottedRate: spottedRateOf(state, dodger),
    realPickedPerMin: onlyDodger(extra.picked / minutes),
    mimicStepsPerMin: onlyDodger(state.player.stepped / minutes),
    slowSecPerMin: onlyDodger(extra.slow / minutes),
  };
}

const DODGER_KEYS =
  'dodgesPerMin steppedWhenDodging clearRate spottedRate realPickedPerMin mimicStepsPerMin slowSecPerMin'.split(
    ' ',
  );

/** straight と dodger の両方を走らせ、dodger だけの指標を足した1組にする */
function runBoth(tunables, seed, config) {
  const window = ambiguityWindowOf(config);
  const visEvery = config.visEvery ?? 1;
  const straight = runEpisode(tunables, seed, config.dt, { window, visEvery });
  const d = runEpisode(tunables, seed, config.dt, { kind: 'dodger', bot: config.bot, window, visEvery });
  return { ...straight, ...Object.fromEntries(DODGER_KEYS.map((k) => [k, d[k]])) };
}

/**
 * 小さいほど良い。Σ weight × ((指標 − 目標) / scale)²
 * @param {Record<string, number>} metrics
 * @param {Record<string, { target: number, scale: number, weight: number }>} targets
 */
export function scoreOf(metrics, targets) {
  return Object.entries(targets).reduce(
    (sum, [k, t]) => sum + t.weight * ((metrics[k] - t.target) / t.scale) ** 2,
    0,
  );
}

/** @param {Record<string, number>[]} list */
function meanMetrics(list) {
  const keys = Object.keys(list[0]);
  return Object.fromEntries(keys.map((k) => [k, list.reduce((a, m) => a + m[k], 0) / list.length]));
}

/**
 * 複数シードの指標を平均してから採点する。
 * @param {import('../src/core/types.js').Tunables} tunables
 * @param {{ seeds: number[], dt: number, bot?: { lookAhead: number, reactionSec: number }, metrics: Parameters<typeof scoreOf>[1] }} config
 */
export function evaluate(tunables, config) {
  const metrics = meanMetrics(config.seeds.map((seed) => runBoth(tunables, seed, config)));
  return { tunables, metrics, score: scoreOf(metrics, config.metrics) };
}

/** 範囲内を n 点に等分した値（刻みに丸める） */
function axisPoints(key, n) {
  const { min, max } = TUNABLE_RANGES[key];
  const values = Array.from({ length: n }, (_, i) => clampTunable(key, min + ((max - min) * i) / (n - 1)));
  return [...new Set(values)];
}

/** 各項目の点の全組み合わせ */
function gridOf(keys, points, base) {
  return keys.reduce(
    (acc, key) => acc.flatMap((t) => axisPoints(key, points).map((v) => ({ ...t, [key]: v }))),
    [base],
  );
}

/** 小さい得点が先。同点は文字列順で決める（結果を毎回同じにする） */
const byScore = (a, b) =>
  a.score - b.score || formatTunables(a.tunables).localeCompare(formatTunables(b.tunables));

/** 1項目ずつ ±1 刻み動かし、良くならなくなるまで改善する（各段の近傍は1回の評価でまとめる） */
async function climb(start, keys, ensure) {
  let best = start;
  for (;;) {
    const near = keys.flatMap((k) =>
      [-1, 1].map((d) => ({
        ...best.tunables,
        [k]: clampTunable(k, best.tunables[k] + d * TUNABLE_RANGES[k].step),
      })),
    );
    const better = (await ensure(near)).sort(byScore)[0];
    if (!better || better.score >= best.score) return best;
    best = better;
  }
}

/**
 * ①格子で全組み合わせを評価 ②上位3つの周りを山登り。
 * 候補の評価は evalMany(list) に任せる。evalMany は候補の配列を受け取り、同じ順の評価結果の配列を Promise で返す。
 * 評価済みの候補は evalMany に渡さない（同じ候補は1回だけ評価する）。
 * @param {{ seeds: number[], dt: number, tunables: string[], metrics: Parameters<typeof scoreOf>[1] }} config
 * @param {{ points: number, base?: import('../src/core/types.js').Tunables }} options
 * @param {(list: import('../src/core/types.js').Tunables[]) => Promise<any[]>} evalMany
 */
export async function searchAsync(config, options, evalMany) {
  const base = options.base ?? DEFAULT_TUNABLES;
  const keys = /** @type {any[]} */ (config.tunables);
  const seen = new Map();
  /** 未評価の候補だけを（重複を除いて）評価し、入力と同じ順の結果を返す */
  const ensure = async (list) => {
    const fresh = new Map();
    for (const t of list) {
      const id = formatTunables(t);
      if (!seen.has(id) && !fresh.has(id)) fresh.set(id, t);
    }
    const results = fresh.size ? await evalMany([...fresh.values()]) : [];
    [...fresh.keys()].forEach((id, i) => seen.set(id, results[i]));
    return list.map((t) => seen.get(formatTunables(t)));
  };
  const grid = (await ensure(gridOf(keys, options.points, base))).sort(byScore);
  for (const start of grid.slice(0, CLIMB_STARTS)) await climb(start, keys, ensure);
  return { ranked: [...seen.values()].sort(byScore), gridBest: grid[0], evaluated: seen.size };
}

/**
 * 1スレッドで動かす同期版（テストと並列を使わない実行用）。結果は searchAsync と同じ。
 * @param {Parameters<typeof searchAsync>[0]} config
 * @param {Parameters<typeof searchAsync>[1]} options
 */
export async function search(config, options) {
  return searchAsync(config, options, (list) => Promise.resolve(list.map((t) => evaluate(t, config))));
}

/** constants.js の DEFAULT_TUNABLES の本体（そのまま貼れる JS） */
export function formatConstants(t) {
  const lines = TUNABLE_KEYS.map((k) => `  ${k}: ${t[k]},`);
  return ['export const DEFAULT_TUNABLES = Object.freeze({', ...lines, '});'].join('\n');
}

/** DEFAULT_TUNABLES の部分だけを最良値で書き換える（他の行は変えない） */
export function applyConstants(file, tunables) {
  const source = readFileSync(file, 'utf8');
  const pattern = /export const DEFAULT_TUNABLES = Object\.freeze\(\{[\s\S]*?\}\);/;
  if (!pattern.test(source)) throw new Error(`DEFAULT_TUNABLES が見つかりません: ${file}`);
  writeFileSync(
    file,
    source.replace(pattern, () => formatConstants(tunables)),
  );
}
