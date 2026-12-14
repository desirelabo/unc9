// 試験用の偽の DOM（ポインター操作）。

/** getBoundingClientRect と setPointerCapture だけを持つ偽の canvas */
export function fakePointerCanvas(rect = { left: 0, top: 0, width: 390, height: 844 }) {
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => rect;
  canvas.setPointerCapture = () => {};
  return canvas;
}

/** @param {string} type @param {number} x @param {number} y */
export const pointer = (type, x, y) =>
  Object.assign(new Event(type), { button: 0, pointerId: 1, clientX: x, clientY: y });
