// 横の動き（lateral）が、押している間は止まらず、離すと滑らかに止まり、指の目標に行き過ぎずついてくることを確かめる
import { describe, expect, it } from 'vitest';
import { SIDESTEP } from '../src/core/constants.js';
import { lateral } from '../src/core/wander.js';

/** 1 フレームの時間 [s]（60fps） */
const DT = 1 / 60;

/**
 * 横の状態を n フレーム進める。steer を与えると押している向きを保ったまま進める。
 * @param {{ x: number, vx?: number, targetX: number, steer?: number }} p
 * @param {number} n
 * @param {-1 | 0 | 1} [steer]
 */
function frames(p, n, steer = p.steer ?? 0) {
  let cur = { ...p, steer };
  for (let i = 0; i < n; i++) cur = { ...cur, ...lateral(cur, DT) };
  return cur;
}

describe('横の動き（lateral）：キーを押している間', () => {
  it('(a) 押し始めた最初のフレームから x が増え、0.15 秒以内に速さが keySpeed の 9 割以上になる', () => {
    const p = { x: -1, vx: 0, targetX: -1, steer: 1 };
    const first = lateral(p, DT);
    expect(first.x).toBeGreaterThan(p.x);

    let cur = { ...p, ...first };
    let reached = cur.vx >= 0.9 * SIDESTEP.keySpeed ? 1 : 0;
    for (let i = 1; i < 9 && !reached; i++) {
      cur = { ...cur, ...lateral(cur, DT) };
      reached = cur.vx >= 0.9 * SIDESTEP.keySpeed ? 1 : 0;
    }
    expect(reached).toBe(1);
  });

  it('(a) 押している 1 秒間、x は毎フレーム止まらずに増え続ける（止まる時間がない）', () => {
    let cur = { x: -2, vx: 0, targetX: -2, steer: 1 };
    let stalled = 0;
    for (let i = 0; i < 60; i++) {
      const before = cur.x;
      cur = { ...cur, ...lateral(cur, DT) };
      if (cur.x <= before) stalled++;
    }
    expect(stalled).toBe(0);
    expect(cur.vx).toBeCloseTo(SIDESTEP.keySpeed, 1);
  });
});

describe('横の動き（lateral）：離したとき', () => {
  it('(b) steer 0 にしてから 0.3 秒以内に止まり、離してから止まるまでの距離は 0.3m 以下', () => {
    const holding = frames({ x: 0, vx: 0, targetX: 0 }, 30, 1);
    const released = { ...holding, steer: 0 };

    let cur = released;
    for (let i = 0; i < 18 && !(cur.vx === 0 && cur.x === cur.targetX); i++) {
      cur = { ...cur, ...lateral(cur, DT) };
    }
    expect(cur.vx === 0 && cur.x === cur.targetX).toBe(true);
    expect(Math.abs(cur.x - holding.x)).toBeLessThanOrEqual(0.3);
  });
});

describe('横の動き（lateral）：指の目標（moveTo）', () => {
  it('(c) 1m 先へ：0.3 秒以内に 0.01m 以内に着き、行き過ぎは 0.02m 以下', () => {
    let cur = { x: 0, vx: 0, targetX: 1, steer: 0 };
    let arrivedAt = -1;
    let maxX = cur.x;
    for (let i = 1; i <= 18; i++) {
      cur = { ...cur, ...lateral(cur, DT) };
      maxX = Math.max(maxX, cur.x);
      if (arrivedAt < 0 && Math.abs(cur.x - 1) <= 0.01) arrivedAt = i;
    }
    expect(arrivedAt).toBeGreaterThan(0);
    expect(maxX - 1).toBeLessThanOrEqual(0.02);
  });
});

describe('横の動き（lateral）：加速度と端', () => {
  it('(d) どのフレームでも vx の変化は accel × dt 以下（押す・離す・目標を飛ばす を混ぜても）', () => {
    const limit = SIDESTEP.accel * DT + 1e-12;
    let cur = { x: 0, vx: 0, targetX: 0, steer: 0 };
    const plan = [
      { n: 40, steer: 1 },
      { n: 25, steer: 0 },
      { n: 60, steer: -1 },
      { n: 20, steer: 0 },
      { n: 40, steer: 1 },
    ];
    let maxDv = 0;
    for (const { n, steer } of plan) {
      for (let i = 0; i < n; i++) {
        cur = { ...cur, steer };
        const next = { ...cur, ...lateral(cur, DT) };
        maxDv = Math.max(maxDv, Math.abs(next.vx - cur.vx));
        cur = next;
      }
    }
    cur = { ...cur, targetX: -1.5, steer: 0 };
    for (let i = 0; i < 120; i++) {
      const next = { ...cur, ...lateral(cur, DT) };
      maxDv = Math.max(maxDv, Math.abs(next.vx - cur.vx));
      cur = next;
    }
    expect(maxDv).toBeLessThanOrEqual(limit);
  });

  it('(e) 端（maxX）に向けて押し続けても maxX を超えない', () => {
    let cur = { x: 2.5, vx: 0, targetX: 2.5, steer: 1 };
    let worst = cur.x;
    for (let i = 0; i < 300; i++) {
      cur = { ...cur, ...lateral(cur, DT) };
      worst = Math.max(worst, cur.x);
    }
    expect(worst).toBeLessThanOrEqual(SIDESTEP.maxX + 1e-12);
    expect(cur.targetX).toBe(SIDESTEP.maxX);
  });

  it('古い状態（vx・steer が無い）も 0 として扱い、例外にならない', () => {
    const next = lateral({ x: 0, targetX: 0.5 }, DT);
    expect(Number.isFinite(next.x)).toBe(true);
    expect(next.x).toBeGreaterThan(0);
  });
});
