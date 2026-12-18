// 【T65 担当】押しの扱いのうち、領域（ゲーム画面／操作域）・足の前後・速さレバーの計算と W/S キー。DOM の出来事は受け取らず、数値と Action だけを扱う。
import { BRAKE, FOOT, THUMB_ZONE_TOP } from '../core/constants.js';
import { clamp } from '../core/math.js';

/** 操作域で、よけ（横）とみなす横÷縦の比 */
const CONTROL_SIDE_RATIO = 2;
/** ゲーム画面の縦ドラッグで足が動く速さ：300px で 1m（75px で 0.25m） */
export const FOOT_DRAG_PX_PER_M = 300;

/**
 * 押し始めの y（キャンバスの論理座標）から、押している間の領域を決める。上 3/4 はゲーム画面、下 1/4 は操作域。
 * @param {number} sy
 * @returns {'game' | 'control'}
 */
function regionOf(sy) {
  return sy < THUMB_ZONE_TOP ? 'game' : 'control';
}

/**
 * 縦に dyPx 動かしたあとの速さレバー（BRAKE.min〜1）。上へ動かすと速く、下へ動かすと遅くなる。
 * @param {number} level 今のレバー
 * @param {number} dyPx 縦の動き [px]（下が正）
 * @returns {number}
 */
export function leverScaled(level, dyPx) {
  const span = 1 - BRAKE.min;
  return BRAKE.min + clamp((level - BRAKE.min) / span - dyPx / BRAKE.fullPx, 0, 1) * span;
}

/** ここまで下へなぞれば必ず下限になる y（HUD の目盛りの下端）。これより下はホームバーに近く、なぞりにくい */
const LEVER_BOTTOM = THUMB_ZONE_TOP + 168;
/** 目盛りの下端の近くを押したときに、下限までなぞる最短の距離 [px]（短すぎて急に止まらないように） */
const LEVER_MIN_PX = 48;

/**
 * 押した点（from）から y までなぞったときの速さレバー。
 * 上へは目盛りと同じ距離で動く。下へは、残りの距離が足りないときだけ効きを強め、どこを押しても下限まで下げられる。
 * @param {{ y: number, level: number }} from 基準の点（論理座標）とそのときのレバー
 * @param {number} y 今の y（論理座標）
 * @returns {number}
 */
function leverAfterDrag(from, y) {
  const dy = y - from.y;
  const needPx = ((from.level - BRAKE.min) / (1 - BRAKE.min)) * BRAKE.fullPx;
  const roomPx = Math.max(LEVER_BOTTOM - from.y, LEVER_MIN_PX);
  const gain = dy > 0 ? Math.max(1, needPx / roomPx) : 1;
  return leverScaled(from.level, dy * gain);
}

/**
 * 操作域の縦の軸の Action（速さレバー）。端まで来たら基準を今の点に置き直し、折り返しがすぐ効くようにする。
 * @param {Press} p
 * @param {number} sy 今の y（論理座標）
 * @returns {import('../core/types.js').Action}
 */
export function leverDragAction(p, sy) {
  const level = leverAfterDrag(p.leverFrom, sy);
  if (level <= BRAKE.min || level >= 1) p.leverFrom = { y: sy, level };
  return { type: 'speedTo', level };
}

/**
 * 押し始めの足の位置に、押し始めの y と今の y の差を足す（上へ動かすと前へ）。範囲（±FOOT.range）は core が収める。
 * @param {number} startOffset 押し始めの footTarget [m]
 * @param {number} startY 押し始めの y（論理座標）
 * @param {number} y 今の y（論理座標）
 * @returns {number} footTo に渡す offset [m]
 */
function footOffsetAfterDrag(startOffset, startY, y) {
  return startOffset + (startY - y) / FOOT_DRAG_PX_PER_M;
}

