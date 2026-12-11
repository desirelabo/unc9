// 【T4 担当】スワイプ・ホイール・タップを Action に変換する。
// 状態は getState() で読むだけ。変えるのは dispatch で Action を渡すことだけ（core が反映する）。
import { FOCUS, SCREEN } from '../core/constants.js';

/** 縦に 140px 動かすと焦点距離が e 倍（約 2.7 倍）になる。全範囲 0.8〜12m が約 380px に収まる */
const PX_PER_EFOLD = 140;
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
 * 縦に dyPx 動かしたあとの焦点距離 [m]。距離の対数に比例して動くので、近くは細かく、遠くは大きく動く。
 * （ディオプター比例だと 4m→12m がわずか 27px で、遠くの操作が効きすぎたため対数にした）
 * 上へ動かす（dyPx が負）と遠くなり、下へ動かすと近くなる。
 * @param {number} focus 今の焦点距離 [m]
 * @param {number} dyPx 縦の動き [px]（下が正）
 * @returns {number} 新しい焦点距離 [m]（FOCUS の範囲内）
 */
export function focusAfterDrag(focus, dyPx) {
  const next = focus * Math.exp(-dyPx / PX_PER_EFOLD);
  return Math.min(FOCUS.max, Math.max(FOCUS.min, next));
}

/**
 * 縦に dyPx 動かしたときの setFocus の Action。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {number} dyPx
 * @returns {import('../core/types.js').Action}
 */
function focusAction(state, dyPx) {
  return { type: 'setFocus', focus: focusAfterDrag(state.player.focus, dyPx) };
}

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
 * 最初に動いた向きで、指を離すまでの軸を決める。横が大きければよけ（side）、縦が大きければ焦点（focus）。
 * @param {number} dx
 * @param {number} dy
 * @returns {'side' | 'focus'}
 */
function axisOf(dx, dy) {
  return Math.abs(dx) > Math.abs(dy) ? 'side' : 'focus';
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
 * 矢印キーを Action に変える。← → でよける、↑ ↓ で焦点（スワイプと同じ式）。
 * @param {EventTarget} target
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @param {() => Readonly<import('../core/types.js').WorldState>} getState
 * @returns {() => void} 解除関数
 */
export function attachKeys(target, dispatch, getState) {
  /** @type {Record<string, import('../core/types.js').Action>} */
  const sides = {
    ArrowLeft: { type: 'sidestep', dir: -1 },
    ArrowRight: { type: 'sidestep', dir: 1 },
  };
  /** 縦の動き [px]（上は負） */
  /** @type {Record<string, number>} */
  const verticals = { ArrowUp: -KEY_DRAG_PX, ArrowDown: KEY_DRAG_PX };
  /** @param {Event} e */
  const onKey = (e) => {
    const key = /** @type {KeyboardEvent} */ (e).key;
    if (sides[key]) return dispatch(sides[key]);
    if (verticals[key] !== undefined) dispatch(focusAction(getState(), verticals[key]));
  };
  target.addEventListener('keydown', onKey);
  return () => target.removeEventListener('keydown', onKey);
}

/**
 * スワイプ・タップを Action に変える。横に動かしている間は、指の動いた量だけ立ち位置が追従する（moveTo）。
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
    if (px !== 0) dispatch(focusAction(getState(), px));
  };

  /** @param {PointerEvent} e */
  const onDown = (e) => {
    if (press || e.button !== 0) return;
    const { sx, sy } = toScreenPoint(e.clientX, e.clientY, canvas.getBoundingClientRect());
    press = {
      id: e.pointerId,
      startX: getState().player.targetX,
      downX: e.clientX,
      downY: e.clientY,
      lastY: e.clientY,
      moved: false,
      axis: null,
      sx,
      sy,
    };
    canvas.setPointerCapture(e.pointerId);
  };

  /** @param {PointerEvent} e */
  const onMove = (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.moved && distanceFromDown(press, e) < TAP_PX) return;
    press.moved = true;
    const dx = e.clientX - press.downX;
    const dy = e.clientY - press.downY;
    // 軸は最初に動いた向きで固定する（途中で横と縦を行き来しても切り替えない）
    if (press.axis === null) press.axis = axisOf(dx, dy);
    if (press.axis === 'side') return sideMove(press, e, canvas, dispatch);
    const stepY = e.clientY - press.lastY;
    press.lastY = e.clientY;
    if (stepY !== 0) dispatch(focusAction(getState(), stepY));
  };

  /** @param {PointerEvent} e */
  const onUp = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    // スワイプ（よけ・焦点）は動いている間に反映済み。離したときに出すのはタップだけ
    if (p.moved) return;
    // 指名の操作はない（制限時間までよけ続けると自動で犯人に追いつく）。結果画面ではタップでもう一度
    if (getState().phase === 'result') dispatch({ type: 'restart' });
  };

  /** @param {PointerEvent} e */
  const onCancel = (e) => {
    if (press && e.pointerId === press.id) press = null;
  };

  const detachKeys = attachKeys(window, dispatch, getState);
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
 * @property {'side' | 'focus' | null} axis  最初に動いた向きで決まる軸（まだ動いていなければ null）
 * @property {number} startX   押したときの目標の横位置 [m]（横の追従はここから指の動いた量だけずらす）
 * @property {number} sx      押した位置（390×844 の画面の座標に直したもの）
 * @property {number} sy
 */

/**
 * @param {Press} p
 * @param {PointerEvent} e
 */
function distanceFromDown(p, e) {
  return Math.hypot(e.clientX - p.downX, e.clientY - p.downY);
}

/**
 * よけの軸のあいだの動き。指が動いた量（画面の座標）だけ、押したときの目標位置から横へずらす（moveTo）。
 * 範囲の外は core が端に収める。
 * @param {Press} p
 * @param {PointerEvent} e
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 */
function sideMove(p, e, canvas, dispatch) {
  const { sx } = toScreenPoint(e.clientX, e.clientY, canvas.getBoundingClientRect());
  dispatch({ type: 'moveTo', x: p.startX + (sx - p.sx) / DRAG_PX_PER_M });
}
