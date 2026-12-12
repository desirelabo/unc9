// 踏む判定の点を足の位置（目の前 footDepth m）に移したことを確かめる（core/sim.js・core/foot.js）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT, FOOTPRINT } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

// テスト内の調整値は固定する（人はいない。跡と足だけを見る）
const T = { ...DEFAULT_TUNABLES, crowdCount: 0 };
/** 人も跡もない、原点に立つ状態 */
const base = () => ({ ...createInitialState(2, T), people: [], trail: [] });

describe('足の位置で踏む（目の前 FOOT.ahead m の床）', () => {
  it('(a) 目の前 1.25m の床の跡は、目の真下に来る前に、足の点が届いた時点で踏む', () => {
    const b = base();
    let cur = { ...b, trail: [{ x: 0, z: FOOT.ahead + 0.5, bornAt: 0 }] };
    // 足の点は z＝1.25＋歩いた距離。跡（1.75m）が判定の奥の縁（足の点 +0.135m）に入るのは歩いて約 0.365m の所
    for (let i = 0; i < 10 && cur.player.stepped === 0; i++) cur = advance(cur, 0.1, T);
    expect(cur.player.stepped).toBe(1);
    expect(cur.player.z).toBeLessThan(0.5);
  });

  it('(b) 目の真下（z＝player.z）にだけある跡は、1 秒歩いても踏まない', () => {
    const b = base();
    let cur = { ...b, trail: [{ x: 0, z: 0, bornAt: 0 }] };
    for (let i = 0; i < 10; i++) cur = advance(cur, 0.1, T);
    expect(cur.player.stepped).toBe(0);
  });

  it('(c) footTarget が 0.25 なら、1 秒で footOffset が 0.25 になり、1 フレームの変化は FOOT.speed × dt 以下', () => {
    const dt = 1 / 60;
    const b = base();
    let cur = { ...b, player: { ...b.player, footTarget: FOOT.range } };
    let maxStep = 0;
    for (let i = 0; i < 60; i++) {
      const before = cur.player.footOffset;
      cur = advance(cur, dt, T);
      maxStep = Math.max(maxStep, Math.abs(cur.player.footOffset - before));
    }
    expect(cur.player.footOffset).toBeCloseTo(FOOT.range, 9);
    expect(maxStep).toBeLessThanOrEqual(FOOT.speed * dt + 1e-12);
  });

  it('(d) footOffset が 0.25 なら足の点は目の前 1.5m。1.0m の跡は踏まず、1.5m の跡は踏む', () => {
    const b = base();
    const at = (z) => ({
      ...b,
      player: { ...b.player, footOffset: FOOT.range, footTarget: FOOT.range },
      trail: [{ x: 0, z, bornAt: 0 }],
    });
    expect(advance(at(1.0), 0, T).player.stepped).toBe(0);
    expect(advance(at(FOOT.ahead + FOOT.range), 0, T).player.stepped).toBe(1);
  });

  it('(e) 見抜き（clue）の増え方は footOffset によらず同じ', () => {
    const dt = 0.1;
    const culpritAt = (footOffset) => {
      const b = base();
      return {
        ...b,
        people: [{ id: 0, kind: 'culprit', x: 0, z: 3, speed: 0 }],
        player: { ...b.player, focus: 3, footOffset, footTarget: footOffset },
      };
    };
    const near = advance(culpritAt(0), dt, T).player.clue;
    const far = advance(culpritAt(FOOT.range), dt, T).player.clue;
    expect(near).toBeCloseTo(dt, 9);
    expect(far).toBeCloseTo(near, 9);
  });
});

describe('踏む判定は足の矩形（FOOTPRINT：奥行き ±depthHalf・横 ±halfWidth）', () => {
  /** 目の真下・横 0 の位置から、足の点より dz m 先・横 x の所に跡を 1 つ置き、dt=0 で 1 フレーム進めた踏んだ数 */
  const stepsAt = (dz, x) => {
    const b = createInitialState(2);
    const player = { ...b.player, z: 0, x: 0, targetX: 0, footOffset: 0, footTarget: 0 };
    return advance({ ...b, people: [], trail: [{ x, z: dz, bornAt: 0 }], player }, 0, DEFAULT_TUNABLES).player
      .stepped;
  };

  it('足の点の真上（前後 0・横 0）は踏む', () => {
    expect(stepsAt(FOOT.ahead, 0)).toBe(1);
  });
  it('奥の縁の内側（+0.13m）は踏み、外側（+0.14m）は踏まない', () => {
    expect(stepsAt(FOOT.ahead + 0.13, 0)).toBe(1);
    expect(stepsAt(FOOT.ahead + 0.14, 0)).toBe(0);
  });
  it('手前の縁も同じ（−0.13m は踏み、−0.14m は踏まない）', () => {
    expect(stepsAt(FOOT.ahead - 0.13, 0)).toBe(1);
    expect(stepsAt(FOOT.ahead - 0.14, 0)).toBe(0);
  });
  it('横は halfWidth の境目（内 0.29m は踏み、外 0.31m は踏まない。左右とも）', () => {
    expect(stepsAt(FOOT.ahead, 0.29)).toBe(1);
    expect(stepsAt(FOOT.ahead, 0.31)).toBe(0);
    expect(stepsAt(FOOT.ahead, -0.29)).toBe(1);
    expect(stepsAt(FOOT.ahead, -0.31)).toBe(0);
  });
  it('判定の大きさは FOOTPRINT の値どおり（奥行き ±0.135m・横 ±0.3m）', () => {
    expect(FOOTPRINT.depthHalf).toBeCloseTo(0.135, 9);
    expect(FOOTPRINT.halfWidth).toBeCloseTo(0.3, 9);
  });

  it('曲がりの中でも、目から見た前後と横（toCamera）で判定する（円弧の上の跡を格子で試す）', () => {
    // 半径 3m・90 度の右カーブ。足の点は目から見て前 footDepth・横 0 の所（弧の上の座標ではない）
    const course = { segments: [{ kind: 'arc', length: (3 * Math.PI) / 2, turn: Math.PI / 2 }] };
    const eye = { s: 0.5, x: 0.4 };
    const inside = (c) =>
      Math.abs(c.dz - FOOT.ahead) <= FOOTPRINT.depthHalf && Math.abs(c.x) <= FOOTPRINT.halfWidth;
    let hits = 0;
    let misses = 0;
    // 格子の刻みは判定の縁とぴったり重ならないようずらす（浮動小数点の境目で揺れないように）
    for (let s = eye.s + 1.0 + 0.0037; s < eye.s + 1.5; s += 0.02) {
      for (let x = 0.0 + 0.0021; x < 0.6; x += 0.1) {
        const b = createInitialState(2);
        const player = { ...b.player, z: eye.s, x: eye.x, targetX: eye.x, footOffset: 0, footTarget: 0 };
        const got = advance(
          { ...b, course, people: [], trail: [{ x, z: s, bornAt: 0 }], player },
          0,
          DEFAULT_TUNABLES,
        ).player.stepped;
        const want = inside(toCamera(course, eye, s, x)) ? 1 : 0;
        expect(got).toBe(want);
        if (want) hits++;
        else misses++;
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(misses).toBeGreaterThan(0);
  });
});
