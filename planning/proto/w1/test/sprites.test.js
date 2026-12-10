// ぼかし済みスプライトのキャッシュ（createSpriteCache）の性質を確認する
import { describe, expect, it } from 'vitest';
import { createSpriteCache } from '../src/render/sprites.js';

/** 描画命令を数えるだけの偽の canvas を作る */
function fakeFactory() {
  const log = { made: 0, draws: 0, sizes: [] };
  const makeCanvas = (w, h) => {
    log.made++;
    log.sizes.push([w, h]);
    const ctx = new Proxy(
      { filter: 'none' },
      {
        get: (t, k) => (k in t ? t[k] : () => void log.draws++),
        set: (t, k, v) => ((t[k] = v), true),
      },
    );
    return { width: w, height: h, getContext: () => ctx };
  };
  return { log, makeCanvas };
}

describe('createSpriteCache', () => {
  it('同じキーの2回目は新しく作らず、同じ絵を返す', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    const a = cache.get('person', 120, 3);
    const drawsAfterFirst = log.draws;
    const b = cache.get('person', 120, 3);
    expect(b).toBe(a);
    expect(log.made).toBe(1);
    expect(log.draws).toBe(drawsAfterFirst);
  });

  it('キーが違えば（種類・大きさ・ぼかし）別に作る。大きさは4px刻み、ぼかしは整数に丸める', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    cache.get('person', 120, 3);
    cache.get('toe', 120, 3);
    cache.get('person', 124, 3);
    cache.get('person', 120, 4);
    expect(log.made).toBe(4);
    expect(cache.get('person', 121, 3.2)).toBe(cache.get('person', 120, 3));
    expect(log.made).toBe(4);
  });

  it('上限（300）を超えると古いものから捨てる', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    for (let i = 0; i < 301; i++) cache.get('person', 4 + i * 4, 0);
    expect(log.made).toBe(301);
    expect(cache.size()).toBe(300);
    cache.get('person', 4 + 300 * 4, 0); // 新しい方は残っている
    expect(log.made).toBe(301);
    cache.get('person', 4, 0); // 最古は捨てられたので作り直し
    expect(log.made).toBe(302);
  });
});
