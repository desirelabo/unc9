// 1 ラウンド終了後の分岐（次ラウンドへ進む／ゲームオーバー／続行）と点数の持ち越しを決める純粋関数。

/**
 * @typedef {'playing' | 'next' | 'gameover'} RoundResult
 * @typedef {'spotted' | 'items' | 'escaped' | 'stepped' | null} RoundReason
 * @typedef {{
 *   spotted: boolean,
 *   stepped: number,
 *   stepLimit: number,
 *   timeUp: boolean,
 *   items: number,
 *   itemGoal?: number,
 * }} RoundInput
 * @typedef {{ result: RoundResult, reason: RoundReason }} RoundDecision
 */

/** 見抜けなかった時に、次ラウンドへ進むために必要な本物の数（既定値） */
export const ITEM_GOAL = 3;

/**
 * NaN・Infinity・負の数を 0 として扱う
 * @param {number} value
 * @returns {number}
 */
const nonNeg = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * 1 ラウンドの勝敗・続行を規則順に判定する。
 * 1. 踏みすぎ（stepped >= stepLimit）→ gameover / stepped（見抜きや本物の数で救済しない）
 * 2. 見抜き（spotted）→ next / spotted
 * 3. 時間切れ（timeUp）→ items >= itemGoal なら next / items、未満なら gameover / escaped
 * 4. それ以外 → playing / null
 * @param {Readonly<RoundInput>} input
 * @returns {RoundDecision}
 */
export function decideRound({ spotted, stepped, stepLimit, timeUp, items, itemGoal }) {
  if (nonNeg(stepped) >= nonNeg(stepLimit)) return { result: 'gameover', reason: 'stepped' };
  if (spotted) return { result: 'next', reason: 'spotted' };
  if (!timeUp) return { result: 'playing', reason: null };
  const goal = nonNeg(itemGoal ?? ITEM_GOAL);
  return nonNeg(items) >= goal
    ? { result: 'next', reason: 'items' }
    : { result: 'gameover', reason: 'escaped' };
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
