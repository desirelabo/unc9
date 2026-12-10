// 【T4 担当】スワイプ・ホイール・タップを Action に変換する。
// 状態は getState() で読むだけ。変えるのは dispatch で Action を渡すことだけ（core が反映する）。
import { pickPerson } from '../core/pick.js';

/** 上下に 40px 動かすと焦点が 1m 動く */
const PX_PER_METER = 40;
/** これより動いて離したらタップではなくスワイプ */
const TAP_PX = 10;
/** ホイールが行単位（Firefox など）のときの 1 行の px */
const LINE_PX = 16;

/** よけたとみなす横の移動量 [px] */
const SIDESTEP_PX = 30;
/** 矢印キー ↑↓ 1 回の焦点の動き [m] */
const KEY_FOCUS_STEP = 0.5;

/**
 * 押してから離すまでの動き（dx, dy）の分類。DOM は使わない。
 * @param {number} dx
 * @param {number} dy
 * @returns {'focus' | 'left' | 'right' | 'tap'}
 */
export function classifyDrag(dx, dy) {
  if (Math.hypot(dx, dy) < TAP_PX) return 'tap';
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= SIDESTEP_PX) return dx > 0 ? 'right' : 'left';
  return 'focus';
}

/**
 * 矢印キーを Action に変える。← → でよける、↑ ↓ で焦点。
 * @param {EventTarget} target
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @returns {() => void} 解除関数
 */
export function attachKeys(target, dispatch) {
  /** @type {Record<string, import('../core/types.js').Action>} */
  const keys = {
    ArrowLeft: { type: 'sidestep', dir: -1 },
    ArrowRight: { type: 'sidestep', dir: 1 },
    ArrowUp: { type: 'nudgeFocus', delta: KEY_FOCUS_STEP },
    ArrowDown: { type: 'nudgeFocus', delta: -KEY_FOCUS_STEP },
  };
  /** @param {Event} e */
  const onKey = (e) => {
    const a = keys[/** @type {KeyboardEvent} */ (e).key];
    if (a) dispatch(a);
  };
  target.addEventListener('keydown', onKey);
  return () => target.removeEventListener('keydown', onKey);
}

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
    if (classifyDrag(e.clientX - press.downX, e.clientY - press.downY) !== 'focus') return;
    if (dy !== 0) dispatch({ type: 'nudgeFocus', delta: -dy / PX_PER_METER });
  };

  /** @param {PointerEvent} e */
  const onUp = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    const kind = classifyDrag(e.clientX - p.downX, e.clientY - p.downY);
    if (kind === 'left' || kind === 'right')
      return dispatch({ type: 'sidestep', dir: kind === 'right' ? 1 : -1 });
    if (p.moved || kind !== 'tap') return;
    const state = getState();
    if (state.phase === 'result') return dispatch({ type: 'restart' }); // 結果画面ではタップでもう一度
    const id = pickPerson(state, p.sx, p.sy);
    if (id !== null) dispatch({ type: 'accuse', personId: id });
  };

  /** @param {PointerEvent} e */
  const onCancel = (e) => {
    if (press && e.pointerId === press.id) press = null;
  };

  const detachKeys = attachKeys(window, dispatch);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  return () => {
    detachKeys();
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
