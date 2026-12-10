// 【T4 担当】スワイプ・ホイール・タップを Action に変換する。現在はホイールで焦点を動かすだけの仮実装。

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(a: import('../core/types.js').Action) => void} dispatch
 * @returns {() => void} 解除関数
 */
export function attachGestures(canvas, dispatch) {
  /** @param {WheelEvent} e */
  const onWheel = (e) => dispatch({ type: 'nudgeFocus', delta: e.deltaY > 0 ? -0.3 : 0.3 });
  canvas.addEventListener('wheel', onWheel, { passive: true });
  return () => canvas.removeEventListener('wheel', onWheel);
}
