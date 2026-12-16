// 開始時の配置の補正：犯人より奥にいる群衆の人数を一様にばらす（SA-21・U-P10）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { FAR_MIN, placeBeyondCulprit } from '../src/core/crowd-layout.js';
import { startRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');
const beyond = (s) => s.people.filter((p) => p.kind !== 'culprit' && p.z > culpritOf(s).z).length;

describe('placeBeyondCulprit', () => {
  it('犯人は変えず、同じシードなら同じ結果になる', () => {
    const base = createInitialState(7, DEFAULT_TUNABLES);
    const a = placeBeyondCulprit(base);
    expect(culpritOf(a)).toEqual(culpritOf(base));
    expect(placeBeyondCulprit(base)).toEqual(a);
  });

  it('動かした人は、犯人より FAR_MIN 以上奥にいる', () => {
    const s = placeBeyondCulprit(createInitialState(11, DEFAULT_TUNABLES));
    const c = culpritOf(s);
    for (const p of s.people)
      if (p.kind !== 'culprit' && p.z > c.z) expect(p.z - c.z).toBeGreaterThanOrEqual(FAR_MIN);
  });

  it('犯人より奥にいる人数は 0〜全員に散り、最奥の割合は 1/人数 付近（300 シード）', () => {
    const n = DEFAULT_TUNABLES.crowdCount - 1;
    const counts = Array.from({ length: 300 }, (_, i) => beyond(startRound(i + 1, DEFAULT_TUNABLES)));
    expect(Math.min(...counts)).toBe(0);
    expect(Math.max(...counts)).toBe(n);
    const rate = counts.filter((c) => c === 0).length / counts.length;
    expect(rate).toBeGreaterThan(0.02);
    expect(rate).toBeLessThan(0.15);
  });
});
