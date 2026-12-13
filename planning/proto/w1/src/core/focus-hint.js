// ピントの合い具合を 4 段階（none / far / near / on）と方向（-1 / 0 / 1）で返す純粋関数。
// sim.js の clueGain と同じく、ディオプター差 |1/dz - 1/focus| と CLUE.maxDiopter を基準にする。
// ヒステリシスや内部状態は持たず、入力オブジェクトも書き換えない。
import { CLUE } from './constants.js';

/** near 帯の上限倍率（CLUE.maxDiopter の何倍までを near とするか） */
export const FOCUS_HINT_NEAR_MULT = 4;

/** @typedef {'none' | 'far' | 'near' | 'on'} FocusBand */
/** @typedef {-1 | 0 | 1} FocusDirection */
/**
 * @typedef {object} FocusHintQuery
 * @property {number | null} dz 見えている犯人までの距離 [m]。見えない・CLUE.range より遠いときは null
 * @property {number} focus     現在の焦点距離 [m]
 */
/**
 * @typedef {object} FocusHintResult
 * @property {FocusBand} band            合い具合の帯（none / far / near / on）
 * @property {FocusDirection} direction  焦点を上げるなら 1、下げるなら -1、合っている・対象なしなら 0
 * @property {number} error              ディオプター差 |1/dz - 1/focus|（対象なし・不正値は Infinity）
 */

/**
 * 正の有限数か確かめる
 * @param {number | null | undefined} value
 * @returns {value is number}
 */
function isPositiveFinite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * ディオプター誤差から帯を判定する（CLUE.maxDiopter 以下が on、4 倍以下が near、それより大きいと far）
 * @param {number} error
 * @returns {'on' | 'near' | 'far'}
 */
function bandOf(error) {
  if (error <= CLUE.maxDiopter) return 'on';
  if (error <= CLUE.maxDiopter * FOCUS_HINT_NEAR_MULT) return 'near';
  return 'far';
}

/**
 * 現在の焦点と犯人の距離から、ピントの合い具合ヒントを計算する。
 * @param {Readonly<FocusHintQuery>} q
 * @returns {FocusHintResult}
 */
export function focusHint(q) {
  if (!q || !isPositiveFinite(q.dz) || !isPositiveFinite(q.focus)) {
    return { band: 'none', direction: 0, error: Number.POSITIVE_INFINITY };
  }
  const error = Math.abs(1 / q.dz - 1 / q.focus);
  const band = bandOf(error);
  if (band === 'on') return { band, direction: 0, error };
  const direction = q.dz > q.focus ? 1 : -1;
  return { band, direction, error };
}
