// 結果画面の「次へ／もう一度」ボタン。押せない待ちのあいだは中抜きの枠と「あと N 秒」で見せ、待ちが終わると反転（黒地）に変わる。
import { SCREEN } from '../../core/constants.js';
import { GRID, MARGIN } from './ui-tokens.js';
import { rc as box, tx as label } from './ui-parts.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/** ボタンの矩形（描画の座標。判定を合わせるときもこの値を使う） */
export const RESULT_BUTTON = Object.freeze({
  x: MARGIN,
  y: GRID * 185,
  w: SCREEN.width - MARGIN * 2,
  h: GRID * 14,
});

/** 残り秒 → 待ちの文言（切り上げ。例「あと 4 秒」） @param {number} wait */
const waitText = (wait) => `あと ${Math.max(1, Math.ceil(wait - 1e-9))} 秒`;

/**
 * 結果画面の下ボタンの描画リスト（地と字の 2 項目）。wait が 0 より大きい間は中抜きの無効表現。
 * @param {{ isNext: boolean, wait?: number, th: { fg: import('./ui-draw.js').ColorName, invBg: import('./ui-draw.js').ColorName, invFg: import('./ui-draw.js').ColorName } }} o
 * @returns {DrawItem[]}
 */
export function resultButton({ isNext, wait = 0, th }) {
  const { x, y, w, h } = RESULT_BUTTON;
  const at = [x + w / 2, y + h / 2];
  if (wait > 0) {
    return [
      box([x, y], [w, h], { stroke: th.fg, line: 'thin' }),
      label(at[0], at[1], waitText(wait), { font: 'body', color: th.fg, align: 'center' }),
    ];
  }
  return [
    box([x, y], [w, h], { fill: th.invBg }),
    label(at[0], at[1], isNext ? 'タップで次へ' : 'タップでもう一度', {
      font: 'bodyBold',
      color: th.invFg,
      align: 'center',
    }),
  ];
}
