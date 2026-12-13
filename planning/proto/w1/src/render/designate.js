// 指名モードの表示（ゲーム画面の上）：指名した人を囲む枠、「犯人をタップ」の案内、確定ボタン。状態は読むだけで、書き換えない。
import { PERSON_BODY } from '../core/constants.js';
import { CANCEL_SECONDS, LOCK_BUTTON, canCancel, inDesignateWindow } from '../core/designate.js';
import { projectOnCourse } from './people.js';
import { drawItems } from './ui-draw.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/**
 * 上の案内帯の文言（確定前・確定後の猶予中・猶予後で変わる）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {number} left 判定までの残り秒
 * @returns {string}
 */
function bannerLabel(state, left) {
  const { pick, locked } = state.player;
  if (locked) return canCancel(state) ? '確定した。間違いなら取り消せる' : `確定した。あと ${left} 秒で判定`;
  return pick >= 0 ? '合っていれば「この人で確定」' : '犯人だと思う人をタップ';
}

/**
 * 案内帯（黒い帯に白い文字）
 * @param {string} label
 * @returns {DrawItem[]}
 */
function bannerItems(label) {
  return [
    { kind: 'rect', x: 40, y: 64, w: 310, h: 40, fill: 'ink' },
    {
      kind: 'text',
      x: 195,
      y: 84,
      text: label,
      font: 'bodyBold',
      color: 'paper',
      align: 'center',
      baseline: 'middle',
    },
  ];
}

/**
 * 指名した人を囲む二重線の枠（指名がなければ空）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {DrawItem[]}
 */
function pickFrameItems(state) {
  const target = state.people.find((p) => p.id === state.player.pick);
  const it = target ? projectOnCourse(state, target.z, target.x) : null;
  if (!it) return [];
  const hw = PERSON_BODY.halfWidth * it.s.scale + 6;
  const h = PERSON_BODY.height * it.s.scale + 12;
  const x0 = it.s.sx - hw;
  const y0 = it.s.sy - h + 6;
  // 二重線：黒の太線（内側、位置・大きさは従来どおり）の外に白の細線を 2px 離して重ね、明るい背景でも消えないようにする
  return [
    { kind: 'rect', x: x0 - 2, y: y0 - 2, w: hw * 2 + 4, h: h + 4, stroke: 'paper', line: 'thin' },
    { kind: 'rect', x: x0, y: y0, w: hw * 2, h, stroke: 'ink', line: 'bold' },
  ];
}

/**
 * 下のボタン（確定の猶予中は「取り消す」、未確定なら「この人で確定」、猶予後は無し）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {DrawItem[]}
 */
function buttonItems(state) {
  const { x, y, w, h } = LOCK_BUTTON;
  const { pick, locked, lockedAt } = state.player;
  if (locked && !canCancel(state)) return [];
  const ready = locked || pick >= 0;
  const text = locked
    ? `取り消す（あと ${Math.max(1, Math.ceil(CANCEL_SECONDS - (state.time - lockedAt)))} 秒）`
    : 'この人で確定';
  return [
    { kind: 'rect', x, y, w, h, fill: ready && !locked ? 'ink' : 'paper', stroke: 'ink', line: 'bold' },
    {
      kind: 'text',
      x: x + w / 2,
      y: y + h / 2,
      text,
      font: 'bodyBold',
      color: ready && !locked ? 'paper' : locked ? 'ink' : 'ink2',
      align: 'center',
      baseline: 'middle',
    },
  ];
}

/**
 * 指名モードの描画リスト（指名モードでなければ空）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {DrawItem[]}
 */
export function designateLayout(state, tunables) {
  if (!inDesignateWindow(state, tunables)) return [];
  const left = Math.max(0, Math.ceil(tunables.roundSeconds - state.time));
  return [...bannerItems(bannerLabel(state, left)), ...pickFrameItems(state), ...buttonItems(state)];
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
