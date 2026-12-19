// 体型（src/core/body-shape.js）：決定的・群衆と犯人が同じ分布・相関・クラスの偏りなし
import { describe, expect, it } from 'vitest';
import { SHAPE_CLASSES, bodyShapeOf } from '../src/core/body-shape.js';

const N = 3000;
const shapes = (seed) => Array.from({ length: N }, (_, id) => bodyShapeOf({ id }, seed));

describe('bodyShapeOf', () => {
  it('同じ id とシードなら同じ体型（決定的）', () => {
    expect(bodyShapeOf({ id: 5 }, 7)).toEqual(bodyShapeOf({ id: 5 }, 7));
  });

  it('kind などの属性を見ない（犯人と群衆は同じ関数を通る）', () => {
    expect(bodyShapeOf({ id: 5, kind: 'culprit' }, 7)).toEqual(bodyShapeOf({ id: 5, kind: 'crowd' }, 7));
  });

  it('身長倍率は 0.88〜1.12 に収まり、平均は 1 に近い', () => {
    const s = shapes(7).map((v) => v.scale);
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0.88);
    expect(Math.max(...s)).toBeLessThanOrEqual(1.12);
    expect(s.reduce((a, b) => a + b, 0) / N).toBeCloseTo(1, 1);
  });

  it('体型クラスは 0〜5 で、どれも 10〜25% の範囲（偏りすぎない）', () => {
    const count = Array(SHAPE_CLASSES).fill(0);
    for (const v of shapes(3)) count[v.cls]++;
    for (const c of count) {
      expect(c / N).toBeGreaterThan(0.1);
      expect(c / N).toBeLessThan(0.25);
    }
  });

  it('背が高いほど太いクラスになりやすい（正の相関）', () => {
    const all = shapes(11);
    const girth = (v) => Math.floor(v.cls / 2);
    const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const tall = all.filter((v) => v.scale > 1.03).map(girth);
    const short = all.filter((v) => v.scale < 0.97).map(girth);
    expect(mean(tall)).toBeGreaterThan(mean(short));
  });

  it('左右反転は ±1 で、半々に近い', () => {
    const f = shapes(5).map((v) => v.flip);
    expect(new Set(f)).toEqual(new Set([-1, 1]));
    expect(f.filter((v) => v === 1).length / N).toBeGreaterThan(0.45);
    expect(f.filter((v) => v === 1).length / N).toBeLessThan(0.55);
  });

  it('シードが違えば並びが変わる', () => {
    const a = shapes(1)
      .map((v) => v.cls)
      .join('');
    const b = shapes(2)
      .map((v) => v.cls)
      .join('');
    expect(a).not.toBe(b);
  });
});
