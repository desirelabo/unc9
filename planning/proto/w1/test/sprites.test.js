// ぼかし済みスプライトのキャッシュ（createSpriteCache）の性質を確認する
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSpriteCache,
  drawSprite,
  drawSpriteSlice,
  registerPainter,
  setSpriteDpr,
  setSpriteTint,
  tintOf,
} from '../src/render/sprites.js';
import { THEME } from '../src/render/palette.js';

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

/** 呼ばれた命令（メソッドの呼び出しと、プロパティへの代入）を順に記録する偽の canvas */
function recordingFactory() {
  const ops = [];
  const makeCanvas = (w, h) => {
    const ctx = new Proxy(
      { filter: 'none' },
      {
        get: (t, k) => (k in t ? t[k] : (...args) => void ops.push([k, ...args])),
        set: (t, k, v) => (ops.push([k, v]), (t[k] = v), true),
      },
    );
    return { width: w, height: h, getContext: () => ctx };
  };
  return { ops, makeCanvas };
}

/** 外形が大きさどおりの painter（描く中身は引数の関数に任せる） */
const boxOf = (paint) => ({ bounds: (s) => ({ l: s, r: s, u: s, d: s }), paint });

afterEach(() => {
  setSpriteTint(tintOf(THEME));
  setSpriteDpr(null);
  vi.unstubAllGlobals();
});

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

  it('色の版（tint）を変えるとキーが変わり、絵を作り直す。同じ版なら作り直さない', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    const plain = cache.get('person', 120, 3, '0:0');
    expect(cache.get('person', 120, 3, '0:0')).toBe(plain);
    expect(log.made).toBe(1);
    const tinted = cache.get('person', 120, 3, '200:0.5');
    expect(tinted).not.toBe(plain);
    expect(log.made).toBe(2);
    expect(cache.size()).toBe(2);
  });

  it('引数を省くと、setSpriteTint で設定した色の版を使い、変えると作り直す', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    const first = cache.get('person', 120, 3);
    expect(cache.get('person', 120, 3)).toBe(first);
    setSpriteTint('200:0.5');
    expect(cache.get('person', 120, 3)).not.toBe(first);
    expect(log.made).toBe(2);
  });

  it('彩度 0 の色の版では、描いた命令は painter の分だけで、色を重ねない', () => {
    const { ops, makeCanvas } = recordingFactory();
    registerPainter(
      'paint-only',
      boxOf((ctx) => ctx.fillRect(0, 0, 1, 1)),
    );
    createSpriteCache(makeCanvas).get('paint-only', 40, 0, '0:0');
    expect(ops.filter(([k]) => k === 'fillRect')).toHaveLength(1);
    expect(ops.some(([k, v]) => k === 'globalCompositeOperation' && v === 'source-atop')).toBe(false);
  });

  it('彩度が 0 でない色の版では、painter の後に source-atop で色を重ねる', () => {
    const { ops, makeCanvas } = recordingFactory();
    registerPainter(
      'paint-tinted',
      boxOf((ctx) => ctx.fillRect(0, 0, 1, 1)),
    );
    createSpriteCache(makeCanvas).get('paint-tinted', 40, 0, '200:0.5');
    const fills = ops.filter(([k]) => k === 'fillRect');
    expect(fills).toHaveLength(2);
    const paintAt = ops.findIndex(([k]) => k === 'fillRect');
    const atopAt = ops.findIndex(([k, v]) => k === 'globalCompositeOperation' && v === 'source-atop');
    expect(atopAt).toBeGreaterThan(paintAt);
    expect(ops.lastIndexOf(fills[1])).toBeGreaterThan(atopAt);
  });
});

describe('setSpriteDpr', () => {
  /** OffscreenCanvas の代わりに、作った絵の幅を集める */
  function stubCanvases() {
    const widths = [];
    const drawCtx = {
      getTransform: () => ({ a: 1 }),
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      scale() {},
      drawImage() {},
      globalAlpha: 1,
    };
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(w, h) {
          widths.push(w);
          this.width = w;
          this.height = h;
        }
        getContext() {
          return { filter: 'none', translate() {}, fillRect() {} };
        }
      },
    );
    return { widths, drawCtx };
  }

  it('未設定なら getTransform の倍率を使い、設定すると設定値で実画素の大きさを決める', () => {
    const { widths, drawCtx } = stubCanvases();
    registerPainter(
      'dpr-probe',
      boxOf(() => {}),
    );
    drawSprite(drawCtx, { kind: 'dpr-probe', size: 60, blur: 0 }, { x: 0, y: 0 });
    const before = widths.length;
    setSpriteDpr(2);
    drawSprite(drawCtx, { kind: 'dpr-probe', size: 60, blur: 0 }, { x: 0, y: 0 });
    expect(widths.length).toBe(before + 1);
    expect(widths[before]).toBeGreaterThan(widths[0]);
  });
});

describe('drawSpriteSlice', () => {
  it('絵の縦の一部を 9 引数の drawImage で 1 回だけ置き、clip は使わない', () => {
    const ops = [];
    const ctx = new Proxy(
      { filter: 'none', getTransform: () => ({ a: 1 }) },
      {
        get: (t, k) => (k in t ? t[k] : (...args) => void ops.push([k, ...args])),
        set: (t, k, v) => ((t[k] = v), true),
      },
    );
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(w, h) {
          this.width = w;
          this.height = h;
        }
        getContext() {
          return { filter: 'none', translate() {}, fillRect() {} };
        }
      },
    );
    registerPainter(
      'slice-probe',
      boxOf(() => {}),
    );
    setSpriteDpr(1);
    drawSpriteSlice(ctx, { kind: 'slice-probe', size: 60, blur: 0 }, { x: 0, y: 0 }, { srcY: 5, srcH: 10 });
    setSpriteDpr(null);
    const draws = ops.filter((o) => o[0] === 'drawImage');
    expect(draws).toHaveLength(1);
    expect(draws[0]).toHaveLength(10); // 名前と 9 引数
    expect(draws[0][3]).toBe(5); // sy = srcY
    expect(draws[0][5]).toBe(10); // sh = srcH
    expect(draws[0][9]).toBe(10); // dh = srcH
    expect(ops.some((o) => o[0] === 'clip')).toBe(false);
  });
});
