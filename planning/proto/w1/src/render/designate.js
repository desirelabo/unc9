// 指名モードの表示（ゲーム画面の上）：指名した人を囲む枠、「犯人をタップ」の案内、確定ボタン。状態は読むだけで、書き換えない。
import { PERSON_BODY } from '../core/constants.js';
import { LOCK_BUTTON, inDesignateWindow } from '../core/designate.js';
import { projectOnCourse } from './people.js';
import { drawItems } from './ui-draw.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/**
 * 指名モードの描画リスト（指名モードでなければ空）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {DrawItem[]}
 */
function designateLayout(state, tunables) {
  if (!inDesignateWindow(state, tunables)) return [];
  const { pick, locked } = state.player;
  const left = Math.max(0, Math.ceil(tunables.roundSeconds - state.time));
  /** @type {DrawItem[]} */
  const out = [];
  const label = locked
    ? `確定した。あと ${left} 秒で判定`
    : pick >= 0
      ? '合っていれば「確定」'
      : '犯人だと思う人をタップ';
  out.push({ kind: 'rect', x: 40, y: 64, w: 310, h: 40, fill: 'ink' });
  out.push({
    kind: 'text',
    x: 195,
    y: 84,
    text: label,
    font: 'bodyBold',
    color: 'paper',
    align: 'center',
    baseline: 'middle',
  });
  const target = state.people.find((p) => p.id === pick);
  const it = target ? projectOnCourse(state, target.z, target.x) : null;
  if (it) {
    const hw = PERSON_BODY.halfWidth * it.s.scale + 6;
    const h = PERSON_BODY.height * it.s.scale + 12;
    out.push({
      kind: 'rect',
      x: it.s.sx - hw,
      y: it.s.sy - h + 6,
      w: hw * 2,
      h,
      stroke: 'ink',
      line: 'bold',
    });
  }
  if (!locked) {
    const { x, y, w, h } = LOCK_BUTTON;
    const ready = pick >= 0;
    out.push({ kind: 'rect', x, y, w, h, fill: ready ? 'ink' : 'paper', stroke: 'ink', line: 'bold' });
    out.push({
      kind: 'text',
      x: x + w / 2,
      y: y + h / 2,
      text: '確定',
      font: 'bodyBold',
      color: ready ? 'paper' : 'ink2',
      align: 'center',
      baseline: 'middle',
    });
  }
  return out;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {void}
 */
export function drawDesignate(ctx, state, tunables) {
  drawItems(ctx, designateLayout(state, tunables));
}
