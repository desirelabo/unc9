// 【T7 担当】デバッグ用スライダー。コードを書き換えずに調整値を変え、決まった値を書き出す。
// 変更のたびに新しいオブジェクトで onChange を呼ぶ（initial は書き換えない）。
import { clampTunable, formatTunables, TUNABLE_KEYS, TUNABLE_RANGES } from '../core/tunables.js';

/** つまみを出す項目（見抜きの秒数は勝敗に使わないので出さない） */
const SLIDER_KEYS = TUNABLE_KEYS.filter((k) => k !== 'clueSeconds');

/** @typedef {import('../core/types.js').Tunables} Tunables */
/** @typedef {keyof Tunables} TunableKey */

/** 調整値の日本語の名前（パネルの表示用。書き出す文字列の名前は英字のまま）。つまみを出さない項目（clueSeconds）は名前を持たない */
/** @type {Readonly<Partial<Record<TunableKey, string>>>} */
const LABELS = Object.freeze({
  crowdCount: '人の数',
  itemGoal: '速くなるのに必要な本物の数',
  printStride: '犯人の跡の歩幅（m）',
  blurStrength: 'ぼかしの強さ',
  roundSeconds: '1 回の時間（秒）',
  designateSeconds: '指名の時間（残り秒。0＝指名なし）',
  stepLimit: '踏んでよい回数',
  culpritSway: '犯人の左右の揺れ',
  crowdWidth: '群衆の横の広がり',
  curviness: '道の曲がり具合',
  crowdWander: '群衆のふらつき',
  bodyChaos: '人の体の乱れ',
  peopleFps: '人の動きのコマ数',
  itemSpin: '物の回転（1 周の秒）',
  crowdNear: '手前を歩く遅い人の割合',
  crossRate: '横断する人の出現（人/秒）',
});

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Partial<HTMLElementTagNameMap[K]>} props
 * @returns {HTMLElementTagNameMap[K]}
 */
function el(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

/**
 * 1項目分のスライダー行を作る。範囲と刻みは TUNABLE_RANGES から取る。
 * @param {TunableKey} key
 * @param {number} value
 */
function makeSliderRow(key, value) {
  const { min, max, step } = TUNABLE_RANGES[key];
  const input = el('input', {
    type: 'range',
    min: String(min),
    max: String(max),
    step: String(step),
    value: String(value),
  });
  const label = el('span', { textContent: String(value) });
  const row = el('label', {});
  row.append(el('span', { textContent: LABELS[key] ?? key, title: key }), input, label);
  return { row, input, label };
}

/**
 * 調整パネルを container に作り、解除関数を返す。
 * @param {HTMLElement} container
 * @param {Tunables} initial
 * @param {(t: Tunables) => void} onChange
 * @returns {() => void} 解除関数（作った要素とイベントを取り除く）
 */
export function createDebugPanel(container, initial, onChange) {
  let current = { ...initial };
  /** @type {Record<string, { input: HTMLInputElement, label: HTMLElement }>} */
  const rows = {};
  /** @type {(() => void)[]} */
  const cleanups = [];
  const root = el('div', { className: 'debug-panel' });

  /** @type {(node: EventTarget, type: string, fn: () => void) => void} */
  const listen = (node, type, fn) => {
    node.addEventListener(type, fn);
    cleanups.push(() => node.removeEventListener(type, fn));
  };

  /** 表示（各値と書き出し文字列）を現在の値に合わせる。 */
  function refresh() {
    for (const key of SLIDER_KEYS) rows[key].label.textContent = String(current[key]);
    out.value = formatTunables(current);
  }

  /** @param {Tunables} next */
  function commit(next) {
    current = next;
    refresh();
    onChange(current);
  }

  for (const key of SLIDER_KEYS) {
    const { row, input, label } = makeSliderRow(key, initial[key]);
    rows[key] = { input, label };
    listen(input, 'input', () => commit({ ...current, [key]: clampTunable(key, Number(input.value)) }));
    root.append(row);
  }

  const out = el('input', { readOnly: true, value: '' });
  const copy = el('button', { type: 'button', textContent: 'URLをコピー' });
  const reset = el('button', { type: 'button', textContent: '既定値に戻す' });
  root.append(out, copy, reset);

  listen(copy, 'click', () => {
    const url = new URL(location.href);
    url.searchParams.set('t', formatTunables(current));
    // 非対応・拒否などの失敗では例外を出さない
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(url.toString()))
      .catch(() => {});
  });

  listen(reset, 'click', () => {
    for (const key of SLIDER_KEYS) rows[key].input.value = String(initial[key]);
    commit({ ...initial });
  });

  container.appendChild(root);
  refresh();
  cleanups.push(() => root.remove());
  return () => cleanups.forEach((fn) => fn());
}
