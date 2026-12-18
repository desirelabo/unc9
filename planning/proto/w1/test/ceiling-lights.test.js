// 天井の照明の位置（素数の差の間隔）を確認する。位置は純粋関数なので、描画なしで検査する。
import { describe, expect, it } from 'vitest';
import { lightPositions, REFLECT } from '../src/render/world/ceiling-lights.js';

describe('天井の照明の位置（素数の差の間隔）', () => {
  it('(a) 0〜30m に 11 個あり、位置は 0,1,3,5,9,11,15,17,21,27,29', () => {
    expect(lightPositions(0, 30)).toEqual([0, 1, 3, 5, 9, 11, 15, 17, 21, 27, 29]);
  });

  it('(b) 30〜60m は (a) の位置に 30 を足したもの', () => {
    expect(lightPositions(30, 60)).toEqual(lightPositions(0, 30).map((s) => s + 30));
  });

  it('(c) 間隔の列が素数の差 1,2,2,4,2,4,2,4,6,2 になる', () => {
    const p = lightPositions(0, 30);
    const gaps = p.slice(1).map((s, i) => s - p[i]);
    expect(gaps).toEqual([1, 2, 2, 4, 2, 4, 2, 4, 6, 2]);
  });

  it('(d) 範囲の端は from を含み、to を含まない（どの位置でも同じ扱い）', () => {
    expect(lightPositions(0, 30)).toContain(0);
    expect(lightPositions(0, 30)).not.toContain(30);
    expect(lightPositions(30, 60)).toContain(30);
    expect(lightPositions(0.5, 3.5)).toEqual([1, 3]);
    expect(lightPositions(5, 5)).toEqual([]);
  });
});

describe('照明の映り込み（(d)）', () => {
  it('(d) 楕円の半径は前の半分（奥行き 0.35m・横 0.45m）、不透明度は 0.15 → 0.1', () => {
    expect(REFLECT).toEqual({ along: 0.35, across: 0.45, alpha: 0.1 });
  });
});
