// 偽物（跡）の出方の乱れ（trailJitter：落とす時刻のずれ・落とさない、trailBurst：まとめ落ち）を確かめる（core/sim.js の culpritTrail）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const DT = 1 / 30;
/** 群衆は犯人だけ、制限時間は長く（犯人がプレイヤーに追いつかず、跡が踏まれても数えられる）、区切りは 1 秒 */
const BASE = { ...DEFAULT_TUNABLES, crowdCount: 1, roundSeconds: 120, trailInterval: 1 };

/**
 * 犯人が落とした跡を、生まれた瞬間にすべて集める（その後に踏まれて消えても数える）。本物の物体は数えない。
 * @param {number} seed
 * @param {Partial<import('../src/core/types.js').Tunables>} over
 * @param {number} seconds
 * @returns {import('../src/core/types.js').TrailStamp[]}
 */
function dropsOver(seed, over, seconds) {
  const t = { ...BASE, ...over };
  let s = { ...createInitialState(seed, t), trail: [] };
  /** @type {import('../src/core/types.js').TrailStamp[]} */
  const all = [];
  const seen = new Set();
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    s = advance(s, DT, t);
    for (const stamp of s.trail) {
      // 本物の物体（fake: false）は除き、犯人の跡（ウンコの擬態）だけを数える
      if (stamp.fake && !seen.has(stamp)) {
        seen.add(stamp);
        all.push(stamp);
      }
    }
  }
  return all;
}

/** 落ちた時刻（bornAt）が同じもの（同じ区切りで一緒に落ちたもの）を組にする。 @param {import('../src/core/types.js').TrailStamp[]} drops */
function groupsByTime(drops) {
  const map = new Map();
  for (const d of drops) map.set(d.bornAt, [...(map.get(d.bornAt) ?? []), d]);
  return [...map.values()];
}

describe('偽物の出方（trailJitter・trailBurst）', () => {
  it('(a) 両方 0 なら、今までどおり区切りごとに 1 個（時刻は k·interval）', () => {
    const drops = dropsOver(3, { trailJitter: 0, trailBurst: 0 }, 10.5);
    expect(drops.map((d) => d.bornAt)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('(b) trailJitter 1 なら、落とした数が区切りの数より少なく、間隔にばらつきが出る', () => {
    const drops = dropsOver(3, { trailJitter: 1, trailBurst: 0 }, 60.5);
    expect(drops.length).toBeLessThan(60);
    expect(drops.length).toBeGreaterThan(30);
    const times = drops.map((d) => d.bornAt).sort((a, b) => a - b);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    const mean = gaps.reduce((a, g) => a + g, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
    expect(sd).toBeGreaterThan(0);
  });

  it('(c) trailBurst 1 なら、すべての区切りで 2 個以上落ちる', () => {
    const groups = groupsByTime(dropsOver(3, { trailJitter: 0, trailBurst: 1 }, 20.5));
    expect(groups).toHaveLength(20);
    for (const g of groups) expect(g.length).toBeGreaterThanOrEqual(2);
  });

  it('(d) 同じ seed なら同じ並び、違う seed なら違う並び', () => {
    const sig = (drops) => drops.map((d) => [d.bornAt, d.x, d.z]);
    const a = sig(dropsOver(7, {}, 20));
    expect(sig(dropsOver(7, {}, 20))).toEqual(a);
    expect(sig(dropsOver(8, {}, 20))).not.toEqual(a);
  });

  it('(e) まとめ落ちの 2 個目・3 個目は、1 個目より 0.45m ずつ後ろに落ちる（3 個の組も出る）', () => {
    const groups = groupsByTime(dropsOver(3, { trailJitter: 0, trailBurst: 1 }, 20.5));
    expect(groups.some((g) => g.length === 3)).toBe(true);
    for (const g of groups) {
      g.forEach((d, i) => expect(d.z).toBeCloseTo(g[0].z - 0.45 * i, 9));
    }
  });
});
