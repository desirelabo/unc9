// 【T4 担当・T65 で領域の分け方を追加】スワイプ・ホイール・タップを Action に変換する。
// 状態は getState() で読むだけ。変えるのは dispatch で Action を渡すことだけ（core が反映する）。
import { SCREEN } from '../core/constants.js';
import {
  attachFootKeys,
  axisOf,
  footDragAction,
  leverDragAction,
  releaseFoot,
  leverScaled,
  startPress,
} from './press.js';

/** これより動いて離したらタップではなくスワイプ */
const TAP_PX = 10;
/** ホイールが行単位（Firefox など）のときの 1 行の px */
const LINE_PX = 16;

/** classifyDrag で、よけ（left/right）とみなす横の移動量 [px] */
const SIDESTEP_PX = 30;
/** 横に動かすとき、画面（390×844 の座標）で何 px 動かせば 1m 動くか。よけられる範囲の端から端（4.9m）が約 340px */
export const DRAG_PX_PER_M = 70;
/** 矢印キー ↑↓ 1 回で動かす縦の量 [px]（スワイプの 40px と同じ扱い） */
const KEY_DRAG_PX = 40;

/**
 * 縦に dyPx 動かしたときの speedTo の Action。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {number} dyPx
 * @returns {import('../core/types.js').Action}
 */
function leverAction(state, dyPx) {
  return { type: 'speedTo', level: leverScaled(state.player.speedLevel, dyPx) };
}

/**
 * 押してから離すまでの動き（dx, dy）の分類。DOM は使わない。'focus' は縦の動き（名前は焦点時代の名残。縦は領域で足の前後かレバーになる）。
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
 * 画面が縮小されている（CSS の transform）ときに、押した位置を 390×844 の画面の座標に直す。
 * 縮小率は rect の幅と SCREEN.width の比で決める（縦横比は保たれている前提）。
 * @param {number} clientX 押した位置（ビューポートの座標）
 * @param {number} clientY
 * @param {{ left: number, top: number, width: number }} rect 要素の getBoundingClientRect() の値（縮小後の大きさ）
 * @returns {{ sx: number, sy: number }}
 */
export function toScreenPoint(clientX, clientY, rect) {
  const k = rect.width > 0 ? SCREEN.width / rect.width : 1;
  return { sx: (clientX - rect.left) * k, sy: (clientY - rect.top) * k };
}

/**
 * 矢印キーを Action に変える。← → は押している間の向き（steer）、↑ ↓ は速さレバー。
 * 向きは最後に押した横キーが決め、離して今の向きのキーなら、もう一方が押されていればその向き、なければ 0。ぼけたら 0。
 * @param {EventTarget} target
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @param {() => Readonly<import('../core/types.js').WorldState>} getState
 * @returns {() => void} 解除関数
 */
export function attachKeys(target, dispatch, getState) {
  /** 横キーの向き（左 -1、右 1）・縦の動き [px]（上は負） */
  const sides = /** @type {Record<string, -1 | 1>} */ ({ ArrowLeft: -1, ArrowRight: 1 });
  /** @type {Record<string, number>} */
  const verticals = { ArrowUp: -KEY_DRAG_PX, ArrowDown: KEY_DRAG_PX };
  /** 押している横キーと、いま送っている向き */
  const held = new Set();
  let dir = 0;
  /** @param {-1 | 0 | 1} d */
  const steer = (d) => {
    dir = d;
    dispatch({ type: 'steer', dir: d });
  };
  /** @param {Event} e */
  const onDown = (e) => {
    const { key, repeat } = /** @type {KeyboardEvent} */ (e);
    if (verticals[key] !== undefined) return dispatch(leverAction(getState(), verticals[key]));
    if (sides[key] === undefined || repeat) return;
    held.add(key);
    steer(sides[key]);
  };
  /** @param {Event} e */
  const onUp = (e) => {
    const { key } = /** @type {KeyboardEvent} */ (e);
    if (sides[key] === undefined) return;
    held.delete(key);
    if (sides[key] === dir) steer([...held].map((k) => sides[k]).at(0) ?? 0);
  };
  const onBlur = () => {
    held.clear();
    steer(0);
  };
  const handlers = { keydown: onDown, keyup: onUp, blur: onBlur };
  for (const [type, fn] of Object.entries(handlers)) target.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of Object.entries(handlers)) target.removeEventListener(type, fn);
  };
}

