// ホームと連絡通路のコース生成（generateCourse）の性質を確かめる。
import { describe, expect, it } from 'vitest';
import { generateCourse } from '../src/core/course-gen.js';
import { CORRIDOR } from '../src/core/constants.js';

const EPS = 1e-9;
const DEG = Math.PI / 180;
const SEED_COUNT = 1000;
/** コースの合計の下限 [m] */
const MIN_TOTAL = 250;
/** 累積の向きの上限 [rad]（±90°） */
const MAX_HEADING = 90 * DEG;
/** 右折・左折の円弧の半径 [m] */
const RIGHT_RADIUS = CORRIDOR.rightX + 0.3;
const LEFT_RADIUS = Math.abs(CORRIDOR.leftX) + 0.3;
/** ホームの直線の長さの範囲 [m] */
const PLATFORM_LEN = { min: 20, max: 35 };
/** 通路で角の手前の直線の長さの範囲 [m] */
const LEAD_LEN = { min: 5, max: 12 };
/** 通路で最後の角の後の直線の長さの範囲 [m] */
const TAIL_LEN = { min: 5, max: 10 };

/** 区間の列の合計の長さ [m] */
function totalLength(segments) {
  return segments.reduce((sum, seg) => sum + seg.length, 0);
}

/** 値が範囲内か（端の誤差は EPS まで許す） */
function inRange(value, range) {
  return value >= range.min - EPS && value <= range.max + EPS;
}

/** 円弧の角度が 90°・45° のどちらか（curviness の掛け率 scale を考慮）か */
function isCornerAngle(angle, scale) {
  return Math.abs(angle - 90 * DEG * scale) < EPS || Math.abs(angle - 45 * DEG * scale) < EPS;
}

/**
 * 円弧1つ分の違反を調べる（半径・角度・zone）。
 * @param {import('../src/core/types.js').CourseSegment} seg
 * @param {number} scale  curviness（角度の掛け率）
 * @returns {string[]}
 */
function arcProblems(seg, scale) {
  const angle = Math.abs(seg.turn ?? 0);
  const expected = (seg.turn ?? 0) > 0 ? RIGHT_RADIUS : LEFT_RADIUS;
  const problems = [];
  if (Math.abs(seg.length / angle - expected) > EPS) {
    problems.push(`半径 ${seg.length / angle} が ${expected} でない`);
  }
  if (!isCornerAngle(angle, scale)) problems.push(`角度 ${angle} rad が想定外`);
  if (seg.zone !== 'corridor') problems.push('角の zone が corridor でない');
  return problems;
}

/**
 * 直線1つ分の違反を調べる。直後が角なら「手前の直線」、そうでなければ「通路の最後の直線」として長さを見る。
 * @param {import('../src/core/types.js').CourseSegment} seg
 * @param {import('../src/core/types.js').CourseSegment | undefined} next
 * @returns {string[]}
 */
function straightProblems(seg, next) {
  if (seg.zone === 'platform') {
    return inRange(seg.length, PLATFORM_LEN) ? [] : [`ホームの直線 ${seg.length} m が範囲外`];
  }
  if (seg.zone !== 'corridor') return [`直線の zone が不正: ${seg.zone}`];
  if (next?.kind === 'arc') {
    return inRange(seg.length, LEAD_LEN) ? [] : [`通路の手前の直線 ${seg.length} m が範囲外`];
  }
  return inRange(seg.length, TAIL_LEN) ? [] : [`通路の最後の直線 ${seg.length} m が範囲外`];
}

/**
 * 区間を順にたどり、違反の説明を集める（違反がなければ空の配列）。
 * @param {import('../src/core/types.js').Course} course
 * @param {number} [scale]  curviness（角度の掛け率）
 * @returns {string[]}
 */
function findProblems(course, scale = 1) {
  const problems = [];
  const { segments } = course;
  if (segments[0]?.zone !== 'platform' || segments[0].kind !== 'straight') {
    problems.push('最初の区間がホームの直線でない');
  }
  let heading = 0;
  segments.forEach((seg, i) => {
    if (seg.kind === 'arc') {
      problems.push(...arcProblems(seg, scale));
      heading += seg.turn ?? 0;
      if (Math.abs(heading) > MAX_HEADING + EPS) problems.push(`累積の向き ${heading} rad が ±90° を超える`);
    } else {
      problems.push(...straightProblems(seg, segments[i + 1]));
    }
  });
  if (totalLength(segments) < MIN_TOTAL - EPS) problems.push('合計が 250 m 未満');
  if (segments.at(-1)?.zone !== 'platform') problems.push('最後の区間がホームでない');
  return problems;
}

/** 全シードの区間を列挙する（角度の割合などを数えるため） */
function allSegments(curviness) {
  const result = [];
  for (let seed = 0; seed < SEED_COUNT; seed++) {
    result.push(...generateCourse(seed, curviness).segments);
  }
  return result;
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

  it('最初はホームの直線 20〜35m（zone が platform）', () => {
    const [first] = generateCourse(5, 1).segments;
    expect(first.kind).toBe('straight');
    expect(first.zone).toBe('platform');
    expect(inRange(first.length, PLATFORM_LEN)).toBe(true);
  });

  it('通路（ホームに挟まれた区間）ごとに角が 2〜4 回ある', () => {
    const { segments } = generateCourse(11, 1);
    const runs = [];
    let arcsInRun = 0;
    for (const seg of segments) {
      if (seg.kind === 'arc') arcsInRun++;
      if (seg.zone === 'platform' && arcsInRun > 0) {
        runs.push(arcsInRun);
        arcsInRun = 0;
      }
    }
    expect(runs.length).toBeGreaterThan(0);
    for (const n of runs) expect(n >= 2 && n <= 4).toBe(true);
  });
});

describe('generateCourse（1000 シードの制約）', () => {
  it('curviness 1：全シードで並び・半径・角度・向き・合計の制約を満たす', () => {
    const failures = [];
    for (let seed = 0; seed < SEED_COUNT; seed++) {
      const problems = findProblems(generateCourse(seed, 1));
      if (problems.length > 0) failures.push(`seed ${seed}: ${problems.join(', ')}`);
    }
    expect(failures).toEqual([]);
  });

  it('curviness 0.5：角度が半分になるほかは同じ制約を満たす', () => {
    const failures = [];
    for (let seed = 0; seed < SEED_COUNT; seed++) {
      const problems = findProblems(generateCourse(seed, 0.5), 0.5);
      if (problems.length > 0) failures.push(`seed ${seed}: ${problems.join(', ')}`);
    }
    expect(failures).toEqual([]);
  });

  it('すべてのシードに通路（zone が corridor）の直線と角がある', () => {
    for (let seed = 0; seed < SEED_COUNT; seed++) {
      const { segments } = generateCourse(seed, 1);
      expect(segments.some((s) => s.zone === 'corridor' && s.kind === 'straight')).toBe(true);
      expect(segments.some((s) => s.zone === 'corridor' && s.kind === 'arc')).toBe(true);
    }
  });

  it('角は約 70% が 90°、残りが 45°（curviness 1）', () => {
    const arcs = allSegments(1).filter((s) => s.kind === 'arc');
    const wide = arcs.filter((s) => Math.abs(Math.abs(s.turn ?? 0) - 90 * DEG) < EPS).length;
    const ratio = wide / arcs.length;
    expect(ratio).toBeGreaterThan(0.65);
    expect(ratio).toBeLessThan(0.75);
  });
});
