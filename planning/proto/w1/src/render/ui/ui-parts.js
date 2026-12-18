// UI の共通部品：描画リスト（DrawItem）を作る小さな純粋関数。各画面の配置（ui-layout-*.js・designate-view.js）が共有する。
// 値は ui-tokens.js のトークンだけで決め、数字の直書きを持たない（test/ui-rules.test.js が検査する）。
import { SCREEN } from '../../core/constants.js';
import { BANNER, BUTTON, GRID, LINE } from './ui-tokens.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */
/** @typedef {import('./ui-draw.js').FontName} FontName */
/** @typedef {import('./ui-draw.js').LineName} LineName */
/** @typedef {import('./ui-draw.js').AlphaName} AlphaName */
/** ボタンの見た目（primary＝押せる主・黒地、secondary＝押せる副・白地の太枠、disabled＝押せない・細枠と薄い字） @typedef {'primary' | 'secondary' | 'disabled'} ButtonTone */

/** 点の並び（残り回数・拾った数の印）の半径と間隔 [px]。操作域と結果画面で同じ */
export const PIP_R = 6;
export const PIP_STEP = GRID * 4;

/** 字（baseline は中央） @param {number} x @param {number} y @param {string} text @param {{ font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', alpha?: AlphaName }} opt @returns {DrawItem} */
export const tx = (x, y, text, opt) => ({ kind: 'text', x, y, text, baseline: 'middle', ...opt });

/** 四角 @param {[number, number]} p 左上 @param {[number, number]} s 幅・高さ @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }} opt @returns {DrawItem} */
export const rc = ([x, y], [w, h], opt) => ({ kind: 'rect', x, y, w, h, ...opt });

/** 線 @param {[number, number]} a @param {[number, number]} b @param {ColorName} color @param {{ line: LineName, alpha?: AlphaName }} opt @returns {DrawItem} */
export const ln = ([x1, y1], [x2, y2], color, opt) => ({ kind: 'line', x1, y1, x2, y2, color, ...opt });

/**
 * ボタン。高さは BUTTON.minH 未満にならない（親指の的）。字は中央。
 * @param {{ x: number, y: number, w: number, h: number, text: string, tone: ButtonTone }} b
 * @returns {DrawItem[]}
 */
export function button({ x, y, w, h, text, tone }) {
  const bw = Math.max(w, BUTTON.minW);
  const bh = Math.max(h, BUTTON.minH);
  const [cx, cy] = [x + bw / 2, y + bh / 2];
  if (tone === 'primary') {
    return [
      rc([x, y], [bw, bh], { fill: 'ink' }),
      rc([x + LINE.bold, y + LINE.bold], [bw - LINE.bold * 2, bh - LINE.bold * 2], {
        stroke: 'paper',
        line: 'thin',
      }),
      tx(cx, cy, text, { font: 'bodyBold', color: 'paper', align: 'center' }),
    ];
  }
  if (tone === 'secondary') {
    return [
      rc([x, y], [bw, bh], { fill: 'paper', stroke: 'ink', line: 'bold' }),
      tx(cx, cy, text, { font: 'bodyBold', color: 'ink', align: 'center' }),
    ];
  }
  return [
    rc([x, y], [bw, bh], { fill: 'paper', stroke: 'mute', line: 'thin' }),
    tx(cx, cy, text, { font: 'body', color: 'mute', align: 'center' }),
  ];
}

/** 案内の帯（黒い帯に白い字。位置と大きさは BANNER） @param {string} text @returns {DrawItem[]} */
export function banner(text) {
  const { x, y, w, h } = BANNER;
  return [
    rc([x, y], [w, h], { fill: 'ink' }),
    tx(x + w / 2, y + h / 2, text, { font: 'bodyBold', color: 'paper', align: 'center' }),
  ];
}

/** 全面の暗幕（dark＝黒、light＝白）。層の順序で操作盤より後ろに描けば操作盤も覆う @param {'dark' | 'light'} tone @param {AlphaName} [alpha] 省略は most @returns {DrawItem[]} */
export function scrim(tone, alpha = 'most') {
  return [rc([0, 0], [SCREEN.width, SCREEN.height], { fill: tone === 'dark' ? 'ink' : 'paper', alpha })];
}