/**
 * スワイプ・タップを Action に変える。横に動かしている間は、指の動いた量だけ立ち位置が追従する（moveTo）。
 * 縦は押し始めの領域で決まる：ゲーム画面（上 3/4）なら足の前後（footTo）、操作域（下 1/4）なら速さレバー（speedTo）。
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @param {() => Readonly<import('../core/types.js').WorldState>} getState
 * @returns {() => void} 解除関数
 */
export function attachGestures(canvas, dispatch, getState) {
  /** 押している間の指（主ポインタ 1 本だけ扱う） @type {import('./press.js').Press | null} */
  let press = null;
  /** @param {WheelEvent} e */
  const onWheel = (e) => {
    const px = e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaY;
    if (px !== 0) dispatch(leverAction(getState(), px));
  };

  /** @param {PointerEvent} e */
  const onDown = (e) => {
    if (press || e.button !== 0) return;
    const at = toScreenPoint(e.clientX, e.clientY, canvas.getBoundingClientRect());
    press = startPress(e, at, getState());
    canvas.setPointerCapture(e.pointerId);
  };

  /** @param {PointerEvent} e */
  const onMove = (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.moved && Math.hypot(e.clientX - press.downX, e.clientY - press.downY) < TAP_PX) return;
    press.moved = true;
    const dx = e.clientX - press.downX;
    const dy = e.clientY - press.downY;
    // 軸は最初に動いた向きで固定する（途中で横と縦を行き来しても切り替えない）
    if (press.axis === null) press.axis = axisOf(dx, dy, press.region);
    if (press.axis === 'side') return sideMove(press, e, canvas, dispatch);
    const { sy } = toScreenPoint(e.clientX, e.clientY, canvas.getBoundingClientRect());
    dispatch(press.region === 'game' ? footDragAction(press, sy) : leverDragAction(press, sy));
  };

  /** @param {PointerEvent} e */
  const onUp = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    releaseFoot(p, dispatch);
    // スワイプは動いている間に反映済み。タップだけ、結果画面ならもう一度（プレイ中のタップは、指名モードで人・確定ボタンを選ぶ tapAt）
    if (p.moved) return;
    if (getState().phase === 'result') dispatch({ type: 'restart' });
    else dispatch({ type: 'tapAt', sx: p.sx, sy: p.sy });
  };

  /** @param {PointerEvent} e */
  const onCancel = (e) => {
    if (!press || e.pointerId !== press.id) return;
    releaseFoot(press, dispatch);
    press = null;
  };

  const detachKeys = attachKeys(window, dispatch, getState);
  const detachFoot = attachFootKeys(window, dispatch);
  const detachBlock = blockTouchDefaults(canvas);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  return () => {
    detachKeys();
    detachFoot();
    detachBlock();
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
  };
}

/**
 * iPhone で、連打や長押しが文字の選択・虫めがね・メニューにならないようにする（選択が始まると pointercancel で操作が切れる）。
 * touch-action と CSS の user-select だけでは止まらないため、touchstart の既定の動作を止める。ポインタの出来事はそのまま届く。
 * @param {EventTarget} canvas
 * @returns {() => void} 解除関数
 */
function blockTouchDefaults(canvas) {
  const types = ['touchstart', 'contextmenu'];
  /** @param {Event} e */
  const stop = (e) => e.preventDefault();
  for (const type of types) canvas.addEventListener(type, stop, { passive: false });
  return () => types.forEach((type) => canvas.removeEventListener(type, stop));
}

/**
 * よけの軸のあいだの動き。指が動いた量だけ、押したときの目標位置から横へずらす（範囲の外は core が収める）。
 * @param {import('./press.js').Press} p
 * @param {PointerEvent} e
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 */
function sideMove(p, e, canvas, dispatch) {
  const { sx } = toScreenPoint(e.clientX, e.clientY, canvas.getBoundingClientRect());
  dispatch({ type: 'moveTo', x: p.startX + (sx - p.sx) / DRAG_PX_PER_M });
}
