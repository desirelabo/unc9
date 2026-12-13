// 拾った本物の数（score.items）。次のラウンドへ進む条件に使う。
import { describe, expect, it } from 'vitest';
import { FOOT } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';
import { advance } from '../src/core/sim.js';
import { DEFAULT_TUNABLES } from '../src/core/tunables.js';

const T = { ...DEFAULT_TUNABLES, crowdCount: 1, roundSeconds: 60 };

/** 人なし・跡は引数どおり。プレイヤーは原点 */
const withTrail = (trail) => {
  const b = createInitialState(21, T);
  return { ...b, people: [], trail, player: { ...b.player, x: 0, z: 0, targetX: 0 } };
};

describe('拾った本物の数（score.items）', () => {
  const real = { x: 0, z: FOOT.ahead + 0.45, bornAt: 0, kind: 'curry', fake: false };

  it('初期値は 0', () => {
    expect(createInitialState(21, T).score.items).toBe(0);
  });

  it('本物を 1 つ拾うと 1 増える', () => {
    expect(advance(withTrail([real]), 0.5, T).score.items).toBe(1);
  });

  it('ウンコ（擬態）を踏んでも増えない', () => {
    expect(advance(withTrail([{ ...real, fake: true }]), 0.5, T).score.items).toBe(0);
  });
});
