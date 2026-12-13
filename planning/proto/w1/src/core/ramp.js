// ラウンドが進むごとの難しさの変化（純粋関数）。
// 基準の調整値（Tunables）から 4 項目だけをラウンド番号に応じて変化させ、調整値の範囲（TUNABLE_RANGES）に収める。
import { DEFAULT_TUNABLES } from './constants.js';
import { TUNABLE_RANGES } from './tunables.js';

/** @typedef {import('./types.js').Tunables} Tunables */

/** ラウンドごとの難しさ変化の規則 */
export const RAMP = Object.freeze({
  printStrideStep: 0.08, // 1 ラウンドごとに減らす歩幅 [m]
  printStrideMin: 0.7, // 歩幅の下限 [m]
  clueSecondsStep: 1.5, // 1 ラウンドごとに増やす見抜き秒数 [s]
  clueSecondsMax: 34, // 見抜き秒数の上限 [s]
  itemGoalEvery: 2, // 何ラウンドごとに本物の目標数を増やすか
  itemGoalStep: 1, // 1 段階あたりの目標数の増分
  itemGoalMax: 6, // 本物の目標数の上限
  culpritSwayStep: 0.1, // 1 ラウンドごとに増やす犯人の横揺れ [m]
  culpritSwayMaxMul: 2, // 横揺れの上限（基準に対する倍率）
  crossRateStep: 0.02, // 1 ラウンドごとに増やす横断歩行者の出現数 [人/s]（基準が 0 のときは出さないまま）
  crossRateMax: 0.15, // 横断歩行者の出現数の上限 [人/s]
});

/**
 * ラウンド番号を 1 以上の整数に正規化する（1 未満・非有限は 1、小数は切り捨て）
 * @param {number} round
 * @returns {number}
 */
function normalizeRound(round) {
  if (!Number.isFinite(round) || round < 1) return 1;
  return Math.floor(round);
}

/**
 * 値を TUNABLE_RANGES の [min, max] に収め、浮動小数の誤差を抑える
 * @param {keyof Tunables} key
 * @param {number} value
 * @returns {number}
 */
function clampToRange(key, value) {
  const { min, max } = TUNABLE_RANGES[key];
  const clamped = Math.min(max, Math.max(min, value));
  return Number(clamped.toFixed(4));
}

/**
 * 基準の調整値 base とラウンド番号 round から、そのラウンド用の新しい Tunables を返す。
 * base は書き換えない。round が 1 のときは base と完全に等しい新しいオブジェクトを返す。
 * @param {Tunables} base
 * @param {number} round
 * @returns {Tunables}
 */
export function rampTunables(base, round) {
  const r = normalizeRound(round);
  if (r === 1) return { ...base };
  const step = r - 1;
  const rawStride = Math.max(RAMP.printStrideMin, base.printStride - step * RAMP.printStrideStep);
  const rawClue = Math.min(RAMP.clueSecondsMax, base.clueSeconds + step * RAMP.clueSecondsStep);
  const goalAdd = Math.floor(step / RAMP.itemGoalEvery) * RAMP.itemGoalStep;
  const rawGoal = Math.min(RAMP.itemGoalMax, base.itemGoal + goalAdd);
  const rawSway = Math.min(
    base.culpritSway * RAMP.culpritSwayMaxMul,
    base.culpritSway + step * RAMP.culpritSwayStep,
  );
  const rawCross =
    base.crossRate > 0
      ? Math.max(base.crossRate, Math.min(RAMP.crossRateMax, base.crossRate + step * RAMP.crossRateStep))
      : 0;
  return {
    ...base,
    printStride: clampToRange('printStride', rawStride),
    clueSeconds: clampToRange('clueSeconds', rawClue),
    itemGoal: clampToRange('itemGoal', rawGoal),
    culpritSway: clampToRange('culpritSway', rawSway),
    crossRate: clampToRange('crossRate', rawCross),
  };
}

/**
 * ラウンド番号から、画面に出す 1 行の説明（日本語）を返す。
 * 数値は基準（DEFAULT_TUNABLES）と rampTunables の差から作る。
 * @param {number} round
 * @returns {string}
 */
export function rampSummary(round) {
  const r = normalizeRound(round);
  if (r === 1) return '1 面';
  const next = rampTunables(DEFAULT_TUNABLES, r);
  /** @type {string[]} */
  const parts = [];
  if (next.printStride < DEFAULT_TUNABLES.printStride) parts.push('跡が密になり');
  if (next.clueSeconds > DEFAULT_TUNABLES.clueSeconds) parts.push(`見抜きに ${next.clueSeconds} 秒`);
  if (next.itemGoal > DEFAULT_TUNABLES.itemGoal) parts.push(`速くなるまで ${next.itemGoal} 個`);
  if (parts.length === 0 && next.culpritSway > DEFAULT_TUNABLES.culpritSway) parts.push('犯人の揺れが増す');
  if (next.crossRate > DEFAULT_TUNABLES.crossRate) parts.push('横切る人が増え');
  return parts.length > 0 ? `${r} 面：${parts.join('、')}` : `${r} 面`;
}
