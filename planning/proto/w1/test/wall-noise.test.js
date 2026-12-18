// 壁の素数ノイズ模様（wall-noise.js）の性質を確かめる。描画は偽の canvas で行い、実際の画面は使わない。
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noiseAlpha, noiseTile, noiseVisibleAlpha, ulamTile } from '../src/render/world/wall-noise.js';

/** 1 から 225 までの素数（テストの中だけで求める。実装とは別に数える） */
function primesUpTo(n) {
  const out = [];
  for (let k = 2; k <= n; k++) {
    let prime = true;
    for (let d = 2; d * d <= k; d++) {
      if (k % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) out.push(k);
  }
  return out;
}

describe('ulamTile（ウラムの螺旋の 15×15 の点）', () => {
  it('(a) 素数の点の数が、1〜225 の素数の数（48）と一致する', () => {
    const tile = ulamTile();
    expect(tile.length).toBe(225);
    const count = tile.reduce((sum, v) => sum + v, 0);
    expect(count).toBe(primesUpTo(225).length);
    expect(count).toBe(48);
  });

  it('(a) 中心（値 1）は素数ではないので印が無い', () => {
    const tile = ulamTile();
    // 1 が中心（7, 7）。素数の点は行優先の位置で印される
    expect(tile[7 * 15 + 7]).toBe(0);
    expect(tile.length).toBe(225);
  });

  it('同じ入力なら同じ結果（純粋関数）', () => {
    expect(Array.from(ulamTile())).toEqual(Array.from(ulamTile()));
  });
});

describe('noiseAlpha（遠さで弱める係数）', () => {
  it('(b) 4m で 1、20m で 0.35、30m より遠くで 0', () => {
    expect(noiseAlpha(4)).toBeCloseTo(1, 9);
    expect(noiseAlpha(20)).toBeCloseTo(0.35, 9);
    expect(noiseAlpha(30.5)).toBe(0);
    expect(noiseAlpha(39.5)).toBe(0);
  });

  it('4m より手前は 1、4〜20m は直線に下がる', () => {
    expect(noiseAlpha(1)).toBeCloseTo(1, 9);
    expect(noiseAlpha(12)).toBeCloseTo((1 + 0.35) / 2, 9);
  });
});

describe('noiseVisibleAlpha（点が 4px 未満の遠さでは 0）', () => {
  it('点 1 つの画面の幅が 4px 未満なら 0、4px 以上なら noiseAlpha と同じ', () => {
    expect(noiseVisibleAlpha(4, 3.9)).toBe(0);
    expect(noiseVisibleAlpha(4, 4)).toBeCloseTo(1, 9);
    expect(noiseVisibleAlpha(20, 10)).toBeCloseTo(0.35, 9);
  });
});

/** 作るたびに数える偽の canvas（document.createElement の代わり） */
function fakeCanvasFactory() {
  let made = 0;
  const factory = () => {
    made++;
    return {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        clearRect() {},
        fillRect() {},
        beginPath() {},
        arc() {},
        fill() {},
      }),
    };
  };
  return { factory, made: () => made };
}

describe('noiseTile（模様の作り置き）', () => {
  it('(c) 同じ大きさの模様は 1 回だけ作られ、二度目以降は同じ canvas を返す', () => {
    const { factory, made } = fakeCanvasFactory();
    const first = noiseTile(333, factory);
    const second = noiseTile(333, factory);
    expect(made()).toBe(1);
    expect(second).toBe(first);
  });

  it('大きさの違う模様は別に作る（0.45m 四方の px/m による）', () => {
    const { factory, made } = fakeCanvasFactory();
    noiseTile(301, factory);
    noiseTile(302, factory);
    expect(made()).toBe(2);
  });
});

/** 描画の偽の文脈と、模様の作り置きを作るための偽の document（テストの中だけ使う） */
const docShim = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({ clearRect() {}, fillRect() {}, beginPath() {}, fill() {} }),
  }),
};

describe('模様の作り置きは document を使うだけ（テストの間だけ差し替える）', () => {
  beforeAll(() => {
    globalThis.document = docShim;
  });
  afterAll(() => {
    delete globalThis.document;
  });
  it('document があれば、既定の作り方で canvas を作れる', () => {
    expect(noiseTile(377)).toBeDefined();
  });
});
