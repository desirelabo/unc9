// 【T72 担当】楽曲の計画（純粋関数だけ。Web Audio を使わない）。
// 層を入れる・消すかどうかの決め方（progress から）と、和音・小節の時刻・拾う音の組の選び方（music.js が使う）。
// render からは import しない。clueRatio は hud.js と同じ式を、ここに自前で書く。

/** 層を入れる境目（progress がこの値以上で入る）。層 2（分散和音）は 0.3、層 3（低音の拍）は 0.7 */
export const LAYER_ON = Object.freeze({ 2: 0.3, 3: 0.7 });

/** 消す境目の幅。消すのは progress が「入れる境目 − この幅」を下回ったときだけ（入れ・消しの行ったり来たりを防ぐ） */
export const LAYER_OFF_WIDTH = 0.1;

/** 入れても消しても、そのあと変えないまで待つ時間 [s]。層の 2 秒の入り方と小節（3.16 秒）が終わるまで動かさないため 4 秒 */
export const LAYER_HOLD_SECONDS = 4;

/** 速さと小節（76 BPM・4 拍子。1 拍 0.7895 秒・1 小節 3.158 秒・4 小節で一周） */
export const BEAT = 60 / 76;
export const BAR = BEAT * 4;
export const EIGHTH = BEAT / 2;

/** 和音（各 1 小節）。pad はパッドの 4 声、root は低音の根音、use は分散和音と拾う音に使う音（MIDI） */
export const CHORDS = Object.freeze([
  { pad: [57, 61, 64, 66], root: 50, use: [69, 73, 76, 78, 81] }, // Dmaj9
  { pad: [57, 61, 62, 66], root: 47, use: [69, 73, 74, 78, 81] }, // Bm9
  { pad: [55, 59, 62, 66], root: 43, use: [67, 71, 74, 78, 79] }, // Gmaj9
  { pad: [57, 62, 64, 69], root: 45, use: [69, 74, 76, 81] }, // Asus2
]);

/** 拾う音の下の音の最低（MIDI 72 = 約 523Hz）。これより低いと 500〜4k の割合を満たせない（lab.js と同じ、設計外の決定） */
const PICKUP_LOW_MIN = 72;
/** 袋 1 つに入れる組の数。使い切ったら入れ直す */
const POOL_SIZE = 4;

/** @typedef {[number, number]} Pair  拾う音の 2 音（MIDI。下 → 上） */
/** @typedef {{ pool: Pair[], last: Pair | null }} Bag  和音ごとの袋（直前に引いた組は続けない） */

/** 和音ごとの空の袋 */
export function emptyBags() {
  return CHORDS.map(() => ({ pool: [], last: null }));
}

/**
 * 層 2・3 の on/off を、前回の状態から決める（1 つの層ぶん）。
 * @param {{ on: boolean, at: number }} last 前回の状態（on＝入っているか、at＝変えた時刻 [s]）
 * @param {2 | 3} layer
 * @param {number} progress
 * @param {number} now [s]
 * @returns {{ on: boolean, at: number }}
 */
function nextLayer(last, layer, progress, now) {
  if (now - last.at < LAYER_HOLD_SECONDS) return last; // 変えてから 4 秒は動かさない
  const onAt = LAYER_ON[layer];
  const offAt = Number((onAt - LAYER_OFF_WIDTH).toFixed(6)); // 境目の引き算の誤差を消す
  const want = last.on ? progress >= offAt : progress >= onAt;
  return want === last.on ? last : { on: want, at: now };
}

/**
 * 層 2・3 の on/off と、それぞれを最後に変えた時刻を決める。
 * @param {number} progress 0 以上の数（大きいほど育つ）
 * @param {{ layers: { 2: boolean, 3: boolean }, changedAt: { 2: number, 3: number } } | null} prev 前回の戻り値（最初は null）
 * @param {number} now [s]
 * @returns {{ layers: { 2: boolean, 3: boolean }, changedAt: { 2: number, 3: number } }}
 */
