// 微小な行動（body.js の act）：止まる区間にだけ付き、全員が同じ確率で 1〜3 を選ぶ（犯人にだけ偏らない）
import { describe, expect, it } from 'vitest';
import { bodyPose } from '../src/core/body.js';

const CHAOS = 1;
const ids = Array.from({ length: 200 }, (_, i) => i);
const times = Array.from({ length: 150 }, (_, i) => i * 0.37);

/** 全員・全時刻の act の回数（stop が 0 でない時刻だけ数える） */
function tally(pick = () => true) {
  const count = [0, 0, 0, 0];
  for (const id of ids.filter(pick)) {
    for (const t of times) {
      const b = bodyPose({ id }, { seed: 5, t }, CHAOS);
      if (b.stop > 0) count[b.act]++;
    }
  }
  return count;
}

describe('bodyPose の act', () => {
  it('bodyChaos 0 なら act は 0', () => {
    expect(bodyPose({ id: 1 }, { seed: 1, t: 3 }, 0).act).toBe(0);
  });

  it('止まっていないとき（stop 0）は act が 0', () => {
    for (const id of ids.slice(0, 30)) {
      for (const t of times) {
        const b = bodyPose({ id }, { seed: 5, t }, CHAOS);
        if (b.stop === 0 && b.crouch === 0) expect(b.act).toBe(0);
      }
    }
  });

  it('止まっているあいだは 1〜3 のどれかで、3 つがほぼ同じ割合', () => {
    const c = tally();
    expect(c[0]).toBe(0);
    const total = c[1] + c[2] + c[3];
    expect(total).toBeGreaterThan(500);
    for (const k of [1, 2, 3]) {
      expect(c[k] / total).toBeGreaterThan(0.28);
      expect(c[k] / total).toBeLessThan(0.39);
    }
  });

  it('決定的で、人 id・シード・時刻だけで決まる（kind を見ない）', () => {
    const a = bodyPose({ id: 7 }, { seed: 5, t: 12.3 }, CHAOS);
    expect(bodyPose({ id: 7, kind: 'culprit' }, { seed: 5, t: 12.3 }, CHAOS)).toEqual(a);
  });

  it('偶数 id と奇数 id で、止まる区間の割合が同じ程度（特定の人に偏らない）', () => {
    const even = tally((id) => id % 2 === 0).reduce((a, b) => a + b, 0);
    const odd = tally((id) => id % 2 === 1).reduce((a, b) => a + b, 0);
    expect(Math.abs(even - odd) / (even + odd)).toBeLessThan(0.1);
  });
});
