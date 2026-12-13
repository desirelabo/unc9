// 1 ラウンド終了後の分岐（次ラウンドへ進む／ゲームオーバー／続行）と点数の持ち越しを決める純粋関数。
// ルール（ライブウンコ５）：ウンコを踏んだら失敗、犯人を見抜けばクリア、時間切れで見抜けなければ失敗。
// 本物の数では救済しない（本物を一定数拾うと歩く速さが上がる。その効果は sim.js）。

/**
 * @typedef {'playing' | 'next' | 'gameover'} RoundResult
 * @typedef {'spotted' | 'stepped' | 'escaped' | null} RoundReason
 * @typedef {{
 *   spotted: boolean,
 *   stepped: number,
 *   stepLimit: number,
 *   timeUp: boolean,
 * }} RoundInput
 * @typedef {{ result: RoundResult, reason: RoundReason }} RoundDecision
 */

/**
 * NaN・Infinity・負の数を 0 として扱う
 * @param {number} value
 * @returns {number}
 */
const nonNeg = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * 1 ラウンドの勝敗・続行を規則順に判定する。
 * 1. 踏みすぎ（stepped >= stepLimit）→ gameover / stepped（見抜いていても救済しない）
 * 2. 見抜き（spotted）→ next / spotted
 * 3. 時間切れ（timeUp）で見抜けていない → gameover / escaped
 * 4. それ以外 → playing / null
 * @param {Readonly<RoundInput>} input
 * @returns {RoundDecision}
 */
export function decideRound({ spotted, stepped, stepLimit, timeUp }) {
  if (nonNeg(stepped) >= nonNeg(stepLimit)) return { result: 'gameover', reason: 'stepped' };
  if (spotted) return { result: 'next', reason: 'spotted' };
  if (!timeUp) return { result: 'playing', reason: null };
  return { result: 'gameover', reason: 'escaped' };
}

/**
 * ラウンド結果に応じた持ち越し点数を返す。'gameover' なら 0、'next'・'playing' ならそのまま返す。
 * @param {number} points 現在の点数
 * @param {RoundResult} result ラウンドの判定結果
 * @returns {number}
 */
export function carryOver(points, result) {
  if (result === 'gameover') return 0;
  return nonNeg(points);
}
