// 足（踏む判定の点）の前後の位置。目（カメラ）は動かさず、足だけが目の前に立ち、少し前後に動く。
import { FOOT } from './constants.js';

/**
 * 目から足（踏む判定の点・つま先の絵）までの奥行き [m]。古い状態（footOffset なし）は基準の位置。
 * @param {{ footOffset?: number }} player
 * @returns {number}
 */
export function footDepth(player) {
  return FOOT.ahead + (player.footOffset ?? 0);
}

/**
 * 1 フレーム分、footOffset を footTarget へ最大 FOOT.speed × dt だけ近づける（行き過ぎない）。
 * @param {{ footOffset?: number, footTarget?: number }} player
 * @param {number} dt [s]
 * @returns {number} 新しい footOffset
 */
export function footStep(player, dt) {
  const now = player.footOffset ?? 0;
  const gap = (player.footTarget ?? 0) - now;
  const max = FOOT.speed * dt;
  return now + Math.max(-max, Math.min(max, gap));
}
