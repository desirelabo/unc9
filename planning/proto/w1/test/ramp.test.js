// rampTunables・rampSummary（ラウンドごとの難しさ変化）のテスト（AIS-5）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { RAMP, rampSummary, rampTunables } from '../src/core/ramp.js';
import { TUNABLE_RANGES } from '../src/core/tunables.js';

describe('rampTunables', () => {
  it('(a) ラウンド 1 は base と完全に一致し、base は変わらない', () => {
    const base = { ...DEFAULT_TUNABLES };
    const snap = structuredClone(base);
    const r1 = rampTunables(base, 1);
    expect(r1).toEqual(base);
    expect(r1).not.toBe(base);
    expect(base).toEqual(snap);
  });

  it('(b) ラウンドが進むほど printStride は単調に減り、下限 0.7 で止まる', () => {
    let prev = rampTunables(DEFAULT_TUNABLES, 1).printStride;
    for (let r = 2; r <= 20; r++) {
      const cur = rampTunables(DEFAULT_TUNABLES, r).printStride;
      expect(cur).toBeLessThanOrEqual(prev);
      expect(cur).toBeGreaterThanOrEqual(RAMP.printStrideMin);
      prev = cur;
    }
    expect(rampTunables(DEFAULT_TUNABLES, 20).printStride).toBe(RAMP.printStrideMin);
  });

  it('(c) clueSeconds は単調に増え、上限（RAMP.clueSecondsMax と TUNABLE_RANGES の小さい方）で止まる', () => {
    const cap = Math.min(RAMP.clueSecondsMax, TUNABLE_RANGES.clueSeconds.max);
    let prev = rampTunables(DEFAULT_TUNABLES, 1).clueSeconds;
    for (let r = 2; r <= 20; r++) {
      const cur = rampTunables(DEFAULT_TUNABLES, r).clueSeconds;
      expect(cur).toBeGreaterThanOrEqual(prev);
      expect(cur).toBeLessThanOrEqual(cap);
      prev = cur;
    }
    expect(rampTunables(DEFAULT_TUNABLES, 20).clueSeconds).toBe(cap);
  });

  it('(d) itemGoal はラウンド 1・2 が基準、3・4 が +1、5・6 が +2、上限 6 で止まる', () => {
    const base = DEFAULT_TUNABLES;
    expect(rampTunables(base, 1).itemGoal).toBe(base.itemGoal);
    expect(rampTunables(base, 2).itemGoal).toBe(base.itemGoal);
    expect(rampTunables(base, 3).itemGoal).toBe(base.itemGoal + 1);
    expect(rampTunables(base, 4).itemGoal).toBe(base.itemGoal + 1);
    expect(rampTunables(base, 5).itemGoal).toBe(base.itemGoal + 2);
    expect(rampTunables(base, 6).itemGoal).toBe(base.itemGoal + 2);
    expect(rampTunables(base, 7).itemGoal).toBe(RAMP.itemGoalMax);
    expect(rampTunables(base, 20).itemGoal).toBe(RAMP.itemGoalMax);
  });

  it('(e) culpritSway は単調に増え、基準の 2 倍（かつ TUNABLE_RANGES 上限以内）で止まる', () => {
    const smallBase = { ...DEFAULT_TUNABLES, culpritSway: 0.5 };
    let prev = rampTunables(smallBase, 1).culpritSway;
    for (let r = 2; r <= 15; r++) {
      const cur = rampTunables(smallBase, r).culpritSway;
      expect(cur).toBeGreaterThanOrEqual(prev);
      expect(cur).toBeLessThanOrEqual(smallBase.culpritSway * RAMP.culpritSwayMaxMul);
      prev = cur;
    }
    expect(rampTunables(smallBase, 15).culpritSway).toBe(smallBase.culpritSway * RAMP.culpritSwayMaxMul);
    const cap = Math.min(
      DEFAULT_TUNABLES.culpritSway * RAMP.culpritSwayMaxMul,
      TUNABLE_RANGES.culpritSway.max,
    );
    expect(rampTunables(DEFAULT_TUNABLES, 30).culpritSway).toBe(cap);
  });

  it('(f) 変えた値がすべて調整値の範囲内（ラウンド 1〜100）', () => {
    const keys = /** @type {const} */ ([
      'printStride',
      'clueSeconds',
      'itemGoal',
      'culpritSway',
      'crossRate',
    ]);
    for (let r = 1; r <= 100; r++) {
      const t = rampTunables(DEFAULT_TUNABLES, r);
      for (const k of keys) {
        expect(t[k]).toBeGreaterThanOrEqual(TUNABLE_RANGES[k].min);
        expect(t[k]).toBeLessThanOrEqual(TUNABLE_RANGES[k].max);
      }
    }
  });

  it('(g) round が 0・-3・NaN・2.7 のとき、1・1・1・2 として扱う', () => {
    const r1 = rampTunables(DEFAULT_TUNABLES, 1);
    const r2 = rampTunables(DEFAULT_TUNABLES, 2);
    expect(rampTunables(DEFAULT_TUNABLES, 0)).toEqual(r1);
    expect(rampTunables(DEFAULT_TUNABLES, -3)).toEqual(r1);
    expect(rampTunables(DEFAULT_TUNABLES, Number.NaN)).toEqual(r1);
    expect(rampTunables(DEFAULT_TUNABLES, 2.7)).toEqual(r2);
  });

  it('(h) 変えない値（crowdCount・stepLimit など）はすべてのラウンドで base のまま', () => {
    const changed = new Set([
      'printStride',
      'clueSeconds',
      'itemGoal',
      'culpritSway',
      'crossRate',
      'designateSeconds',
    ]);
    const unchangedKeys = Object.keys(DEFAULT_TUNABLES).filter((k) => !changed.has(k));
    for (const r of [1, 2, 5, 10, 50]) {
      const t = rampTunables(DEFAULT_TUNABLES, r);
      for (const k of unchangedKeys) expect(t[k]).toBe(DEFAULT_TUNABLES[k]);
    }
  });
});

