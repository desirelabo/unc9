// 字を点にするときの線の太さ：縁の上で拾わず、どの字も同じ太さになる。字体の読み込み前の代わりの字は、読めたあとに残さない。
import { afterEach, describe, expect, it, vi } from 'vitest';

const K = 8;
/** 実測した字体の縁：8px のマス目の中で、線の縁がある位置（横 0・3・4・7、縦 0・6・7）。ここで拾うと同じ太さの線が 1 点にも 2 点にも、無しにもなる */
const edgeX = (x) => [0, 3, 4, 7].includes(x % K);
const edgeY = (y) => [0, 6, 7].includes(y % K);

/** @param {{ declared: boolean, loaded: boolean }} font @param {'edge' | 'inside'} [ink] 縁の位置だけに塗るか、縁を避けた位置だけに塗るか */
function stubDocument(font, ink = 'inside') {
  const ctx = {
    font: '',
    textBaseline: '',
    measureText: () => ({ width: 16 * K }),
    fillText: () => {},
    getImageData: (_x, _y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const onEdge = edgeX(x) || edgeY(y);
          if (ink === 'edge' ? onEdge : !onEdge) data[(y * w + x) * 4 + 3] = 255;
        }
      return { data, width: w };
    },
  };
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => ctx }),
    fonts: {
      forEach: (fn) => font.declared && fn({ family: '"DotGothic16"' }),
      check: () => font.loaded || !font.declared,
    },
  });
}
afterEach(() => vi.unstubAllGlobals());

const load = async () => {
  vi.resetModules();
  return (await import('../src/render/board/dot-text.js')).dotsOf;
};

describe('線の太さ', () => {
  it('縁の上では拾わない（縁にだけ墨がある字は空、縁を避けた墨は全部の点になる）', async () => {
    stubDocument({ declared: true, loaded: true }, 'edge');
    expect((await load())('縁').pts).toHaveLength(0);
    stubDocument({ declared: true, loaded: true }, 'inside');
    const dots = (await load())('内');
    expect(dots.pts).toHaveLength(dots.w * 18);
  });
});

describe('字体の読み込み前', () => {
  it('字体が登録される前は「読めた」とみなさず、読めたあとで作り直す', async () => {
    const font = { declared: false, loaded: false };
    stubDocument(font);
    const dotsOf = await load();
    expect(dotsOf('a').ready).toBe(false);
    font.declared = true;
    expect(dotsOf('a').ready).toBe(false); // 登録されたが読み込み中
    font.loaded = true;
    expect(dotsOf('a').ready).toBe(true);
  });
});
