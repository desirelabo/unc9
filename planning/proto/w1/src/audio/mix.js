// 【T55 担当】音のピント：焦点に連動する 3 帯のローパスの境目と音量、緊張・減速・区間の種類を返す純粋関数。
// 状態を読むだけ（書き換えない）。音声ファイルは使わない。方針は planning/sound-w1.md 5.2。
import { SLOW } from '../core/constants.js';
import { toCamera, zoneAt } from '../core/course.js';
import { blurForDepth } from '../core/focus.js';

/**
 * 音の 1 帯。cutoffHz はローパスの境目 [Hz]、gain は音量（0〜1）。
 * @typedef {object} Band
 * @property {'near' | 'mid' | 'far'} name
 * @property {number} cutoffHz
 * @property {number} gain
 */

/**
 * 続けて変わる音の値。audio 層だけで使う（core の types.js には足さない）。
 * @typedef {object} Mix
 * @property {Band[]} bands  近く・中・遠くの順
 * @property {number} tension  残り時間から上がる緊張（0〜1）
 * @property {number} slow     減速の強さ（0〜1）。ウンコを踏んだ減速中は 1、終わってから SLOW.recover 秒で 0 に戻る
 * @property {'platform' | 'corridor'} zone  いま居る区間の種類
 * @property {number} muffle   ローパスをかける追加の強さ（0〜1）。減速と同じ値
 */

/** 帯の代表距離 [m]（sound-w1.md 5.2）。焦点からの距離で各帯のぼけを決める */
const BANDS = Object.freeze([
  { name: 'near', depth: 1.5 },
  { name: 'mid', depth: 4 },
  { name: 'far', depth: 10 },
]);

/** ローパスの境目 [Hz]：ぼけ 0px なら素通し、ぼけ上限（12px）ならこもる */
const CUTOFF = Object.freeze({ clear: 16000, muffled: 500 });
/** ぼけ量の上限 [px]（focus.js の上限と同じ） */
const BLUR_MAX_PX = 12;
/** 残り時間がこの秒数になると緊張が上がり始める [s] */
const TENSION_SECONDS = 10;
/** 音量：近くに人がいない帯の基準値と、1 人ごとの増分 */
const GAIN = Object.freeze({ base: 0.5, perPerson: 0.1 });
/** 横断者の足音：この距離 [m] で重みが半分になる（近いほど 1 に近く、遠いほど 0 に近い） */
const CROSSER_HALF_DISTANCE = 4;

/**
 * 0〜1 に収める。
 * @param {number} v
 * @returns {number}
 */
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

/**
 * ぼけ量 [px] をローパスの境目 [Hz] に変える（対数で補間する。耳は周波数を対数で感じるため）。
 * @param {number} px
 * @returns {number}
 */
function cutoffForBlur(px) {
  const t = clamp01(px / BLUR_MAX_PX);
  const hi = Math.log(CUTOFF.clear);
  const lo = Math.log(CUTOFF.muffled);
  return Math.exp(hi + (lo - hi) * t);
}

/**
 * 距離 dz に最も近い帯の番号（BANDS の添字）。
 * @param {number} dz [m]
 * @returns {number}
 */
function nearestBandIndex(dz) {
  let best = 0;
  for (let i = 1; i < BANDS.length; i++) {
    if (Math.abs(dz - BANDS[i].depth) < Math.abs(dz - BANDS[best].depth)) best = i;
  }
  return best;
}

/**
 * 横断者 1 人の数えの重み（0〜1）。目の前なら群衆の 1 人分（1）、遠いほど小さい。
 * 1 を超えないので、横断者が人の群れの音を支配しない。
 * @param {number} dz  目から見た奥行き [m]
 * @returns {number}
 */
function crosserWeight(dz) {
  const r = dz / CROSSER_HALF_DISTANCE;
  return 1 / (1 + r * r);
}

/**
 * 各帯の近くにいる人数。曲がるコースでも、目から見た奥行き（toCamera の dz）で数える。
 * 犯人と群衆は区別せず、同じ数に入れる。横断者（state.crossers、省略時は空）は、近いほど 1 人分に近い重みで数える。
 * @param {import('../core/types.js').WorldState} state
 * @returns {number[]}
 */
function countPerBand(state) {
  const counts = BANDS.map(() => 0);
  const eye = { s: state.player.z, x: state.player.x };
  for (const p of state.people) {
    const { dz } = toCamera(state.course, eye, p.z, p.x);
    counts[nearestBandIndex(Math.abs(dz))] += 1;
  }
  for (const c of state.crossers ?? []) {
    const { dz } = toCamera(state.course, eye, c.z, c.x);
    counts[nearestBandIndex(Math.abs(dz))] += crosserWeight(Math.abs(dz));
  }
  return counts;
}

/**
 * 3 帯それぞれのローパスの境目と音量。
 * @param {import('../core/types.js').WorldState} state
 * @param {number[]} counts  帯ごとの人数
 * @param {number} blurStrength
 * @returns {Band[]}
 */
function bandsFor(state, counts, blurStrength) {
  return BANDS.map((b, i) => {
    const blur = blurForDepth(b.depth, state.player.focus, blurStrength);
    return {
      name: /** @type {Band['name']} */ (b.name),
      cutoffHz: cutoffForBlur(blur),
      gain: Math.min(1, GAIN.base + GAIN.perPerson * counts[i]),
    };
  });
}

/**
 * 残り時間からの緊張（残り 10 秒で 0 から上がり、残り 0 秒で 1）。
 * @param {import('../core/types.js').WorldState} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {number}
 */
function tensionAt(state, tunables) {
  const remaining = tunables.roundSeconds - state.time;
  return clamp01((TENSION_SECONDS - remaining) / TENSION_SECONDS);
}

/**
 * 減速の強さ。減速中（time < slowUntil）は 1、終わったあと SLOW.recover 秒で 0 に戻る。slowUntil が 0 なら減速なし。
 * @param {import('../core/types.js').WorldState} state
 * @returns {number}
 */
function slowAt(state) {
  const { time, player } = state;
  if (player.slowUntil <= 0) return 0;
  if (time < player.slowUntil) return 1;
  return clamp01(1 - (time - player.slowUntil) / SLOW.recover);
}

/**
 * 状態から音のミックスを決める。同じ状態なら同じ結果になる。
 * @param {import('../core/types.js').WorldState} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {Mix}
 */
export function mixFor(state, tunables) {
  const slow = slowAt(state);
  return {
    bands: bandsFor(state, countPerBand(state), tunables.blurStrength),
    tension: tensionAt(state, tunables),
    slow,
    zone: zoneAt(state.course, state.player.z),
    muffle: slow,
  };
}
