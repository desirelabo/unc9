// 確定した直後の小さな顔のカード（福笑い）：指名した人の顔だけを、無表情で組み立てる。犯人の顔は出さない（結果画面で初めて出す）。
// 位置は案内帯の下・左寄り。確定／取り消しボタン（LOCK_BUTTON）・案内帯とは重ならない。進み具合は確定からの経過 ÷ 取り消し猶予。
import { CANCEL_SECONDS } from '../../core/designate.js';
import { faceOf } from '../../core/face.js';
import { cachedFaceItems } from '../face/face-cache.js';
import { motionProgress } from '../shared/motion-pref.js';
import { rc as box, tx as label } from '../ui/ui-parts.js';
import { BANNER, GAP, GRID, MARGIN } from '../ui/ui-tokens.js';

/** @typedef {import('../ui/ui-draw.js').DrawItem} DrawItem */

/** 小カードの位置と大きさ [px]（案内帯の下） */
export const MONTAGE_CARD = Object.freeze({
  x: MARGIN,
  y: BANNER.y + BANNER.h + GAP.s,
  w: GRID * 26,
  h: GRID * 34,
});
/** カードの中：上の字の高さ・下の字の高さ */
const HEAD_H = GRID * 6;
const FOOT_H = GRID * 6;

/**
 * 確定してからの組み立ての進み具合（0〜1）。確定していなければ -1。動きを減らす設定なら 1
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @returns {number}
 */
export function lockProgress(state) {
  const { locked, lockedAt, pick } = state.player;
  if (!locked || pick < 0) return -1;
  return motionProgress((state.time - lockedAt) / CANCEL_SECONDS);
}

/**
 * 確定後の小カードの描画リスト（確定していなければ空）。取り消せば locked が false になり、消える
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @returns {DrawItem[]}
 */
export function lockCardItems(state) {
  const progress = lockProgress(state);
  if (progress < 0) return [];
  const { x, y, w, h } = MONTAGE_CARD;
  const face = faceOf(state.seed, state.player.pick);
  const area = { x: x + GAP.s, y: y + HEAD_H, w: w - GAP.s * 2, h: h - HEAD_H - FOOT_H };
  return [
    box([x, y], [w, h], { fill: 'plate', stroke: 'ink', line: 'bold' }),
    label(x + w / 2, y + HEAD_H / 2, '指名した人の顔', { font: 'label', color: 'ink', align: 'center' }),
    ...cachedFaceItems(
      {
        round: `${state.seed}:${state.score.round}`,
        seed: state.seed,
        id: state.player.pick,
        expression: 'neutral',
      },
      face,
      area,
      progress,
    ),
    label(x + w / 2, y + h - FOOT_H / 2, progress >= 1 ? '？' : '…', {
      font: 'bodyBold',
      color: 'mute',
      align: 'center',
    }),
  ];
}