/**
 * @typedef {object} Press  押している間の記録（downX・downY は CSS px、sx・sy は 390×844 の座標）
 * @property {number} id @property {number} downX @property {number} downY
 * @property {{ y: number, level: number }} leverFrom 速さレバーの基準の点（論理座標の y）と、そのときのレバー
 * @property {boolean} moved タップの距離を超えて動いたか @property {'side' | 'focus' | null} axis 最初に動いた向きの軸（'focus' は縦。名前は焦点時代の名残）
 * @property {number} startX 押したときの目標の横位置 [m] @property {number} sx @property {number} sy
 * @property {'game' | 'control'} region 押し始めの領域（指を離すまで変えない）
 * @property {number} footStart 押したときの足の前後の行き先 [m] @property {boolean} footed 足の前後を動かしたか（離したとき 0 へ戻す）
 */

/**
 * 最初に動いた向きで、指を離すまでの軸を決める。横が大きければよけ（side）、縦が大きければ縦（領域で意味が変わる）。
 * 操作域では親指の弧で横にずれやすいので、横が縦の CONTROL_SIDE_RATIO 倍を超えたときだけよけとみなす。
 * @param {number} dx
 * @param {number} dy
 * @param {'game' | 'control'} region
 * @returns {'side' | 'focus'}
 */
export function axisOf(dx, dy, region) {
  const ratio = region === 'control' ? CONTROL_SIDE_RATIO : 1;
  return Math.abs(dx) > Math.abs(dy) * ratio ? 'side' : 'focus';
}

/**
 * 押した時点の記録を作る。領域（縦の意味）と、足の前後の押し始めをここで決め、指を離すまで変えない。
 * @param {PointerEvent} e
 * @param {{ sx: number, sy: number }} at 押した位置（390×844 の座標）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {Press}
 */
export function startPress(e, at, state) {
  return {
    id: e.pointerId,
    startX: state.player.targetX,
    downX: e.clientX,
    downY: e.clientY,
    leverFrom: { y: at.sy, level: state.player.speedLevel },
    moved: false,
    axis: null,
    sx: at.sx,
    sy: at.sy,
    region: regionOf(at.sy),
    footStart: state.player.footTarget ?? 0,
    footed: false,
  };
}

/**
 * ゲーム画面の縦の軸の Action（足の前後）。押し始めの足の位置に、指の動いた量を足す。動かしたことを p.footed に記録する。
 * @param {Press} p
 * @param {number} sy 今の y（論理座標）
 * @returns {import('../core/types.js').Action}
 */
export function footDragAction(p, sy) {
  p.footed = true;
  return { type: 'footTo', offset: footOffsetAfterDrag(p.footStart, p.sy, sy) };
}

/**
 * 指を離した（キャンセルした）とき。足の前後を動かしていたなら基準（0）へ戻す。
 * @param {Press} p
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 */
export function releaseFoot(p, dispatch) {
  if (p.footed) dispatch({ type: 'footTo', offset: 0 });
}

/** W・S キーが指す足の前後（前が正） */
const FOOT_KEYS = new Map([
  ['w', FOOT.range],
  ['W', FOOT.range],
  ['s', -FOOT.range],
  ['S', -FOOT.range],
]);

/**
 * W（前）・S（後ろ）を押している間、足を FOOT.range まで動かす。離すと基準（0）へ戻す。長押しの繰り返しは無視する。
 * ウィンドウがぼけたら（blur）押している扱いを解いて 0 にする（キーの離しを取り逃がしても足が動いたままにならない）。
 * @param {EventTarget} target
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @returns {() => void} 解除関数
 */
export function attachFootKeys(target, dispatch) {
  /** @param {Event} e */
  const onDown = (e) => {
    const { key, repeat } = /** @type {KeyboardEvent} */ (e);
    const offset = FOOT_KEYS.get(key);
    if (offset === undefined || repeat) return;
    dispatch({ type: 'footTo', offset });
  };
  /** @param {Event} e */
  const onUp = (e) => {
    const { key } = /** @type {KeyboardEvent} */ (e);
    if (FOOT_KEYS.has(key)) dispatch({ type: 'footTo', offset: 0 });
  };
  const onBlur = () => dispatch({ type: 'footTo', offset: 0 });
  const handlers = { keydown: onDown, keyup: onUp, blur: onBlur };
  for (const [type, fn] of Object.entries(handlers)) target.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of Object.entries(handlers)) target.removeEventListener(type, fn);
  };
}