export function layersFor(progress, prev, now) {
  // 最初は何も入っておらず、いつ変えてもよい（変えた時刻は「ずっと前」）
  const before = prev ?? {
    layers: { 2: false, 3: false },
    changedAt: { 2: -Infinity, 3: -Infinity },
  };
  const two = nextLayer({ on: before.layers[2], at: before.changedAt[2] }, 2, progress, now);
  const three = nextLayer({ on: before.layers[3], at: before.changedAt[3] }, 3, progress, now);
  return {
    layers: { 2: two.on, 3: three.on },
    changedAt: { 2: two.at, 3: three.at },
  };
}

/**
 * 見抜きの割合（0〜1）。hud.js の clueRatio と同じ式。
 * @param {number} clue
 * @param {number} clueSeconds
 */
function clueShare(clue, clueSeconds) {
  if (clueSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, clue / clueSeconds));
}

/**
 * 音楽を育てる量（progress）。見抜きの割合と、拾った点数の 100 点ごとの 1 を足す。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {number}
 */
export function progressOf(state, tunables) {
  return clueShare(state.player.clue, tunables.clueSeconds) + state.score.points / 100;
}

/**
 * 時刻 t にいる小節の和音の番号（0〜3）。base（0 小節目の頭）がまだ無い（null）なら 0。
 * @param {number | null} base [s]
 * @param {number} t [s]
 */
export function chordIndexAt(base, t) {
  if (base === null) return 0;
  const k = Math.floor((t - base) / BAR + 1e-9);
  return ((k % CHORDS.length) + CHORDS.length) % CHORDS.length;
}

/**
 * 時刻 t 以降の最初の小節の頭（ちょうどの頭なら、その時刻）。
 * @param {number} base 0 小節目の頭 [s]
 * @param {number} t [s]
 */
export function barHeadAt(base, t) {
  return base + Math.ceil((t - base) / BAR - 1e-6) * BAR;
}

/**
 * 和音の使う音から、拾う音の候補を作る（下の音は 72 以上、上の音は下の音の 1 つか 2 つ上）。
 * @param {readonly number[]} use
 * @returns {Pair[]}
 */
function pairCandidates(use) {
  /** @type {Pair[]} */
  const out = [];
  for (let i = 0; i < use.length - 1; i++) {
    if (use[i] < PICKUP_LOW_MIN) continue;
    out.push([use[i], use[i + 1]]);
    if (i + 2 < use.length) out.push([use[i], use[i + 2]]);
  }
  return out;
}

/**
 * 配列を乱数で並べ替えた新しい配列にする（Fisher-Yates）。
 * @template T
 * @param {T[]} arr
 * @param {() => number} rnd
 * @returns {T[]}
 */
function shuffled(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 袋から拾う音の組を 1 つ引く。袋が空なら 4 組を入れ直し、直前に引いた組は次の 1 組目にしない。
 * 新しい袋を返す（引数の袋は書き換えない）。
 * @param {Bag} bag
 * @param {readonly number[]} use 和音の使う音
 * @param {() => number} rnd
 * @returns {{ pair: Pair, bag: Bag }}
 */
export function pickPair(bag, use, rnd) {
  let pool = bag.pool;
  if (pool.length === 0) {
    pool = shuffled(pairCandidates(use), rnd).slice(0, POOL_SIZE);
    const [a, b] = pool;
    const repeat = a && bag.last && a[0] === bag.last[0] && a[1] === bag.last[1];
    if (repeat && b) pool = [b, a, ...pool.slice(2)];
  }
  const [pair, ...rest] = pool;
  return { pair, bag: { pool: rest, last: pair } };
}

/**
 * 小節 k の頭の時刻 [s]（base は 0 小節目の頭）。
 * @param {number} base
 * @param {number} k
 */
export function barStart(base, k) {
  return base + k * BAR;
}
