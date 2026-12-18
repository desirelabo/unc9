// 犯人の跡（ウンコ／ウンコを踏んだ足跡）を、歩いた距離ごとに作る関数（AIS-2）の検査。
import { describe, expect, it } from 'vitest';
import { DEFAULTS, printsBetween } from '../src/core/culprit-trail-steps.js';

describe('printsBetween', () => {
  it('同じ入力は同じ結果（決定的）で、seed が違えば結果が違う', () => {
    expect(printsBetween(0, 20, 0.5, 3)).toEqual(printsBetween(0, 20, 0.5, 3));
    expect(printsBetween(0, 20, 0.5, 3)).not.toEqual(printsBetween(0, 20, 0.5, 4));
  });

  it('区間をどう分けても、連結した結果は 1 回で作った結果と一致する', () => {
    const whole = printsBetween(0, 30, 0.2, 7);
    const parts2 = [...printsBetween(0, 11.3, 0.2, 7), ...printsBetween(11.3, 30, 0.2, 7)];
    const parts10 = Array.from({ length: 10 }, (_, i) => printsBetween(i * 3, (i + 1) * 3, 0.2, 7)).flat();
    expect(parts2).toEqual(whole);
    expect(parts10).toEqual(whole);
  });

  it('左右が交互で、z の間隔は歩幅', () => {
    const list = printsBetween(0, 20, 0, 1);
    list.forEach((p, i) => {
      if (i > 0) {
        expect(p.z - list[i - 1].z).toBeCloseTo(DEFAULTS.stride, 9);
        expect(p.side).toBe(-list[i - 1].side);
      }
    });
  });

  it('1 万個で、ウンコの割合は目安内・同じ形が 4 回連続しない', () => {
    const list = printsBetween(0, 10000 * DEFAULTS.stride, 0, 1);
    expect(list.length).toBe(10000);
    const share = list.filter((p) => p.form === 'poop').length / list.length;
    expect(Math.abs(share - DEFAULTS.poopRate)).toBeLessThan(0.06);
    let run = 1;
    list.forEach((p, i) => {
      run = i > 0 && p.form === list[i - 1].form ? run + 1 : 1;
      expect(run).toBeLessThanOrEqual(3);
    });
  });

  it('x の範囲：足跡は犯人の左右 ± (halfGap + jitterX)、ウンコは犯人の中心付近 ± poopJitterX', () => {
    for (const p of printsBetween(0, 200, 1.5, 2)) {
      if (p.form === 'smear') {
        expect(Math.abs(p.x - 1.5 - p.side * DEFAULTS.halfGap)).toBeLessThanOrEqual(DEFAULTS.jitterX + 1e-9);
      } else expect(Math.abs(p.x - 1.5)).toBeLessThanOrEqual(DEFAULTS.poopJitterX + 1e-9);
    }
  });

  it('進んでいない・逆戻り・数でない入力は空', () => {
    expect(printsBetween(5, 5, 0, 1)).toEqual([]);
    expect(printsBetween(5, 4, 0, 1)).toEqual([]);
    expect(printsBetween(Number.NaN, 4, 0, 1)).toEqual([]);
  });

  it('歩幅などは options で変えられ、足りない値は既定値で埋まる', () => {
    expect(printsBetween(0, 10, 0, 1, { stride: 2 }).map((p) => p.z)).toEqual([2, 4, 6, 8, 10]);
    expect(
      printsBetween(0, 10, 0, 1, { poopRate: 1 }).every((p) => p.form === 'poop' || p.form === 'smear'),
    ).toBe(true);
  });
});
