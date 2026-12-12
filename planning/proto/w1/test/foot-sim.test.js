// 踏む判定の点を足の位置（目の前 footDepth m）に移したことを確かめる（core/sim.js・core/foot.js）
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT } from '../src/core/constants.js';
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
    // 足の点は z＝1.25＋歩いた距離。跡（1.75m）から 0.25m 以内に入るのは歩いて約 0.3m の所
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
