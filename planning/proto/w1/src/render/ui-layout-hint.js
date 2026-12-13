// ピントの合い具合の札（HUD の右の列）の描画リスト。ui-layout-hud.js から分けた（行数の上限のため）。
import { GAP, GRID, HUD_COLUMNS, HUD_ZONE } from './ui-tokens.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */
/** @typedef {import('./ui-draw.js').FontName} FontName */
/** @typedef {import('./ui-draw.js').LineName} LineName */
/** @typedef {import('./ui-draw.js').AlphaName} AlphaName */

const Y0 = HUD_ZONE.top;

/** @param {number} x @param {number} y @param {string} text @param {{ font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', alpha?: AlphaName }} opt @returns {DrawItem} */
const tx = (x, y, text, opt) => ({ kind: 'text', x, y, text, baseline: 'middle', ...opt });

/** @param {[number, number]} p @param {[number, number]} s @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName }} opt @returns {DrawItem} */
const rc = ([x, y], [w, h], opt) => ({ kind: 'rect', x, y, w, h, ...opt });

/**
 * 右の列：ピントの合い具合の札（読み出しと「上限」の下。縦軸の目盛りの字に重ならない左側）。
 * none は薄い枠、far は細枠と二重の矢印、near は太枠と矢印 1 つ、on は黒地白字の反転。点滅・揺れはなし。
 * @param {{ band: 'none' | 'far' | 'near' | 'on', direction: -1 | 0 | 1 } | undefined} hint
 * @returns {DrawItem[]}
 */
export function buildHintTag(hint) {
  if (hint === undefined) return [];
  const [x, y, w, h] = [HUD_COLUMNS.ring.x + GAP.s, Y0 + GRID * 31, GRID * 19, GRID * 8];
  const [cy, tx0] = [y + h / 2, x + GRID * 3];
  const up = hint.direction >= 0;
  /** @type {'up' | 'down'} */
  const dir = up ? 'up' : 'down';
  const word = up ? '遠く' : '近く';
  if (hint.band === 'on') {
    return [
      rc([x, y], [w, h], { fill: 'ink' }),
      rc([x + 2, y + 2], [w - 4, h - 4], { stroke: 'paper', line: 'thin' }),
      tx(x + w / 2, cy, 'ピント合致', { font: 'labelBold', color: 'paper', align: 'center' }),
    ];
  }
  if (hint.band === 'near') {
    return [
      rc([x, y], [w, h], { fill: 'paper', stroke: 'ink', line: 'bold' }),
      { kind: 'tri', x: tx0, y: cy, size: GRID * 4, dir, fill: 'ink' },
      tx(x + GRID * 6, cy, `少し${word}`, { font: 'labelBold', color: 'ink', align: 'left' }),
    ];
  }
  if (hint.band === 'far') {
    return [
      rc([x, y], [w, h], { fill: 'paper', stroke: 'ink2', line: 'thin' }),
      { kind: 'tri', x: tx0 - GRID, y: cy - (up ? GRID : -GRID) * 0.5, size: GRID * 3, dir, fill: 'ink2' },
      { kind: 'tri', x: tx0 + GRID, y: cy + (up ? GRID : -GRID) * 0.5, size: GRID * 3, dir, fill: 'mute' },
      tx(x + GRID * 8, cy, word, { font: 'label', color: 'ink2', align: 'left' }),
    ];
  }
  return [
    { kind: 'rect', x, y, w, h, stroke: 'mute', line: 'thin', alpha: 'half' },
    tx(x + w / 2, cy, '対象なし', { font: 'label', color: 'mute', align: 'center' }),
  ];
}
