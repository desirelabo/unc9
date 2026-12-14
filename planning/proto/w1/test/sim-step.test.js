// 踏んだ判定（core/sim.js）：足の矩形の中の跡、移動後の位置での判定、半径 3m の円弧コースでの見え方。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

describe('踏んだ判定', () => {
  it('足の矩形の中の跡を踏んだ数だけ stepped が増え、同じ跡は二度数えない', () => {
    const base = createInitialState(2);
    const s = {
      ...base,
      people: [],
      trail: [
        { x: 0, z: FOOT.ahead + 0.1, bornAt: 0 },
        // 判定は足の矩形（奥の縁は +depthHalf＝+0.135m）。+0.2 は外なので +0.13 に直した（半径 0.25m の円の前提をやめた）
        { x: 0, z: FOOT.ahead + 0.13, bornAt: 0 },
        { x: 0, z: FOOT.ahead + 0.5, bornAt: 0 },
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

describe('半径 3m の円弧コースでの踏んだ判定（目から見た矩形で測る）', () => {
  // 半径 3m・90 度の右カーブ。足元は内側の車線（x = 1）にいる。弧の上の距離ではなく、目から見た前後・横で測る
  const course = { segments: [{ kind: 'arc', length: (3 * Math.PI) / 2, turn: Math.PI / 2 }] };
  const eye = { s: 0, x: 1 };
  /** 車線 x の上で、目から見た奥行きが dz になる弧長（二分法） */
  const sAtDepth = (dz, x) => {
    let lo = 0;
    let hi = 3;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (toCamera(course, eye, mid, x).dz < dz) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  /** 目から見て真正面（横 0）・奥行き dz の床の位置。目から見た横を繰り返し直して 0 に近づける */
  const frontAt = (dz) => {
    let x = eye.x;
    for (let i = 0; i < 8; i++) x -= toCamera(course, eye, sAtDepth(dz, x), x).x;
    return { x, z: sAtDepth(dz, x) };
  };
  /** 目から見て奥行き dz・横 0 の跡を 1 つ置いた、dt=0 の 1 フレームで踏んだ数 */
  const stepsAtDepth = (dz) => {
    const b = createInitialState(2);
    const { x, z } = frontAt(dz);
    const player = { ...b.player, z: eye.s, x: eye.x, targetX: eye.x, footOffset: 0, footTarget: 0 };
    const trail = [{ x, z, bornAt: 0 }];
    return advance({ ...b, course, people: [], trail, player }, 0, DEFAULT_TUNABLES).player.stepped;
  };

  it('目から見た奥行き footDepth+0.13m の跡は踏み、+0.14m は踏まない（弧の上の距離ではない）', () => {
    expect(stepsAtDepth(FOOT.ahead + 0.13)).toBe(1);
    expect(stepsAtDepth(FOOT.ahead + 0.14)).toBe(0);
  });
});
