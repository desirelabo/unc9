// 犯人が後ろにいるときの札（HUD の右の列）の描画リスト。ui-layout-hud.js から分けた（行数の上限のため）。
import { GAP, GRID, HUD_COLUMNS, HUD_ZONE } from './ui-tokens.js';
import { rc, tx } from './ui-parts.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

const Y0 = HUD_ZONE.top;

/**
 * 右の列：犯人を追い越したあとの札。「犯人は後ろ ○m」と、ゆっくり歩けば抜き返されることを黒地白字で伝える。前にいるときは何も出さない。
 * @param {{ behind: boolean, dist: number } | undefined} hint
 * @returns {DrawItem[]}
 */
export function buildHintTag(hint) {
  if (hint === undefined || !hint.behind) return [];
  const [x, y, w, h] = [HUD_COLUMNS.ring.x + GAP.s, Y0 + GRID * 31, GRID * 19, GRID * 8];
  return [
    rc([x, y], [w, h], { fill: 'ink' }),
    { kind: 'tri', x: x + GRID * 3, y: y + h / 2, size: GRID * 3, dir: 'down', fill: 'paper' },
    tx(x + GRID * 6, y + h / 2, `後ろ ${hint.dist.toFixed(1)}m`, {
      font: 'labelBold',
      color: 'paper',
      align: 'left',
    }),
  ];
}
