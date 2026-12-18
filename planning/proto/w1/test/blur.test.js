// ctx.filter が効かない端末（iPhone の Safari）向けの代わりのぼかし：検出の既定と、shadowBlur への置き換えを確かめる
import { afterEach, describe, expect, it } from 'vitest';
import { canvasFilterWorks, drawBlurred, setCanvasFilterSupport } from '../src/render/sprites/blur.js';
import { createSpriteCache, registerPainter } from '../src/render/sprites/sprites.js';

afterEach(() => setCanvasFilterSupport(null));

/** 画素を持ち、描画命令を記録する偽の canvas */
function fakeCanvas(w, h, pixels) {
  const ops = [];
  const ctx = new Proxy(
    { filter: 'none' },
    {
      get: (t, k) => {
        if (k === 'getImageData') return () => ({ data: pixels ?? new Uint8ClampedArray(w * h * 4) });
        return k in t ? t[k] : (...a) => void ops.push([k, ...a]);
      },
      set: (t, k, v) => (ops.push([k, v]), (t[k] = v), true),
    },
  );
  return { width: w, height: h, ops, getContext: () => ctx };
}

describe('canvasFilterWorks', () => {
  it('確かめられない環境（OffscreenCanvas が無い）では、従来どおり効くとみなす', () => {
    expect(canvasFilterWorks()).toBe(true);
  });
  it('上書きできる（?blur=shadow の強制）', () => {
    setCanvasFilterSupport(false);
    expect(canvasFilterWorks()).toBe(false);
  });
});

describe('drawBlurred', () => {
  it('影の色は絵の平均（透明度で重みづけ）、ぼかしは半径の 2 倍、絵は左外に描いて影だけを重ねる', () => {
    const px = new Uint8ClampedArray([200, 200, 200, 255, 0, 0, 0, 0, 100, 100, 100, 255, 0, 0, 0, 0]);
    const target = fakeCanvas(2, 2);
    drawBlurred(target, fakeCanvas(2, 2, px), 5, fakeCanvas);
    const set = Object.fromEntries(target.ops.filter((o) => o.length === 2));
    const draw = target.ops.find((o) => o[0] === 'drawImage');
    expect(draw[2]).toBe(-(2 + 64));
    expect(set.shadowOffsetX).toBe(0); // 描いたあとは元に戻す
    expect(target.ops.filter((o) => o[0] === 'drawImage')).toHaveLength(2); // 影の絵と、濃淡の絵
    expect(set.globalCompositeOperation).toBe('source-over');
    const before = target.ops.slice(0, target.ops.indexOf(draw)).filter((o) => o.length === 2);
    expect(Object.fromEntries(before)).toMatchObject({
      shadowColor: 'rgb(150, 150, 150)',
      shadowBlur: 10,
      shadowOffsetX: 66,
    });
  });
  it('何も描かれていない絵は、何も重ねない', () => {
    const target = fakeCanvas(2, 2);
    drawBlurred(target, fakeCanvas(2, 2), 5, fakeCanvas);
    expect(target.ops).toEqual([]);
  });
});

describe('スプライトのキャッシュ（ctx.filter が効かない端末）', () => {
  const make = () => {
    const made = [];
    const makeCanvas = (w, h) => {
      const c = fakeCanvas(w, h, new Uint8ClampedArray(w * h * 4).fill(255));
      made.push(c);
      return c;
    };
    return { made, makeCanvas };
  };
  registerPainter('blur-test', {
    bounds: (s) => ({ l: s, r: s, u: s, d: s }),
    paint: (c) => c.fillRect(0, 0, 1, 1),
  });

  it('ぼかすときは、くっきり描く canvas を別に作り、shadowBlur で重ねる。ctx.filter は使わない', () => {
    setCanvasFilterSupport(false);
    const { made, makeCanvas } = make();
    createSpriteCache(makeCanvas).get('blur-test', 20, 4, '0:0');
    expect(made.length).toBeGreaterThanOrEqual(2);
    expect(made[0].ops.some((o) => o[0] === 'shadowBlur' && o[1] === 8)).toBe(true);
    expect(made.flatMap((c) => c.ops).some((o) => o[0] === 'filter')).toBe(false);
  });
  it('ぼかしが 0 のときは、効かない端末でも別の canvas を作らない', () => {
    setCanvasFilterSupport(false);
    const { made, makeCanvas } = make();
    createSpriteCache(makeCanvas).get('blur-test', 20, 0, '0:0');
    expect(made).toHaveLength(1);
  });
  it('効く端末では、今までどおり ctx.filter を使う', () => {
    setCanvasFilterSupport(true);
    const { made, makeCanvas } = make();
    createSpriteCache(makeCanvas).get('blur-test', 20, 4, '0:0');
    expect(made).toHaveLength(1);
    expect(made[0].ops.some((o) => o[0] === 'filter' && o[1] === 'blur(4px)')).toBe(true);
  });
});