describe('rampSummary', () => {
  it('(i) rampSummary(1) は「1 面」、rampSummary(3) に「3 面」と変化した値が含まれる', () => {
    expect(rampSummary(1)).toBe('1 面');
    expect(rampSummary(0)).toBe('1 面');
    expect(rampSummary(Number.NaN)).toBe('1 面');
    const s3 = rampSummary(3);
    expect(s3).toContain('3 面');
    expect(s3).toContain(`${rampTunables(DEFAULT_TUNABLES, 3).clueSeconds} 秒`);
    expect(s3).toContain(`${rampTunables(DEFAULT_TUNABLES, 3).itemGoal} 個`);
  });
});

describe('rampTunables の crossRate（横断歩行者）', () => {
  it('基準が 0 ならどのラウンドでも 0 のまま', () => {
    for (const r of [1, 3, 10, 50]) expect(rampTunables(DEFAULT_TUNABLES, r).crossRate).toBe(0);
  });

  it('基準が正なら、単調に増えて RAMP.crossRateMax で止まり、ラウンド 1 は基準のまま', () => {
    const base = { ...DEFAULT_TUNABLES, crossRate: 0.05 };
    expect(rampTunables(base, 1).crossRate).toBe(0.05);
    let prev = 0.05;
    for (let r = 2; r <= 30; r++) {
      const cur = rampTunables(base, r).crossRate;
      expect(cur).toBeGreaterThanOrEqual(prev);
      expect(cur).toBeLessThanOrEqual(RAMP.crossRateMax);
      prev = cur;
    }
    expect(rampTunables(base, 30).crossRate).toBe(RAMP.crossRateMax);
    expect(rampTunables({ ...base, crossRate: 0.3 }, 5).crossRate).toBe(0.3);
  });
});

describe('rampTunables の designateSeconds（指名時間・AIS-15）', () => {
  it('基準 30 で 1 面＝30、2 面＝28、10 面＝12（下限）、それ以降も下限で止まる', () => {
    const base = { ...DEFAULT_TUNABLES, designateSeconds: 30 };
    expect(rampTunables(base, 1).designateSeconds).toBe(30);
    expect(rampTunables(base, 2).designateSeconds).toBe(28);
    expect(rampTunables(base, 10).designateSeconds).toBe(RAMP.designateSecondsMin);
    expect(rampTunables(base, 10).designateSeconds).toBe(12);
    expect(rampTunables(base, 25).designateSeconds).toBe(12);
  });

  it('基準 0（指名なし）はどのラウンドでも常に 0 のまま', () => {
    const base = { ...DEFAULT_TUNABLES, designateSeconds: 0 };
    for (const r of [1, 2, 10, 50]) {
      expect(rampTunables(base, r).designateSeconds).toBe(0);
    }
  });

  it('範囲（0〜60）に収まり、他の項目は今までと同じで、入力を書き換えない', () => {
    const base = { ...DEFAULT_TUNABLES, designateSeconds: 30 };
    const snap = structuredClone(base);
    const prev = rampTunables(DEFAULT_TUNABLES, 4);
    const next = rampTunables(base, 4);

    // 入力が不変であること
    expect(base).toEqual(snap);
    // 他の項目が今までと同じであること（指名時間は基準値が違うので除く。既定は 15 秒）
    for (const k of Object.keys(DEFAULT_TUNABLES)) {
      if (k === 'designateSeconds') continue;
      expect(next[k]).toBe(prev[k]);
    }
    // 範囲 0〜60 に収まること（上限超過・下限未満の基準値でも安全）
    expect(rampTunables({ ...DEFAULT_TUNABLES, designateSeconds: 70 }, 2).designateSeconds).toBe(60);
    expect(rampTunables({ ...DEFAULT_TUNABLES, designateSeconds: 10 }, 5).designateSeconds).toBe(10);
  });

  it('rampSummary に「指名の時間が N 秒に」が含まれる（基準 0 では含まれない）', () => {
    const withDesignate = { ...DEFAULT_TUNABLES, designateSeconds: 30 };
    const withoutDesignate = { ...DEFAULT_TUNABLES, designateSeconds: 0 };
    expect(rampSummary(2, withDesignate)).toContain('指名の時間が 28 秒に');
    expect(rampSummary(10, withDesignate)).toContain('指名の時間が 12 秒に');
    expect(rampSummary(2, withoutDesignate)).not.toContain('指名の時間');
  });
});
