// 【T4 担当】スワイプ・ホイール・タップを Action に変換する。
// 現在は仮実装：ホイールで焦点、クリックで指名（pickPerson の配線を含む）。T4 で本実装に置き換える。
import { pickPerson } from '../core/pick.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @param {() => Readonly<import('../core/types.js').WorldState>} getState
 * @returns {() => void} 解除関数
 */
export function attachGestures(canvas, dispatch, getState) {
  /** @param {WheelEvent} e */
  const onWheel = (e) => dispatch({ type: 'nudgeFocus', delta: e.deltaY > 0 ? -0.3 : 0.3 });
  /** @param {MouseEvent} e */
  const onClick = (e) => {
    const r = canvas.getBoundingClientRect();
    const id = pickPerson(getState(), e.clientX - r.left, e.clientY - r.top);
    if (id !== null) dispatch({ type: 'accuse', personId: id });
  };
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('click', onClick);
  return () => {
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('click', onClick);
  };
}
