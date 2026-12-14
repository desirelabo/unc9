// 群衆のふらつき（core/sim.js の crowdWander）を確かめる
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, SIDESTEP } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

describe('群衆のふらつき（crowdWander）', () => {
  // 人同士が近づかないよう、奥行きを 4m ずつ離し、速さをプレイヤーと同じにした群衆（置き直しも起きない）
  const spread = (wander, seed = 5) => {
    // 立ち止まり（bodyChaos）を切り、横の動きだけを見る（止まりは body-sim.test.js）
    const t = { ...DEFAULT_TUNABLES, crowdCount: 3, crowdWander: wander, bodyChaos: 0, itemGoal: 1e9 };
    // 本物は人の足元に出る＝群衆の道に落ちて拾うと加速して置き直しが起き、横位置が変わる。拾っても加速しないようにする
    const base = createInitialState(seed, t);
    // 犯人は押し合いが起きないよう遠くに置く
    const people = base.people.map((p, i) =>
      p.kind === 'culprit' ? { ...p, z: 60 } : { ...p, x: 0.3, z: 3 + i * 4, speed: 1 },
    );
    return { t, s: { ...base, people } };
  };
  /** 30 秒ぶん進め、各フレームの群衆の横位置を集める */
  const xsOver = (wander, seed) => {
    const { t } = spread(wander, seed);
    let { s } = spread(wander, seed);
    const rows = [];
    for (let i = 0; i < 900; i++) {
      s = advance(s, 1 / 30, t);
      rows.push(s.people.filter((p) => p.kind === 'crowd').map((p) => p.x));
    }
    return rows;
  };

  it('crowdWander 0 なら、群衆は横に動かない（まっすぐ歩く）', () => {
    for (const row of xsOver(0)) for (const x of row) expect(x).toBeCloseTo(0.3, 9);
  });

  it('crowdWander があれば横にふらつき、その幅は crowdWander の 2 倍以内で、通路の外に出ない', () => {
    const rows = xsOver(0.5);
    const all = rows.flat();
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.3);
    for (const x of all) {
      expect(Math.abs(x - 0.3)).toBeLessThanOrEqual(2 * 0.5 + 1e-9);
      expect(x).toBeGreaterThanOrEqual(SIDESTEP.minX);
      expect(x).toBeLessThanOrEqual(SIDESTEP.maxX);
    }
  });

  it('人ごとにふらつき方が違う（同じ時刻に全員が同じ向きへは動かない）', () => {
    const rows = xsOver(0.5);
    const dirs = rows.slice(1).map((row, i) => row.map((x, k) => Math.sign(x - rows[i][k])));
    expect(dirs.some((d) => new Set(d).size > 1)).toBe(true);
  });

  it('同じシードなら同じ動き、シードが違えば違う動き（乱数の列は使わない）', () => {
    expect(xsOver(0.5, 5)).toEqual(xsOver(0.5, 5));
    expect(xsOver(0.5, 6)).not.toEqual(xsOver(0.5, 5));
  });
});
