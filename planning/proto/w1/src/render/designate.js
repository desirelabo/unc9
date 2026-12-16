// 指名モードの表示（ゲーム画面の上）：指名した人を囲む枠、「犯人をタップ」の案内、確定ボタン。状態は読むだけで、書き換えない。
import { PERSON_BODY } from '../core/constants.js';
import { paintHalfWidth } from '../core/visibility.js';
import { CANCEL_SECONDS, LOCK_BUTTON, canCancel, inDesignateWindow } from '../core/designate.js';
import { lockCardItems } from './montage.js';
import { projectOnCourse } from './people.js';
import { sizeScaleOf } from './person-look.js';
import { drawItems } from './ui-draw.js';
import { banner, button } from './ui-parts.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */

/**
 * 上の案内帯の文言（確定前・確定後で変わる。確定後は判定までの残り秒）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {number} left 判定までの残り秒
 * @returns {string}
 */
function bannerLabel(state, left) {
  const { pick, locked, lockedAt } = state.player;
  // 確定は「すぐ判定」の早押し：取り消さなければ猶予が過ぎた時点（または時間切れ）で判定が出る
  if (locked)
    return `確定した。あと ${Math.max(1, Math.min(left, Math.ceil(CANCEL_SECONDS - (state.time - lockedAt))))} 秒で判定`;
  return pick >= 0 ? '合っていれば「この人で確定」' : '犯人だと思う人をタップ';
}

/**
 * 指名した人を囲む二重線の枠（指名がなければ空）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {DrawItem[]}
 */
function pickFrameItems(state) {
  const target = state.people.find((p) => p.id === state.player.pick);
  const it = target ? projectOnCourse(state, target.z, target.x) : null;
  if (!target || !it) return [];
  // 人は大きさ（小・中・大）の倍率を足元中心に掛けて描かれる（people.js）ので、枠も同じ倍率で見た目に合わせる。当たり判定（core）は倍率を知らず据え置き
  const zoom = sizeScaleOf(state.seed, target.id);
  const hw = paintHalfWidth(it.s.scale, zoom) + 6;
  const h = PERSON_BODY.height * it.s.scale * zoom + 12;
  const x0 = it.s.sx - hw;
  const y0 = it.s.sy - h + 6;
  // 二重線：黒の太線（内側、位置・大きさは従来どおり）の外に白の細線を 2px 離して重ね、明るい背景でも消えないようにする
  return [
    { kind: 'rect', x: x0 - 2, y: y0 - 2, w: hw * 2 + 4, h: h + 4, stroke: 'paper', line: 'thin' },
    { kind: 'rect', x: x0, y: y0, w: hw * 2, h, stroke: 'ink', line: 'bold' },
  ];
}

/**
 * 下のボタン（確定の猶予中は「取り消す」＝secondary、指名済みの「この人で確定」＝primary、未指名の「この人で確定」＝disabled、猶予後は無し）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {DrawItem[]}
 */
function buttonItems(state) {
  const { pick, locked, lockedAt } = state.player;
  if (locked && !canCancel(state)) return [];
  if (locked) {
    const left = Math.max(1, Math.ceil(CANCEL_SECONDS - (state.time - lockedAt)));
    return button({ ...LOCK_BUTTON, text: `取り消す（あと ${left} 秒）`, tone: 'secondary' });
  }
  return button({ ...LOCK_BUTTON, text: 'この人で確定', tone: pick >= 0 ? 'primary' : 'disabled' });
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
  return [
    ...banner(bannerLabel(state, left)),
    ...pickFrameItems(state),
    ...lockCardItems(state),
    ...buttonItems(state),
  ];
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
