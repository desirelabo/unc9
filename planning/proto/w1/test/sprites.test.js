// ぼかし済みスプライトのキャッシュ（createSpriteCache）の性質を確認する
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LIMIT,
  createSpriteCache,
  drawSprite,
  drawSpriteSlice,
  registerPainter,
  setSpriteDpr,
  setSpriteTint,
  sliceRows,
  tintOf,
} from '../src/render/sprites/sprites.js';
import { THEME } from '../src/render/shared/palette.js';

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

  it('キーが違えば（種類・大きさ・ぼかし）別に作る。大きさは小さい所は4px刻み・大きい所は比率の刻み、ぼかしは丸める', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    cache.get('person', 120, 3);
    cache.get('toe', 120, 3);
    cache.get('person', 150, 3);
    cache.get('person', 120, 4);
    expect(log.made).toBe(4);
    expect(cache.get('person', 121, 3.2)).toBe(cache.get('person', 120, 3));
    expect(log.made).toBe(4);
  });

  it('大きい所の大きさは比率の刻み（隣の区画は 8% ほど違う）、小さい所は 4px 刻み、ぼけは 8px 以上で 2px 刻み', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    cache.get('person', 120, 0);
    cache.get('person', 122, 0); // 120 と同じ区画（119）
    expect(log.made).toBe(1);
    cache.get('person', 40, 0);
    cache.get('person', 42, 0); // 4px 刻みのまま、40 と 44 は別
    cache.get('person', 44, 0);
    expect(log.made).toBe(3);
    cache.get('person', 120, 9); // 8 以上は偶数に丸める（9 → 10、11 と 12 → 12）
    cache.get('person', 120, 11);
    cache.get('person', 120, 12);
    expect(log.made).toBe(5);
  });

  it('1 フレームの作成数が上限を超えたら、近い既存の絵で代用する（なければ作る）。beginFrame で数え直す', () => {
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas, 300, 2);
    const a = cache.get('person', 120, 0);
    cache.get('person', 40, 0);
    expect(cache.get('person', 150, 0)).toBe(a); // 上限 2 を超えたので近い 120 の絵
    expect(cache.pick('person', 150, 0).bucket).toBe(119);
    expect(log.made).toBe(2);
    cache.get('toe', 120, 0); // 同じ種類の絵がないので作る
    expect(log.made).toBe(3);
    cache.beginFrame();
    cache.get('person', 150, 0);
    expect(log.made).toBe(4);
  });

  it('上限（LIMIT＝600）を超えると古いものから捨てる', () => {
    expect(LIMIT).toBe(600);
    const { log, makeCanvas } = fakeFactory();
    const cache = createSpriteCache(makeCanvas);
    for (let i = 0; i <= LIMIT; i++) cache.get(`person${i}`, 40, 0);
    expect(log.made).toBe(LIMIT + 1);
    expect(cache.size()).toBe(LIMIT);
    cache.get(`person${LIMIT}`, 40, 0); // 新しい方は残っている
    expect(log.made).toBe(LIMIT + 1);
    cache.get('person0', 40, 0); // 最古は捨てられたので作り直し
    expect(log.made).toBe(LIMIT + 2);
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

describe('実画素の上限（MAX_BUCKET = 256）', () => {
  /** drawSprite などに渡す偽の ctx（命令を記録し、getTransform の倍率は 1） */
  function frameCtx() {
    const ops = [];
    const ctx = new Proxy(
      { filter: 'none', getTransform: () => ({ a: 1 }), globalAlpha: 1 },
      {
        get: (t, k) => (k in t ? t[k] : (...args) => void ops.push([k, ...args])),
        set: (t, k, v) => (ops.push([k, v]), (t[k] = v), true),
      },
    );
    return { ctx, ops };
  }

  /** 作られる canvas の大きさと、その canvas に書かれた命令を集める */
  function canvasLog() {
    const sizes = [];
    const filters = [];
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(w, h) {
          sizes.push([w, h]);
          const ctx = new Proxy(
            { filter: 'none' },
            {
              get: (t, k) => (k in t ? t[k] : () => {}),
              set: (t, k, v) => (k === 'filter' && filters.push(v), (t[k] = v), true),
            },
          );
          this.getContext = () => ctx;
        }
      },
    );
    return { sizes, filters };
  }

  // 外形が大きさどおりの painter を、この describe 用の種類ごとに登録する（キャッシュが互いに混ざらないように）
  for (const kind of ['frame-box', 'frame-big', 'frame-shared', 'frame-grow']) {
    registerPainter(
      kind,
      boxOf(() => {}),
    );
  }

  afterEach(() => {
    setSpriteDpr(null);
  });

  it('(a) real が 102・256 のときは、bucket・px・f が上限を入れる前と同じ', () => {
    const { sizes, filters } = canvasLog();
    const { ctx, ops } = frameCtx();
    setSpriteDpr(1);
    drawSprite(ctx, { kind: 'frame-box', size: 102, blur: 4 }, { x: 0, y: 0 });
    drawSprite(ctx, { kind: 'frame-box', size: 256, blur: 4 }, { x: 0, y: 0 });
    // 102 のとき bucket 102 → 外形 204 + 余白 2×(ceil(4×3)+2)=28 → 232
    expect(sizes[0]).toEqual([232, 232]);
    // 256 のとき bucket 256 → 外形 512 + 余白 28 → 540
    expect(sizes[1]).toEqual([540, 540]);
    expect(filters).toEqual(['blur(4px)', 'blur(4px)']);
    expect(ops.filter(([k]) => k === 'scale')).toEqual([
      ['scale', 1, 1],
      ['scale', 1, 1],
    ]);
  });

  it('(b) real が 1024・blur 12 のとき、bucket 256・f 4・px 3 になる', () => {
    const { sizes, filters } = canvasLog();
    const { ctx, ops } = frameCtx();
    setSpriteDpr(1);
    drawSprite(ctx, { kind: 'frame-big', size: 1024, blur: 12 }, { x: 0, y: 0 });
    // bucket 256 の外形 512 + 余白 2×(ceil(3×3)+2)=22 → 534（bucket 256 で blur 3 の絵と同じ大きさ）
    expect(sizes[0]).toEqual([534, 534]);
    expect(filters).toEqual(['blur(3px)']);
    expect(ops.filter(([k]) => k === 'scale')).toEqual([['scale', 4, 4]]);
  });

  it('(c) drawSprite・drawSpriteSlice・sliceRows は real 1024 で同じキャッシュの絵を使い、作るのは 1 回だけ', () => {
    const { sizes } = canvasLog();
    const { ctx, ops } = frameCtx();
    setSpriteDpr(1);
    const sprite = { kind: 'frame-shared', size: 1024, blur: 12 };
    drawSprite(ctx, sprite, { x: 0, y: 0 });
    drawSpriteSlice(ctx, sprite, { x: 0, y: 0 }, sliceRows(ctx, sprite, -100, 100));
    expect(sizes).toHaveLength(1);
    const draws = ops.filter(([k]) => k === 'drawImage');
    expect(draws).toHaveLength(2);
    expect(draws[1][1]).toBe(draws[0][1]); // 同じ canvas を使う
    expect(sliceRows(ctx, sprite, -100, 100)).toEqual(sliceRows(ctx, sprite, -100, 100));
  });

  it('(d) real が 256 を超えて増えても、作られる canvas は 1 枚で、幅・高さは上限から決まる一定の値', () => {
    const { sizes } = canvasLog();
    const { ctx } = frameCtx();
    setSpriteDpr(1);
    for (const size of [300, 600, 1200, 2400]) {
      drawSprite(ctx, { kind: 'frame-grow', size, blur: 0 }, { x: 0, y: 0 });
    }
    // 上限を超えた絵は bucket 256 に丸まり、同じキーを使う（作るのは 1 回）
    // 外形 512 + 余白 2×2 = 516（ぼかし 0）
    expect(sizes).toEqual([[516, 516]]);
  });
});
