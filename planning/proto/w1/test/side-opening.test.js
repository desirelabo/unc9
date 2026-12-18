// 横道の口（src/render/world/side-opening.js）の単体テスト。
import { describe, expect, it } from 'vitest';
import { openingVisible, sideOpeningShapes } from '../src/render/world/side-opening.js';

/** 手計算しやすい線形投影（仕様 (a) の例と同じ式） */
const linearProject = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => ({
  x: x * 100 + 300,
  y: 300 - y * 100 - z * 0.5,
});

/** CAMERA と同形の透視投影（x・y の縮尺が 1/z に比例） */
const perspProject = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => ({
  x: 195 + (x * 190) / z,
  y: 300 + (304 - y * 190) / z,
});

/**
 * 4 角形の面積（靴紐公式の絶対値）を計算する。
 * @param {readonly { x: number, y: number }[]} pts
 * @returns {number}
 */
function polygonArea(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * 点列のすべての組が重なっていない（距離が 0 より大きい）か確認する。
 * @param {readonly { x: number, y: number }[]} pts
 * @returns {boolean}
 */
function allPointsDistinct(pts) {
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) <= 1e-9) return false;
    }
  }
  return true;
}

/**
 * 期待する 4 点の座標を toBeCloseTo で検証する。
 * @param {readonly { x: number, y: number }[]} actual
 * @param {readonly { x: number, y: number }[]} expected
 */
function expectPointsClose(actual, expected) {
  expect(actual).toHaveLength(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i].x).toBeCloseTo(expected[i].x, 6);
    expect(actual[i].y).toBeCloseTo(expected[i].y, 6);
  }
}

describe('sideOpeningShapes', () => {
  it('(a) 簡単な project で 3 つの形の 4 点が手計算の値と一致する', () => {
    const opening = { wallX: -2.7, z0: 4, z1: 6, height: 2.2 };
    const shapes = sideOpeningShapes(opening, linearProject);
    // x = -2.7 * 100 + 300 = 30
    // y(yVal, zVal) = 300 - yVal * 100 - zVal * 0.5
    expectPointsClose(shapes[0].points, [
      { x: 30, y: 298 }, // y=0, z=4
      { x: 30, y: 297 }, // y=0, z=6
      { x: 30, y: 77 }, // y=2.2, z=6
      { x: 30, y: 78 }, // y=2.2, z=4
    ]);
    expectPointsClose(shapes[1].points, [
      { x: 30, y: 298 }, // y=0, z=4
      { x: 30, y: 297 }, // y=0, z=6
      { x: 30, y: 285 }, // y=0.12, z=6
      { x: 30, y: 286 }, // y=0.12, z=4
    ]);
    expectPointsClose(shapes[2].points, [
      { x: 30, y: 84 }, // y=2.14, z=4
      { x: 30, y: 83 }, // y=2.14, z=6
      { x: 30, y: 77 }, // y=2.2, z=6
      { x: 30, y: 78 }, // y=2.2, z=4
    ]);
  });

  it('(b) dark → mid → lintel の 3 種類を奥から手前の順で返す', () => {
    const shapes = sideOpeningShapes({ wallX: 3.3, z0: 5, z1: 7.5, height: 2.2 }, perspProject);
    expect(shapes.map((s) => s.shade)).toEqual(['dark', 'mid', 'lintel']);
  });

  it('(c) 透視投影ですべて 4 点あり、点が重ならず面積が 0 より大きい（左右の壁）', () => {
    for (const wallX of [-2.7, 3.3]) {
      const shapes = sideOpeningShapes({ wallX, z0: 4, z1: 6.5, height: 2.2 }, perspProject);
      expect(shapes).toHaveLength(3);
      for (const shape of shapes) {
        expect(shape.points).toHaveLength(4);
        expect(allPointsDistinct(shape.points)).toBe(true);
        expect(polygonArea(shape.points)).toBeGreaterThan(0);
      }
    }
  });

  it('(c 補足) height が帯の厚みより小さくても 0〜height の範囲内に収まり面積が正', () => {
    const shapes = sideOpeningShapes({ wallX: -2.7, z0: 3, z1: 5, height: 0.04 }, perspProject);
    expect(shapes).toHaveLength(3);
    for (const shape of shapes) {
      expect(shape.points).toHaveLength(4);
      expect(polygonArea(shape.points)).toBeGreaterThan(0);
    }
  });

  it('(d) z0 >= z1 や height <= 0 や非有限値では空配列を返す', () => {
    expect(sideOpeningShapes({ wallX: -2.7, z0: 5, z1: 5, height: 2.2 }, perspProject)).toEqual([]);
    expect(sideOpeningShapes({ wallX: -2.7, z0: 6, z1: 4, height: 2.2 }, perspProject)).toEqual([]);
    expect(sideOpeningShapes({ wallX: -2.7, z0: 4, z1: 6, height: 0 }, perspProject)).toEqual([]);
    expect(sideOpeningShapes({ wallX: -2.7, z0: 4, z1: 6, height: -1 }, perspProject)).toEqual([]);
    expect(sideOpeningShapes({ wallX: NaN, z0: 4, z1: 6, height: 2.2 }, perspProject)).toEqual([]);
  });

  it('(f) 入力を書き換えず、同じ入力に対して同じ結果を返す', () => {
    const opening = Object.freeze({ wallX: -2.7, z0: 4, z1: 6, height: 2.2 });
    const first = sideOpeningShapes(opening, perspProject);
    const second = sideOpeningShapes(opening, perspProject);
    expect(first).toEqual(second);
    expect(opening).toEqual({ wallX: -2.7, z0: 4, z1: 6, height: 2.2 });
  });
});

describe('openingVisible', () => {
  const mk = (/** @type {number} */ z0) => ({ wallX: -2.7, z0, z1: z0 + 2, height: 2.2 });

  it('(e) playerZ + nearLimit ちょうどと playerZ + farLimit ちょうどは true、外側は false', () => {
    const playerZ = 10;
    const nearLimit = 0.5;
    const farLimit = 14;
    expect(openingVisible(mk(10.5), playerZ, nearLimit, farLimit)).toBe(true);
    expect(openingVisible(mk(24), playerZ, nearLimit, farLimit)).toBe(true);
    expect(openingVisible(mk(16), playerZ, nearLimit, farLimit)).toBe(true);
    expect(openingVisible(mk(10.499), playerZ, nearLimit, farLimit)).toBe(false);
    expect(openingVisible(mk(24.001), playerZ, nearLimit, farLimit)).toBe(false);
  });

  it('(e 補足) 非有限値や不正範囲は false、入力は書き換えない', () => {
    const opening = Object.freeze(mk(12));
    expect(openingVisible(opening, 10, 0.5, 14)).toBe(true);
    expect(openingVisible(opening, NaN, 0.5, 14)).toBe(false);
    expect(openingVisible(mk(NaN), 10, 0.5, 14)).toBe(false);
    expect(openingVisible(opening, 10, 14, 0.5)).toBe(false);
    expect(opening).toEqual({ wallX: -2.7, z0: 12, z1: 14, height: 2.2 });
  });
});
