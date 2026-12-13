// 犯人の跡（歩いた距離ごと。culprit-trail.js を advance 経由で確かめる）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

describe('跡の生成（犯人が歩いた距離ごと）', () => {
  it('犯人が歩いた距離に応じて跡が増え、跡は犯人の通った位置（z は歩幅の整数倍）にあり、群衆は跡を出さない', () => {
    const t = { ...DEFAULT_TUNABLES, printStride: 0.65, bodyChaos: 0 };
    let next = { ...createInitialState(9, t), trail: [] };
    const z0 = culpritOf(next).z;
    for (let i = 0; i < 80; i++) next = advance(next, 0.25, t);
    const walked = culpritOf(next).z - z0;
    const marks = next.trail.filter((m) => m.fake !== false); // 本物の物（fake false）は別に出る
    expect(marks.length).toBeGreaterThan(0);
    // 古い跡は後ろへ消えるので、残りは歩いた距離から決まる個数以下
    expect(marks.length).toBeLessThanOrEqual(Math.floor(walked / 0.65) + 1);
    for (const stamp of marks) {
      expect(['poop', 'print']).toContain(stamp.form);
      expect(stamp.z / 0.65).toBeCloseTo(Math.round(stamp.z / 0.65), 6);
    }
  });

  it('歩幅を大きくすると、同じ時間でできる跡が少なくなる', () => {
    const count = (printStride) => {
      const t = { ...DEFAULT_TUNABLES, printStride, bodyChaos: 0 };
      let s = {
        ...createInitialState(9, t),
        trail: [],
        player: { ...createInitialState(9, t).player, x: 99 },
      };
      for (let i = 0; i < 60; i++) s = advance({ ...s, player: { ...s.player, z: 0, x: 99 } }, 0.25, t);
      return s.trail.filter((m) => m.fake !== false).length;
    };
    expect(count(0.4)).toBeGreaterThan(count(1.6));
  });
});
