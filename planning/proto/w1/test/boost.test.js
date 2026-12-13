// 本物を itemGoal 個拾うと、そのラウンドの残りは歩く速さが BOOST.factor 倍になる（sim.js の advance）。
import { describe, expect, it } from 'vitest';
import { BOOST, DEFAULT_TUNABLES } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, itemGoal: 3 };
const DT = 0.1;

/** 1 フレーム進めたあとの前進量 [m]（足は基準の位置、踏んだ跡はなし） @param {number} items */
function stepDistance(items) {
  const s = createInitialState(7, T);
  const start = { ...s, score: { ...s.score, items } };
  const next = advance(start, DT, T);
  return next.player.z - start.player.z;
}

describe('速さの倍率（BOOST）', () => {
  it('倍率は 1.5', () => {
    expect(BOOST.factor).toBe(1.5);
  });

  it('拾った数が itemGoal 未満なら、基準の速さのまま', () => {
    expect(stepDistance(T.itemGoal - 1)).toBeCloseTo(DT * 1, 6);
  });

  it('拾った数が itemGoal ちょうどになると、前進量が BOOST.factor 倍', () => {
    expect(stepDistance(T.itemGoal)).toBeCloseTo(DT * BOOST.factor, 6);
  });

  it('itemGoal を超えて拾っても、倍率は 1.5 のまま（重ならない）', () => {
    expect(stepDistance(T.itemGoal + 4)).toBeCloseTo(DT * BOOST.factor, 6);
  });
});
