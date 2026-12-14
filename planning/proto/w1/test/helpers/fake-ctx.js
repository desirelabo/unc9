// 試験用の偽の 2D ctx。描画系の試験が共有する（本体の import はしない）。

const noop = () => {};

/** ctx が持つ描画の状態（代入するだけの値）の初期値 */
const STYLE = {
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  font: '',
  textAlign: '',
  textBaseline: '',
  globalAlpha: 1,
};

/** 何もしないで済ませる描画命令（上書きしなければ呼ばれても無視する） */
const NOOP_METHODS = [
  'save',
  'restore',
  'beginPath',
  'closePath',
  'moveTo',
  'lineTo',
  'arc',
  'translate',
  'scale',
  'quadraticCurveTo',
  'fill',
  'stroke',
  'strokeRect',
  'fillRect',
  'fillText',
];

/**
 * 明示したメソッドだけを持つ偽の ctx。状態の初期値と何もしない命令を持ち、
 * overrides(ctx) が返すメソッドで差し替える（ctx.font などを読む記録用）。
 * @param {(ctx: any) => Record<string, any>} [overrides]
 */
export function plainCtx(overrides = () => ({})) {
  const ctx = { ...STYLE, ...Object.fromEntries(NOOP_METHODS.map((k) => [k, noop])) };
  return Object.assign(ctx, overrides(ctx));
}

/**
 * 呼ばれた命令を [名前, ...引数(文字列)] で calls に並べる Proxy の ctx。
 * @param {{ recordSets?: boolean }} [opt] recordSets: 代入も ['set', 名前, 値] で記録する
 */
export function proxyRecorder({ recordSets = false } = {}) {
  const calls = [];
  const ctx = new Proxy(
    { filter: 'none' },
    {
      get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, ...args.map(String)])),
      set: (t, k, v) => {
        t[k] = v;
        if (recordSets) calls.push(['set', k, String(v)]);
        return true;
      },
    },
  );
  return { calls, ctx };
}

/** 何を呼んでも何も起きない偽の ctx（絵が例外を出さないことだけを見る） */
export function silentCtx() {
  return new Proxy(
    { filter: 'none', getTransform: () => ({ a: 1 }) },
    {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
      set: (t, k, v) => ((t[k] = v), true),
    },
  );
}
