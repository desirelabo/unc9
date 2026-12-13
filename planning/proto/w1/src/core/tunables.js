// 調整値（Tunables）の範囲と、文字列との相互変換。指揮役だけが変更する。
// 文字列の形：`crowdCount:10,printStride:0.65,...`（URL の ?t= と自動調整の出力で共通）
import { DEFAULT_TUNABLES } from './constants.js';

/**
 * 各項目の範囲と刻み。デバッグ用スライダーと自動調整（tools/tune.mjs）が共通で使う。
 * @type {Readonly<Record<keyof import('./types.js').Tunables, { min: number, max: number, step: number }>>}
 */
export const TUNABLE_RANGES = Object.freeze({
  crowdCount: { min: 3, max: 30, step: 1 },
  itemGoal: { min: 0, max: 10, step: 1 },
  printStride: { min: 0.3, max: 4, step: 0.05 },
  blurStrength: { min: 0, max: 16, step: 0.5 },
  roundSeconds: { min: 20, max: 240, step: 5 },
  designateSeconds: { min: 0, max: 60, step: 5 }, // 0＝指名なし（従来：見抜いたら即クリア）
  stepLimit: { min: 1, max: 10, step: 1 },
  culpritSway: { min: 0, max: 3, step: 0.05 }, // ラウンドが進むと増える（ramp.js）ので広めに
  crowdWidth: { min: 0.8, max: 5, step: 0.1 },
  clueSeconds: { min: 2, max: 40, step: 1 }, // ラウンドが進むと増える（ramp.js の上限 34）
  curviness: { min: 0, max: 1, step: 0.1 },
  crowdWander: { min: 0, max: 1.5, step: 0.05 },
  bodyChaos: { min: 0, max: 1.5, step: 0.05 },
  peopleFps: { min: 0, max: 30, step: 1 },
  itemSpin: { min: 0, max: 12, step: 0.5 },
  crowdNear: { min: 0, max: 1, step: 0.05 },
  crossRate: { min: 0, max: 0.3, step: 0.01 },
});

/** @type {(keyof import('./types.js').Tunables)[]} */
export const TUNABLE_KEYS = /** @type {any} */ (Object.keys(TUNABLE_RANGES));

/**
 * 範囲内に収め、刻みに丸める。
 * @param {keyof import('./types.js').Tunables} key
 * @param {number} value
 */
export function clampTunable(key, value) {
  const { min, max, step } = TUNABLE_RANGES[key];
  const snapped = Math.round((value - min) / step) * step + min;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(4));
}

/**
 * @param {import('./types.js').Tunables} t
 * @returns {string}
 */
export function formatTunables(t) {
  return TUNABLE_KEYS.map((k) => `${k}:${t[k]}`).join(',');
}

/**
 * 不正な項目は無視して base の値を使う。範囲外は範囲内に収める。
 * @param {string | null | undefined} text
 * @param {import('./types.js').Tunables} [base]
 * @returns {import('./types.js').Tunables}
 */
export function parseTunables(text, base = DEFAULT_TUNABLES) {
  const out = { ...base };
  for (const pair of (text ?? '').split(',')) {
    const [key, raw] = pair.split(':');
    const value = Number(raw);
    if (key in TUNABLE_RANGES && raw !== undefined && Number.isFinite(value)) {
      out[/** @type {keyof import('./types.js').Tunables} */ (key)] = clampTunable(
        /** @type {any} */ (key),
        value,
      );
    }
  }
  return out;
}
