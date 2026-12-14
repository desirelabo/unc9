// 群衆の移動（advance）と、よける操作（targetX への横移動）の振る舞いを確かめる（core/sim.js）。
// 犯人・踏んだ判定・本物とウンコは sim-culprit / sim-step / sim-item の各テストへ分けた。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

describe('群衆の移動（advance）', () => {
  it('時間が進み、群衆の各人は speed×dt、プレイヤーは 1.0 m/s で前へ進む', () => {
    // 人同士が近いと間隔の規則で詰まるため、離れた2人で確かめる（既定値は自動調整で変わる）
    // 犯人の速さは sim が決めるため、ここでは群衆だけを見る（犯人は下の「犯人の接近」で確かめる）
    const t = { ...DEFAULT_TUNABLES, crowdCount: 2 };
    const base = createInitialState(5, t);
    const s = { ...base, people: base.people.map((p, i) => ({ ...p, x: i * 2 - 1, z: 4 + i * 3 })) };
    const dt = 0.5;
    const next = advance(s, dt, t);
    expect(next.time).toBeCloseTo(s.time + dt, 9);
    expect(next.player.z).toBeCloseTo(s.player.z + 1.0 * dt, 9);
    s.people.forEach((p, i) => {
      if (p.kind === 'crowd') expect(next.people[i].z).toBeCloseTo(p.z + p.speed * dt, 9);
    });
  });
});

describe('引数の状態を変えない', () => {
  it('凍結した状態を渡しても例外にならず、元の状態は変わらない', () => {
    const s = deepFreeze(createInitialState(3));
    const before = structuredClone(s);
    expect(() => advance(s, 0.3, DEFAULT_TUNABLES)).not.toThrow();
    expect(s).toEqual(before);
  });
});

describe('よける操作（targetX への横移動）', () => {
  const alone = (x, targetX) => {
    const b = createInitialState(6);
    return { ...b, people: [], trail: [], player: { ...b.player, x, targetX } };
  };
  it('targetX へ加速・減速をつけて近づき、行き過ぎない（1/60 秒刻み）', () => {
    let s = alone(0, 1);
    let max = 0;
    for (let i = 0; i < 120; i++) {
      s = advance(s, 1 / 60, DEFAULT_TUNABLES);
      max = Math.max(max, s.player.x);
    }
    expect(s.player.x).toBeCloseTo(1, 3);
    expect(max).toBeLessThanOrEqual(1 + 0.02);
  });
  it('横へずれれば、同じ列の跡を踏まない（移動後の位置で判定）', () => {
    const trail = [{ x: 0, z: FOOT.ahead + 0.05, bornAt: 0 }];
    const base = alone(0, 0);
    const stay = advance({ ...base, trail }, 0.1, DEFAULT_TUNABLES);
    expect(stay.player.stepped).toBe(1);
    const moved = advance(
      { ...base, trail, player: { ...base.player, x: 0.5, targetX: 0.5 } },
      0.1,
      DEFAULT_TUNABLES,
    );
    expect(moved.player.stepped).toBe(0);
  });
});
