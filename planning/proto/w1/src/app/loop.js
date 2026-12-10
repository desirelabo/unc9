// 【T1 担当】ゲームループ。現在は可変時間の簡易版（T1 で固定時間ステップにする）。

/**
 * @param {{ step: (dt: number) => void, render: () => void }} handlers
 * @returns {{ stop: () => void }}
 */
export function startLoop({ step, render }) {
  let last = performance.now();
  let id = 0;
  /** @param {number} now */
  const frame = (now) => {
    step(Math.min(0.1, (now - last) / 1000));
    last = now;
    render();
    id = requestAnimationFrame(frame);
  };
  id = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(id) };
}
