// 試験用の偽の 2D ctx。描画系の試験が共有する（本体の import はしない）。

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
