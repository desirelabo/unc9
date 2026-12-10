// 【T1 担当】ゲームループ。描画の速さに関係なく、状態の更新は 1/60 秒刻みでだけ進む（固定時間ステップ・蓄積方式）。

/** 1 ステップの長さ [s]（1/60 秒） */
export const FIXED_STEP = 1 / 60;
/** 1 フレームで step を呼ぶ回数の上限（タブ復帰時の暴走を防ぐ） */
export const MAX_STEPS_PER_FRAME = 5;
/** 浮動小数点の誤差を吸収する余裕（ステップ数の単位） */
const TOLERANCE = 1e-6;

/**
 * 既定の時計と予約。呼ばれた時点で参照するので、読み込み時にブラウザ API を要求しない
 * @type {{ now: () => number, requestFrame: (cb: () => void) => number, cancelFrame: (id: number) => void }}
 */
const defaults = {
  now: () => performance.now(),
  requestFrame: (cb) => requestAnimationFrame(cb),
  cancelFrame: (id) => cancelAnimationFrame(id),
};

/**
 * @param {{
 *   step: (dt: number) => void,
 *   render: () => void,
 *   now?: () => number,
 *   requestFrame?: (cb: () => void) => number,
 *   cancelFrame?: (id: number) => void,
 * }} handlers
 *   now: 時刻 [ms]（既定 performance.now）。requestFrame: 次フレームの予約（既定 requestAnimationFrame）。
 *   cancelFrame: 予約の取り消し（既定 cancelAnimationFrame）。テストでは偽の時計を渡す。
 * @returns {{ stop: () => void }}
 */
export function startLoop({
  step,
  render,
  now = defaults.now,
  requestFrame = defaults.requestFrame,
  cancelFrame = defaults.cancelFrame,
}) {
  let last = now();
  let acc = 0;
  let running = true;
  let id = 0;

  /**
   * 経過時間を蓄積し、溜まった分だけ step を呼ぶ。上限を超えた分は捨てる（追いつこうとしない）。
   * @param {number} elapsedSec
   */
  const advance = (elapsedSec) => {
    acc += Math.max(0, elapsedSec);
    const due = Math.floor(acc / FIXED_STEP + TOLERANCE);
    const runs = Math.min(due, MAX_STEPS_PER_FRAME);
    for (let i = 0; i < runs; i++) step(FIXED_STEP);
    acc = due > MAX_STEPS_PER_FRAME ? 0 : Math.max(0, acc - due * FIXED_STEP);
  };

  const frame = () => {
    const t = now();
    advance((t - last) / 1000);
    last = t;
    render();
    if (running) id = requestFrame(frame);
  };

  id = requestFrame(frame);
  return {
    stop: () => {
      running = false;
      cancelFrame(id);
    },
  };
}
