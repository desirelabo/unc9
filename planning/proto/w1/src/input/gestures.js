// 【T4 担当】スワイプ・ホイール・タップを Action に変換する。
// 状態は getState() で読むだけ。変えるのは dispatch で Action を渡すことだけ（core が反映する）。
import { pickPerson } from '../core/pick.js';

/** 上下に 40px 動かすと焦点が 1m 動く */
const PX_PER_METER = 40;
/** これより動いて離したらタップではなくスワイプ */
const TAP_PX = 10;
/** ホイールが行単位（Firefox など）のときの 1 行の px */
const LINE_PX = 16;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @param {() => Readonly<import('../core/types.js').WorldState>} getState
 * @returns {() => void} 解除関数
 */
export function attachGestures(canvas, dispatch, getState) {
  /** 押している間の指（主ポインタ 1 本だけ扱う） @type {Press | null} */
  let press = null;

  /** @param {WheelEvent} e */
  const onWheel = (e) => {
    const px = e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaY;
    if (px !== 0) dispatch({ type: 'nudgeFocus', delta: -px / PX_PER_METER });
  };

  /** @param {PointerEvent} e */
  const onDown = (e) => {
    if (press || e.button !== 0) return;
    const r = canvas.getBoundingClientRect();
    press = {
      id: e.pointerId,
      downX: e.clientX,
      downY: e.clientY,
      lastY: e.clientY,
      moved: false,
      sx: e.clientX - r.left,
      sy: e.clientY - r.top,
    };
    canvas.setPointerCapture(e.pointerId);
  };

  /** @param {PointerEvent} e */
  const onMove = (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.moved && distanceFromDown(press, e) < TAP_PX) return;
    press.moved = true;
    const dy = e.clientY - press.lastY;
    press.lastY = e.clientY;
    if (dy !== 0) dispatch({ type: 'nudgeFocus', delta: -dy / PX_PER_METER });
  };

  /** @param {PointerEvent} e */
  const onUp = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (p.moved || distanceFromDown(p, e) >= TAP_PX) return;
    const state = getState();
    if (state.phase === 'result') return dispatch({ type: 'restart' }); // 結果画面ではタップでもう一度
    const id = pickPerson(state, p.sx, p.sy);
    if (id !== null) dispatch({ type: 'accuse', personId: id });
  };

  /** @param {PointerEvent} e */
  const onCancel = (e) => {
    if (press && e.pointerId === press.id) press = null;
  };

  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  return () => {
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
  };
}

/**
 * @typedef {object} Press  押している間の記録
 * @property {number} id       pointerId
 * @property {number} downX    押した位置（画面の CSS px）
 * @property {number} downY
 * @property {number} lastY   直前に焦点へ反映した y
 * @property {boolean} moved  タップの距離を超えて動いたか
 * @property {number} sx      押した位置（canvas 内の座標）
 * @property {number} sy
 */

/**
 * @param {Press} p
 * @param {PointerEvent} e
 */
function distanceFromDown(p, e) {
  return Math.hypot(e.clientX - p.downX, e.clientY - p.downY);
}
