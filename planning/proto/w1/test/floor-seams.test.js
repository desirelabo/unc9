// ホームの床の目地：歩いた分だけ流れる（速さの目印）。通路には出さない。
import { describe, expect, it } from 'vitest';
import { seamsFrom } from '../src/render/world/floor-seams.js';

/** ホーム 10m のあと通路 20m */
const COURSE = {
  segments: [
    { kind: 'straight', length: 10, zone: 'platform' },
    { kind: 'straight', length: 20, zone: 'corridor' },
  ],
};

describe('seamsFrom', () => {
  it('目地はコースに固定：進んだ分だけ手前に来て、止まれば動かない', () => {
    const at = (eye) => seamsFrom(COURSE, eye).map((m) => m.s);
    expect(at(2)).toEqual(at(2));
    expect(at(2.2)).toEqual(at(2)); // 弧長は同じまま、目からの距離だけが縮む
    expect(at(2)[0]).toBe(3);
  });
  it('奥ほど薄く、手前でも真っ黒にはしない', () => {
    const a = seamsFrom(COURSE, 0).map((m) => m.alpha);
    expect(a.every((v, i) => v > 0 && v < 1 && (i === 0 || v < a[i - 1]))).toBe(true);
  });
  it('通路には出さない', () => {
    expect(seamsFrom(COURSE, 6).every((m) => m.s < 10)).toBe(true);
    expect(seamsFrom(COURSE, 12)).toEqual([]);
  });
});
