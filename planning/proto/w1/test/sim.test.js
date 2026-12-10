// 群衆の移動・跡の生成・踏んだ判定（core/sim.js）の振る舞いを確かめる
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, SIDESTEP } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

describe('群衆の移動（advance）', () => {
  it('時間が進み、各人は speed×dt、プレイヤーは 1.0 m/s で前へ進む', () => {
    // 人同士が近いと間隔の規則で詰まるため、離れた2人で確かめる（既定値は自動調整で変わる）
    const t = { ...DEFAULT_TUNABLES, crowdCount: 2 };
    const base = createInitialState(5, t);
    const s = { ...base, people: base.people.map((p, i) => ({ ...p, x: i * 2 - 1, z: 4 + i * 3 })) };
    const dt = 0.5;
    const next = advance(s, dt, t);
    expect(next.time).toBeCloseTo(s.time + dt, 9);
    expect(next.player.z).toBeCloseTo(s.player.z + 1.0 * dt, 9);
    s.people.forEach((p, i) => {
      expect(next.people[i].z).toBeCloseTo(p.z + p.speed * dt, 9);
    });
  });
});

describe('跡の生成', () => {
  it('犯人だけが trailInterval ごとに跡を出し、群衆は跡を出さない', () => {
    const s = { ...createInitialState(9), trail: [] };
    // dt を 0.25 にすると trailInterval（0.25）の境目がずれず、1 秒で 4 個になる
    // 犯人は横に揺れるので、各跡はその時点の犯人の足元にある
    let next = s;
    /** @type {{ x: number, z: number }[]} */
    const feet = [];
    const t = { ...DEFAULT_TUNABLES, trailInterval: 0.25 };
    for (let i = 0; i < 4; i++) {
      next = advance(next, 0.25, t);
      feet.push({ x: culpritOf(next).x, z: culpritOf(next).z });
    }
    expect(next.trail).toHaveLength(4);
    next.trail.forEach((stamp, i) => {
      expect(stamp.x).toBeCloseTo(feet[i].x, 9);
      expect(stamp.z).toBeCloseTo(feet[i].z, 9);
    });
    expect(next.trail.map((t) => t.bornAt)).toEqual([0.25, 0.5, 0.75, 1]);
  });
});

describe('踏んだ判定', () => {
  it('足元から 0.25m 以内の跡を踏んだ数だけ stepped が増え、同じ跡は二度数えない', () => {
    const base = createInitialState(2);
    const s = {
      ...base,
      people: [],
      trail: [
        { x: 0, z: 0.1, bornAt: 0 },
        { x: 0, z: 0.2, bornAt: 0 },
        { x: 0, z: 0.5, bornAt: 0 },
      ],
    };
    const once = advance(s, 0, DEFAULT_TUNABLES);
    expect(once.player.stepped).toBe(2);
    expect(once.trail).toHaveLength(1);
    const twice = advance(once, 0, DEFAULT_TUNABLES);
    expect(twice.player.stepped).toBe(2);
  });
  it('プレイヤーより 2m 以上後ろになった人は前方に配置し直し、人数は変わらない', () => {
    const base = createInitialState(4);
    const s = { ...base, player: { ...base.player, z: 10 }, trail: [], people: [] };
    const lagging = { id: 0, kind: 'crowd', x: 0, z: 7, speed: 1 };
    const withLag = { ...s, people: [lagging] };
    const next = advance(withLag, 0.01, DEFAULT_TUNABLES);
    expect(next.people).toHaveLength(1);
    expect(next.people[0].z).toBeGreaterThan(next.player.z + 2);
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
  it('targetX へ SIDESTEP.speed×dt ずつ近づき、行き過ぎない', () => {
    const s1 = advance(alone(0, 1), 0.1, DEFAULT_TUNABLES);
    expect(s1.player.x).toBeCloseTo(SIDESTEP.speed * 0.1, 9);
    const s2 = advance(alone(0, 0.1), 1, DEFAULT_TUNABLES);
    expect(s2.player.x).toBeCloseTo(0.1, 9);
    const s3 = advance(alone(0, -1), 0.1, DEFAULT_TUNABLES);
    expect(s3.player.x).toBeCloseTo(-SIDESTEP.speed * 0.1, 9);
  });
  it('横へずれれば、同じ列の跡を踏まない（移動後の位置で判定）', () => {
    const trail = [{ x: 0, z: 0.05, bornAt: 0 }];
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
