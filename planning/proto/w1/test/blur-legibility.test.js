// ぼけたときの人の読みやすさ（src/render/blur-legibility.js）：骨格が残る・体型クラスが互いに見分けられる
import { describe, expect, it } from 'vitest';
import { SHAPE_CLASSES } from '../src/core/body-shape.js';
import { lumaOf, nearestPair, skeletonOf, widthProfile } from '../src/render/blur-legibility.js';

const classes = Array.from({ length: SHAPE_CLASSES }, (_, c) => c);

describe('骨格（ぼけても人と読める）', () => {
  it.each(classes)('体型 %i：ぼけ半径 0.04H までは、肩が頭の約 2 倍あり、脚は肩より十分細い', (cls) => {
    for (const blur of [0, 0.02, 0.04]) {
      const k = skeletonOf(widthProfile(cls, blur));
      expect(k.shoulderOverHead).toBeGreaterThan(1.9);
      expect(k.legOverShoulder).toBeLessThan(0.65);
    }
  });

  it('ぼけるほど頭と肩の差は縮む（ぼけの効きが単調）', () => {
    const r = (blur) => skeletonOf(widthProfile(1, blur)).shoulderOverHead;
    expect(r(0)).toBeGreaterThan(r(0.02));
    expect(r(0.02)).toBeGreaterThan(r(0.07));
  });
});

describe('体型クラスの見分けやすさ（ぼけても別の人と読める）', () => {
  it.each([0, 0.02, 0.04, 0.07])('ぼけ半径 %fH：いちばん近い組でも違いが 0.15 以上', (blur) => {
    const { gap } = nearestPair(classes, blur);
    expect(gap).toBeGreaterThan(0.15);
  });

  it('服の明るさ（実際に描いた灰色）が上着・ズボンともクラスごとに十分ばらける', () => {
    const coat = classes.map((c) => lumaOf(c).coat).sort((a, b) => a - b);
    expect(coat[coat.length - 1] - coat[0]).toBeGreaterThan(40);
    expect(coat[coat.length - 1]).toBeLessThan(205); // 床（約 214）に溶けない
    expect(coat[0]).toBeGreaterThan(110); // 暗すぎて犯人候補より目立たない
    for (let i = 1; i < coat.length; i++) expect(coat[i] - coat[i - 1]).toBeGreaterThan(5);
  });

  it('同じクラス同士の違いは 0（見分け指標が自己一致する）', () => {
    expect(nearestPair([2, 2], 0.04).gap).toBe(0);
  });
});
