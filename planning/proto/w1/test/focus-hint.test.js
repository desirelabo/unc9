// focusHint（ピントの合い具合ヒント）のテスト（AIS-12）
import { describe, expect, it } from 'vitest';
import { CLUE } from '../src/core/constants.js';
import { FOCUS_HINT_NEAR_MULT, focusHint } from '../src/core/focus-hint.js';

describe('focusHint', () => {
  it('dz が null・0・負・非有限のときは band: none、direction: 0、error: Infinity', () => {
    for (const dz of [null, 0, -1, -0.001, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(focusHint({ dz, focus: 2.5 })).toEqual({
        band: 'none',
        direction: 0,
        error: Number.POSITIVE_INFINITY,
      });
    }
  });

  it('focus が 0 以下・非有限のときも安全に band: none を返す', () => {
    for (const focus of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(focusHint({ dz: 2.5, focus })).toEqual({
        band: 'none',
        direction: 0,
        error: Number.POSITIVE_INFINITY,
      });
    }
  });

  it('error が 0.06 ちょうど（CLUE.maxDiopter）の境界は on、わずかに超えると near', () => {
    // 1/2.5 - 1/(1/0.34) = 0.4 - 0.34 = 0.06（IEEE 754 で厳密に 0.06）
    const exactOn = focusHint({ dz: 2.5, focus: 1 / 0.34 });
    expect(exactOn.error).toBe(CLUE.maxDiopter);
    expect(exactOn.band).toBe('on');
    expect(exactOn.direction).toBe(0);

    // 誤差がわずかに 0.06 を超える（0.4 - 0.339 = 0.061）
    const justNear = focusHint({ dz: 2.5, focus: 1 / 0.339 });
    expect(justNear.error).toBeGreaterThan(CLUE.maxDiopter);
    expect(justNear.band).toBe('near');
    expect(justNear.direction).toBe(-1);
  });

  it('error が 0.06 の 4 倍ちょうど（0.24）の境界は near、わずかに超えると far', () => {
    // 1/2 - 1/(1/0.26) = 0.5 - 0.26 = 0.24（IEEE 754 で厳密に 0.24 = 0.06 * 4）
    const exactNear = focusHint({ dz: 2, focus: 1 / 0.26 });
    expect(exactNear.error).toBeCloseTo(CLUE.maxDiopter * FOCUS_HINT_NEAR_MULT, 12);
    expect(exactNear.error).toBeLessThanOrEqual(CLUE.maxDiopter * FOCUS_HINT_NEAR_MULT);
    expect(exactNear.band).toBe('near');
    expect(exactNear.direction).toBe(-1);

    // 1/2 - 1/4 = 0.25 > 0.24
    const justFar = focusHint({ dz: 2, focus: 4 });
    expect(justFar.error).toBeCloseTo(0.25, 12);
    expect(justFar.band).toBe('far');
    expect(justFar.direction).toBe(-1);
  });

  it('direction の符号：犯人が焦点より遠い（焦点を上げる）なら +1、近い（下げる）なら -1、on なら 0', () => {
    // 犯人 4m、焦点 1.5m → もっと遠く（焦点を上げる）→ +1
    const needFarther = focusHint({ dz: 4, focus: 1.5 });
    expect(needFarther.direction).toBe(1);
    expect(needFarther.band).toBe('far');
    expect(needFarther.error).toBeCloseTo(Math.abs(1 / 4 - 1 / 1.5), 12);

    // 犯人 3m、焦点 2.4m → 誤差 |1/3 - 1/2.4| = 0.0833...（near）→ もっと遠く → +1
    const nearFarther = focusHint({ dz: 3, focus: 2.4 });
    expect(nearFarther.band).toBe('near');
    expect(nearFarther.direction).toBe(1);

    // 犯人 2m、焦点 3.5m → もっと近く（焦点を下げる）→ -1
    const needCloser = focusHint({ dz: 2, focus: 3.5 });
    expect(needCloser.direction).toBe(-1);
    expect(needCloser.band).toBe('near');

    // 完全一致 → on・direction 0・error 0
    const exact = focusHint({ dz: 3, focus: 3 });
    expect(exact).toEqual({ band: 'on', direction: 0, error: 0 });
  });

  it('純粋関数：入力を書き換えず、同じ入力は常に同じ結果を返す', () => {
    const q = Object.freeze({ dz: 3.2, focus: 2.0 });
    const a = focusHint(q);
    const b = focusHint(q);
    expect(a).toEqual(b);
    expect(q).toEqual({ dz: 3.2, focus: 2.0 });
  });
});
