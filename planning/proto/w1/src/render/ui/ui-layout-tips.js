// 種明かし（結果が出てからの約 3 秒）の下帯に、1 秒ごとに 1 枚ずつ出すヒント 3 枚（AIS-29 の組 C）。中央の顔のズームは塞がない。
import { SCREEN } from '../../core/constants.js';
import { ln, rc, tx } from './ui-parts.js';
import { GRID, MARGIN } from './ui-tokens.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/** 1 枚の表示秒数と、出現時の薄い段階（half）の秒数 [s] */
const TIP = Object.freeze({ seconds: 1, fadeIn: 0.15 });
const BAND = Object.freeze({ y: GRID * 166, h: GRID * 28 });
const TIPS = Object.freeze([
  { icon: 'boost', text: 'アイテムGETで速くなる' },
  { icon: 'brake', text: '追い越したら減速して待つ' },
  { icon: 'hidden', text: '手前に隠れると選べない' },
]);

/** 左の小さな絵（紙色の線と図形だけ） @param {string} icon @param {number} cx @param {number} cy @returns {DrawItem[]} */
function iconItems(icon, cx, cy) {
  const [u, v] = [GRID * 3, GRID * 2];
  if (icon === 'boost') return [tx(cx, cy, '×1.5', { font: 'bodyBold', color: 'paper', align: 'center' })];
  if (icon === 'brake') {
    return [
      ln([cx, cy - u], [cx, cy + u], 'paper', { line: 'bold' }),
      { kind: 'tri', x: cx, y: cy + u, size: GRID * 3, dir: 'down', fill: 'paper' },
    ];
  }
  return [
    rc([cx - v, cy - u], [v * 2, u * 2], { stroke: 'paper', line: 'bold' }),
    ln([cx - v, cy - u], [cx + v, cy + u], 'paper', { line: 'bold' }),
    ln([cx + v, cy - u], [cx - v, cy + u], 'paper', { line: 'bold' }),
  ];
}

/**
 * 結果が出てから t 秒のときのヒントの描画リスト。0〜3 秒に 1 秒ごと 1 枚。それ以外は空。出現の 0.15 秒だけ薄い（揺れ・点滅なし）。
 * @param {number} t 結果が出てからの経過秒
 * @param {boolean} [still] true なら出現の薄い段階（フェードイン）を出さない（動きを減らす設定。1 秒ごとの切り替えは残る）
 * @returns {DrawItem[]}
 */
export function tipLayout(t, still = false) {
  const i = Math.floor(t / TIP.seconds);
  if (!Number.isFinite(t) || t < 0 || i >= TIPS.length) return [];
  const tip = TIPS[i];
  const a = !still && t - i * TIP.seconds < TIP.fadeIn ? { alpha: /** @type {const} */ ('half') } : {};
  const [x, w] = [MARGIN, SCREEN.width - MARGIN * 2];
  const cy = BAND.y + BAND.h / 2;
  return [
    rc([x, BAND.y], [w, BAND.h], { fill: 'ink', ...a }),
    rc([x, BAND.y], [w, BAND.h], { stroke: 'paper', line: 'thin', ...a }),
    ...iconItems(tip.icon, x + GRID * 8, cy),
    tx(x + GRID * 16, cy, tip.text, { font: 'bodyBold', color: 'paper', ...a }),
    ...TIPS.map((_, k) =>
      rc([x + GRID * 16 + k * GRID * 18, BAND.y + BAND.h - GRID * 3], [GRID * 16, GRID / 2], {
        fill: 'paper',
        ...(k === i ? {} : { alpha: /** @type {const} */ ('half') }),
      }),
    ),
  ];
}
