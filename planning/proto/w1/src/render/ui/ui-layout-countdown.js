// ゲーム開始の「3・2・1・スタート」の描画リスト（docs/research-screen-structure.md の A1）。経過秒だけで決まる純粋関数。
// 暗幕の上に特大の数字。切替の直後だけ、数字を囲む枠が MOTION.pop の間に広がって定着する（閃光・揺れなし、切替は 1 秒に 1 回）。
// 値は ui-tokens.js のトークンと SCREEN から引く。
import { SCREEN } from '../../core/constants.js';
import { MOTION, TYPE } from './ui-tokens.js';
import { rc, scrim, tx } from './ui-parts.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/** カウントの秒数と、1 秒あたりの ms */
const COUNT_FROM = 3;
const MS = 1000;
/** 枠の大きさ：数字の高さ（hero）の倍率。広がる前（from）と定着後（to） */
const FRAME = Object.freeze({ from: 0.5, to: 0.75 });
/** 「スタート」の枠の幅：字の大きさ（display）の倍率（4 字ぶん） */
const START_W = 4.5;

/** 0〜1 を ease-out に（広がりは最初が速く、最後は静かに止まる） @param {number} p @returns {number} */
const easeOut = (p) => 1 - (1 - p) ** 2;

/**
 * 3・2・1・スタートの描画リスト。secondsLeft は 3 から 0 へ向かう実数。
 * 3 より大きい・NaN は「3 の頭」、0 以下は「スタート」（その後も表示を続ける。消す時機は呼び出し側）。
 * @param {number} secondsLeft
 * @returns {DrawItem[]}
 */
export function countdownLayout(secondsLeft) {
  const s = secondsLeft <= COUNT_FROM ? secondsLeft : COUNT_FROM; // NaN・undefined・3 超は 3 の頭
  const n = Math.ceil(s);
  const isStart = n < 1;
  const age = isStart ? -s * MS : (n - s) * MS; // 現在の表示に切り替わってからの ms
  const p = easeOut(Math.min(1, Math.max(0, age) / MOTION.pop));
  const grow = FRAME.from + (FRAME.to - FRAME.from) * p;
  const [cx, cy] = [SCREEN.width / 2, SCREEN.height / 2];
  const alpha = p < 1 ? 'half' : undefined; // 広がる間だけ枠を薄く
  if (isStart) {
    const w = TYPE.display.size * START_W * grow * 2;
    const h = TYPE.display.size * 2;
    return [
      ...scrim('dark'),
      rc([cx - w / 2, cy - h / 2], [w, h], { stroke: 'paper', line: 'bold', alpha }),
      tx(cx, cy, 'スタート', { font: 'display', color: 'paper', align: 'center' }),
    ];
  }
  return [
    ...scrim('dark'),
    { kind: 'circle', x: cx, y: cy, r: TYPE.hero.size * grow, stroke: 'paper', line: 'bold', alpha },
    tx(cx, cy, String(n), { font: 'hero', color: 'paper', align: 'center' }),
  ];
}
