// 群衆の間隔（core/crowd.js）の振る舞いを確かめる
import { describe, expect, it } from 'vitest';
import { CROWD_GAP, DEFAULT_TUNABLES, SIDESTEP } from '../src/core/constants.js';
import { EDGE_PUSH, EDGE_SOFT, separate } from '../src/core/crowd.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

const bounds = { minX: SIDESTEP.minX, maxX: SIDESTEP.maxX };
const person = (id, x, z, kind = 'crowd') => ({ id, kind, x, z, speed: 1 });
const run = (people, frames, dt = 1 / 60) => {
  let cur = people;
  for (let i = 0; i < frames; i++) cur = separate(cur, dt, bounds);
  return cur;
};

describe('separate（群衆の間隔）', () => {
  it('近すぎる2人は数フレームで CROWD_GAP.x 以上離れ、半分ずつ反対へずれる', () => {
    const one = separate([person(0, 0, 5), person(1, 0.1, 5)], 0.1, bounds);
    expect(one[0].x).toBeLessThan(0);
    expect(one[1].x).toBeGreaterThan(0.1);
    expect(0 - one[0].x).toBeCloseTo(one[1].x - 0.1, 9);
    const after = run([person(0, 0, 5), person(1, 0.1, 5)], 60);
    expect(after[1].x - after[0].x).toBeGreaterThanOrEqual(CROWD_GAP.x - 1e-9);
  });

  it('1フレームのずれは 1.0 m/s × dt まで。dx が 0 なら id の小さい方が左', () => {
    const dt = 0.1;
    const next = separate([person(1, 0, 5), person(0, 0, 5)], dt, bounds);
    const a = next.find((p) => p.id === 0);
    const b = next.find((p) => p.id === 1);
    expect(a.x).toBeCloseTo(-0.1, 9);
    expect(b.x).toBeCloseTo(0.1, 9);
  });

  it('犯人は x が変わらず、近い群衆の人が足りない分を全部ずれる', () => {
    const next = separate([person(0, 0, 5, 'culprit'), person(1, 0.2, 5)], 1, bounds);
    expect(next[0].x).toBe(0);
    expect(next[1].x).toBeCloseTo(CROWD_GAP.x, 9);
  });

  it('端では後ろの人が詰まり、前の人の z − CROWD_GAP.z より前に出ない', () => {
    const people = [person(0, bounds.maxX, 6), person(1, bounds.maxX, 5.5)];
    const after = run(people, 5);
    expect(after[0].z).toBe(6);
    expect(after[1].z).toBeLessThanOrEqual(6 - CROWD_GAP.z + 1e-9);
  });

  it('横の範囲 bounds の外へは出さず、引数を書き換えない', () => {
    const people = deepFreeze([person(0, bounds.maxX, 6), person(1, bounds.maxX - 0.1, 6)]);
    const next = separate(people, 0.5, bounds);
    next.forEach((p) => {
      expect(p.x).toBeLessThanOrEqual(bounds.maxX);
      expect(p.x).toBeGreaterThanOrEqual(bounds.minX);
    });
    expect(people[0].x).toBe(bounds.maxX);
  });

  it('人数 20 で 1 フレーム 1ms 未満（準備運転の後、21 回測った中央値）', () => {
    const people = Array.from({ length: 20 }, (_, i) => person(i, 0.1 * (i % 3), 5 + 0.1 * i));
    for (let i = 0; i < 5; i++) separate(people, 1 / 60, bounds); // 準備運転（最初の数回は JIT の前で遅い）
    const times = Array.from({ length: 21 }, () => {
      const t0 = performance.now();
      separate(people, 1 / 60, bounds);
      return performance.now() - t0;
    }).sort((a, b) => a - b);
    expect(times[10]).toBeLessThan(1);
  });
});

describe('advance に組み込まれた間隔', () => {
  it('60 秒進めた後、CROWD_GAP より近い組がほぼない', () => {
    // 調整値の既定は自動調整で変わるので、人数を固定して確かめる
    const t = { ...DEFAULT_TUNABLES, crowdCount: 10 };
    let s = createInitialState(7, t);
    const dt = 1 / 60;
    for (let i = 0; i < 3600; i++) s = advance(s, dt, t);
    let close = 0;
    for (const [i, a] of s.people.entries()) {
      for (const b of s.people.slice(i + 1)) {
        if (Math.abs(a.x - b.x) < CROWD_GAP.x - 0.05 && Math.abs(a.z - b.z) < CROWD_GAP.z - 0.05) close++;
      }
    }
    expect(close).toBeLessThanOrEqual(1);
  });
});

describe('separate（端の近くでは内側へ押し戻す）', () => {
  const dt = 1 / 60;
  const { minX: left, maxX: right } = bounds;

  it('(a) 端にいる群衆の 1 人は数フレームで内側へ動き、1 フレームで EDGE_PUSH×dt より多くは動かない', () => {
    let cur = [person(0, left, 5)];
    for (let i = 0; i < 5; i++) {
      const before = cur[0].x;
      cur = separate(cur, dt, bounds);
      expect(cur[0].x - before).toBeGreaterThan(0);
      expect(cur[0].x - before).toBeLessThanOrEqual(EDGE_PUSH * dt + 1e-9);
    }
    expect(cur[0].x).toBeGreaterThan(left);
    const mirror = separate([person(0, right, 5)], dt, bounds);
    expect(mirror[0].x).toBeLessThan(right);
  });

  it('(b) 端から EDGE_SOFT より内側の群衆は押されない', () => {
    const inner = [left + EDGE_SOFT + 0.05, right - EDGE_SOFT - 0.05];
    inner.forEach((x) => {
      expect(separate([person(0, x, 5)], dt, bounds)[0].x).toBe(x);
    });
  });

  it('(c) 犯人は端にいても動かない', () => {
    expect(separate([person(0, left, 5, 'culprit')], dt, bounds)[0].x).toBe(left);
    expect(separate([person(0, right, 5, 'culprit')], dt, bounds)[0].x).toBe(right);
  });

  it('(d) 引数の配列と人を書き換えない（新しい配列を返す）', () => {
    const people = deepFreeze([person(0, left, 5), person(1, right, 6)]);
    const next = separate(people, dt, bounds);
    expect(next).not.toBe(people);
    expect(people[0].x).toBe(left);
    expect(people[1].x).toBe(right);
  });
});
