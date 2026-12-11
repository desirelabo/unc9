// 緩いカーブのコース生成（generateCourse）の性質を確かめる。
import { describe, expect, it } from 'vitest';
import { generateCourse } from '../src/core/course-gen.js';

const EPS = 1e-9;
const DEG = Math.PI / 180;
const SEED_COUNT = 1000;

/** 円弧の半径の範囲 [m] */
const RADIUS_RANGE = { min: 10, max: 15 };
/** 円弧の角度の上限 [rad]（45°） */
const MAX_ANGLE = 45 * DEG;
/** 累積の向きの上限 [rad]（±60°） */
const MAX_HEADING = 60 * DEG;
/** コースの合計の下限 [m] */
const MIN_TOTAL = 250;

/** 区間の列の合計の長さ [m] */
function totalLength(segments) {
  return segments.reduce((sum, seg) => sum + seg.length, 0);
}

/**
 * 区間を順にたどり、違反の説明を集める（違反がなければ空の配列）。
 * @param {import('../src/core/types.js').Course} course
 * @returns {string[]}
 */
function findProblems(course) {
  const problems = [];
  let heading = 0;
  for (const seg of course.segments) {
    if (seg.kind !== 'arc') continue;
    const angle = Math.abs(seg.turn ?? 0);
    const radius = seg.length / angle;
    if (radius < RADIUS_RANGE.min - EPS || radius > RADIUS_RANGE.max + EPS) {
      problems.push(`半径 ${radius} m が範囲外`);
    }
    if (angle > MAX_ANGLE + EPS) problems.push(`角度 ${angle} rad が 45° を超える`);
    heading += seg.turn ?? 0;
    if (Math.abs(heading) > MAX_HEADING + EPS) problems.push(`累積の向き ${heading} rad が ±60° を超える`);
  }
  if (totalLength(course.segments) < MIN_TOTAL - EPS) problems.push('合計が 250 m 未満');
  return problems;
}

describe('generateCourse（決まりごと）', () => {
  it('同じシードなら同じ結果になる', () => {
    for (const seed of [1, 42, 2026]) {
      expect(generateCourse(seed, 1)).toEqual(generateCourse(seed, 1));
    }
  });

  it('curviness が 0 なら segments が空（直線）', () => {
    expect(generateCourse(7, 0)).toEqual({ segments: [] });
    expect(generateCourse(99, 0).segments).toHaveLength(0);
  });

  it('最初は直線 12〜20m で、その後は「円弧 → 直線」が交互に続く', () => {
    const { segments } = generateCourse(5, 1);
    expect(segments[0].kind).toBe('straight');
    expect(segments[0].length).toBeGreaterThanOrEqual(12);
    expect(segments[0].length).toBeLessThanOrEqual(20);
    segments.slice(1).forEach((seg, i) => {
      expect(seg.kind).toBe(i % 2 === 0 ? 'arc' : 'straight');
    });
  });
});

describe('generateCourse（1000 シードの制約）', () => {
  for (const curviness of [0.5, 1]) {
    it(`curviness ${curviness}：全シードで半径・角度・向き・合計の制約を満たす`, () => {
      const failures = [];
      for (let seed = 0; seed < SEED_COUNT; seed++) {
        const problems = findProblems(generateCourse(seed, curviness));
        if (problems.length > 0) failures.push(`seed ${seed}: ${problems.join(', ')}`);
      }
      expect(failures).toEqual([]);
    });
  }
});
