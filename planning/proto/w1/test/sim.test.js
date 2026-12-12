// 群衆の移動・跡の生成・踏んだ判定（core/sim.js）の振る舞いを確かめる
import { describe, expect, it } from 'vitest';
import {
  CATCH_GAP,
  CLUE,
  DEFAULT_TUNABLES,
  FOOT,
  ITEM_KINDS,
  ITEM_POINTS,
  REAL_ITEM,
  SIDESTEP,
  SLOW,
} from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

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

describe('犯人の接近（制限時間の終わりに CATCH_GAP へ届く）', () => {
  const dt = 1 / 30;
  const steps = Math.round(DEFAULT_TUNABLES.roundSeconds / dt); // 止まり（bodyChaos）は 0 にして犯人の速さだけを見る

  it('制限時間まで進めると、犯人との距離が CATCH_GAP ±0.2m になる', () => {
    let s = createInitialState(7);
    for (let i = 0; i < steps; i++) s = advance(s, dt, { ...DEFAULT_TUNABLES, bodyChaos: 0 });
    const gap = culpritOf(s).z - s.player.z;
    expect(s.time).toBeCloseTo(DEFAULT_TUNABLES.roundSeconds, 6);
    expect(Math.abs(gap - CATCH_GAP)).toBeLessThanOrEqual(0.2);
  });

  it('途中で犯人は後ろへ抜けず、置き直されず、距離は少しずつ縮む', () => {
    let s = createInitialState(7);
    const id = culpritOf(s).id;
    let prevGap = culpritOf(s).z - s.player.z;
    for (let i = 0; i < steps; i++) {
      s = advance(s, dt, { ...DEFAULT_TUNABLES, bodyChaos: 0 });
      const gap = culpritOf(s).z - s.player.z;
      expect(culpritOf(s).id).toBe(id);
      expect(gap).toBeGreaterThan(CATCH_GAP - 1e-6);
      expect(gap).toBeLessThanOrEqual(prevGap + 1e-9);
      prevGap = gap;
    }
  });

  it('残り時間がほぼ 0 でも暴れない：目より後ろの犯人は CATCH_GAP の手前へ押し出され、遠い犯人は止まる', () => {
    const base = createInitialState(8, { ...DEFAULT_TUNABLES, roundSeconds: 0.1 });
    const behind = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: -1 } : p)) };
    const fast = advance(behind, 0.01, { ...DEFAULT_TUNABLES, roundSeconds: 0.1 });
    expect(culpritOf(fast).z - fast.player.z).toBeCloseTo(CATCH_GAP, 9);

    const far = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: 50 } : p)) };
    const stopped = advance(far, 0.01, { ...DEFAULT_TUNABLES, roundSeconds: 0.01 });
    expect(culpritOf(stopped).z).toBeCloseTo(50, 9);
  });

  it('犯人は遠ざかっても前方へ置き直されない（群衆だけが置き直し対象）', () => {
    const base = createInitialState(8);
    const far = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: 20 } : p)) };
    const next = advance(far, dt, DEFAULT_TUNABLES);
    expect(culpritOf(next).z).toBeGreaterThan(15);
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
    // 偽物の出方の乱れ（trailJitter・trailBurst）は 0 にして、区切りごとに 1 個・時刻 k·interval を確かめる
    const t = { ...DEFAULT_TUNABLES, trailInterval: 0.25, trailJitter: 0, trailBurst: 0 };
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

describe('見抜きの累計（犯人の足元にピントを合わせ続ける）', () => {
  // テスト内の調整値は固定する（DEFAULT_TUNABLES の数値に依存しない）
  const T = { ...DEFAULT_TUNABLES, crowdCount: 1, blurStrength: 5, roundSeconds: 60 };
  const dt = 0.1;
  /** 犯人を1人だけ置き、プレイヤーは原点・焦点 focus で待つ状態 */
  const withCulprit = (culpritZ, focus) => {
    const b = createInitialState(12, T);
    return {
      ...b,
      people: [{ id: 0, kind: 'culprit', x: 0, z: culpritZ, speed: 0 }],
      trail: [],
      player: { ...b.player, x: 0, z: 0, targetX: 0, focus, clue: 0 },
    };
  };

  it('焦点を犯人の距離に合わせて進めると clue が増える', () => {
    const next = advance(withCulprit(3, 3), dt, T);
    expect(next.player.clue).toBeCloseTo(dt, 9);
  });

  it('焦点を犯人から大きく外すと clue は増えない', () => {
    const next = advance(withCulprit(3, 0.8), dt, T);
    expect(next.player.clue).toBe(0);
  });

  it('犯人が CLUE.range より遠いと clue は増えない', () => {
    const next = advance(withCulprit(CLUE.range + 1, CLUE.range + 1), dt, T);
    expect(next.player.clue).toBe(0);
  });
});

describe('犯人は自分の進路へ寄ってくる', () => {
  it('通路の端へ逃げても、犯人の横位置は少しずつ自分の進路へ近づく', () => {
    const t = { ...DEFAULT_TUNABLES, crowdCount: 5, culpritSway: 0 };
    const s0 = createInitialState(1, t);
    let s = { ...s0, player: { ...s0.player, x: SIDESTEP.maxX, targetX: SIDESTEP.maxX } };
    const gap0 = Math.abs(s.people.find((p) => p.kind === 'culprit').x - SIDESTEP.maxX);
    for (let i = 0; i < 300; i++) s = advance(s, 1 / 30, t);
    const gap1 = Math.abs(s.people.find((p) => p.kind === 'culprit').x - SIDESTEP.maxX);
    expect(gap1).toBeLessThan(Math.max(0.05, gap0 - 1));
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

describe('本物とウンコの踏み分け（T49）', () => {
  const T = DEFAULT_TUNABLES;
  /** 足（z=FOOT.ahead+0.1）に物を 1 つ置き、時刻を time にした凍結状態（dt=0 で踏ませる） */
  const onFoot = (stamp, time = 0) => {
    const b = createInitialState(12);
    const trail = [{ x: 0, z: FOOT.ahead + 0.1, bornAt: 0, ...stamp }];
    return deepFreeze({ ...b, time, people: [], trail });
  };

  it('本物を踏むと点数（ITEM_POINTS）が増え、stepped は増えず、物は消える', () => {
    const next = advance(onFoot({ kind: 'gem', fake: false }), 0, T);
    expect(next.score.points).toBe(ITEM_POINTS.gem);
    expect(next.player.stepped).toBe(0);
    expect(next.player.slowUntil).toBe(0);
    expect(next.trail).toHaveLength(0);
  });

  it('本物を 2 つ踏むと、種類ごとの点数の合計になる', () => {
    const b = createInitialState(12);
    const s = deepFreeze({
      ...b,
      people: [],
      trail: [
        { x: 0, z: FOOT.ahead + 0.1, bornAt: 0, kind: 'gem', fake: false },
        // 判定の奥の縁は +0.135m なので +0.2 は外。+0.13 に直した（円から矩形へ）
        { x: 0, z: FOOT.ahead + 0.13, bornAt: 0, kind: 'choco', fake: false },
      ],
    });
    expect(advance(s, 0, T).score.points).toBe(ITEM_POINTS.gem + ITEM_POINTS.choco);
  });

  it('ウンコ（fake）を踏むと stepped が増え、減速の終わりは time + SLOW.seconds になり、点数は増えない', () => {
    const next = advance(onFoot({ kind: 'choco', fake: true }, 5), 0, T);
    expect(next.player.stepped).toBe(1);
    expect(next.player.slowUntil).toBeCloseTo(5 + SLOW.seconds, 9);
    expect(next.score.points).toBe(0);
  });

  it('省略された fake は、ウンコ（stepped が増える）とみなす', () => {
    const next = advance(onFoot({ kind: undefined, fake: undefined }), 0, T);
    expect(next.player.stepped).toBe(1);
  });

  it('減速の途中で踏んでも終わりの時刻は延びるだけで、縮まない', () => {
    const b = createInitialState(12);
    const later = deepFreeze({
      ...onFoot({ kind: 'acorn', fake: true }, 1),
      player: { ...b.player, slowUntil: 100 },
    });
    expect(advance(later, 0, T).player.slowUntil).toBe(100);
    const earlier = deepFreeze({
      ...onFoot({ kind: 'acorn', fake: true }, 1),
      player: { ...b.player, slowUntil: 1.2 },
    });
    expect(advance(earlier, 0, T).player.slowUntil).toBeCloseTo(1 + SLOW.seconds, 9);
  });

  it('減速中は前進が SLOW.speed になり、終わったあと SLOW.recover 秒かけて 1.0 m/s に戻る', () => {
    const b = createInitialState(12);
    const at = (time) =>
      deepFreeze({ ...b, time, people: [], trail: [], player: { ...b.player, slowUntil: 11 } });
    const during = at(10);
    expect(advance(during, 0.5, T).player.z - during.player.z).toBeCloseTo(SLOW.speed * 0.5, 9);
    // 戻る途中：時刻 11.75 で (11.75 − 11) / 1.5 = 半分 → 速さは 0.8 m/s
    const middle = at(11.25);
    expect(advance(middle, 0.5, T).player.z - middle.player.z).toBeCloseTo(0.8 * 0.5, 9);
    const after = at(12.5);
    expect(advance(after, 0.5, T).player.z - after.player.z).toBeCloseTo(1.0 * 0.5, 9);
  });

  it('同じシードなら本物の配置は同じになり、別のシードでは違う（配置は前方 aheadMin〜aheadMax m、横は SIDESTEP の範囲）', () => {
    /** 本物が置かれた順の一覧（置いた時の位置を含む）。置いた瞬間の前方の距離と横位置も確かめる */
    const placements = (seed) => {
      const seen = [];
      let s = createInitialState(seed, T);
      for (let i = 0; i < 120; i++) {
        const next = advance(s, 0.5, T);
        for (const t of next.trail) {
          if (t.fake !== false || s.trail.includes(t)) continue;
          const ahead = t.z - next.player.z;
          expect(ahead).toBeGreaterThanOrEqual(REAL_ITEM.aheadMin - 1e-9);
          expect(ahead).toBeLessThanOrEqual(REAL_ITEM.aheadMax + 1e-9);
          expect(t.x).toBeGreaterThanOrEqual(SIDESTEP.minX);
          expect(t.x).toBeLessThanOrEqual(SIDESTEP.maxX);
          expect(ITEM_KINDS).toContain(t.kind);
          seen.push(`${t.bornAt}:${t.x}:${t.z}:${t.kind}`);
        }
        s = next;
      }
      return seen;
    };
    const a = placements(12);
    expect(a.length).toBeGreaterThan(0);
    expect(placements(12)).toEqual(a);
    expect(placements(13)).not.toEqual(a);
  });
});

describe('拾った・踏んだ時刻の記録（手応えの表示に使う）', () => {
  const T = { ...DEFAULT_TUNABLES, crowdCount: 1, roundSeconds: 60 };
  /** 人なし・跡は引数どおり。プレイヤーは原点 */
  const withTrail = (trail) => {
    const b = createInitialState(21, T);
    return { ...b, people: [], trail, player: { ...b.player, x: 0, z: 0, targetX: 0 } };
  };

  it('初期値は「まだ」（pickedAt・steppedAt は -1）', () => {
    const s = createInitialState(21, T);
    expect(s.player.pickedAt).toBe(-1);
    expect(s.player.steppedAt).toBe(-1);
    expect(s.player.pickedPoints).toBe(0);
  });

  it('本物を拾ったフレームで pickedAt＝その時刻、pickedPoints＝そのフレームで得た点数', () => {
    const s = withTrail([{ x: 0, z: FOOT.ahead + 0.45, bornAt: 0, kind: 'curry', fake: false }]);
    const next = advance(s, 0.5, T);
    expect(next.player.pickedAt).toBeCloseTo(0.5, 9);
    expect(next.player.pickedPoints).toBe(ITEM_POINTS.curry);
    expect(next.score.points).toBe(ITEM_POINTS.curry);
    expect(next.player.steppedAt).toBe(-1);
  });

  it('ウンコを踏んだフレームで steppedAt＝その時刻。拾った記録は変わらない', () => {
    const s = withTrail([{ x: 0, z: FOOT.ahead + 0.45, bornAt: 0, kind: 'choco', fake: true }]);
    const next = advance(s, 0.5, T);
    expect(next.player.steppedAt).toBeCloseTo(0.5, 9);
    expect(next.player.pickedAt).toBe(-1);
  });

  it('何も踏まないフレームでは、前に記録した時刻と点数をそのまま残す', () => {
    const s = withTrail([{ x: 0, z: FOOT.ahead + 0.45, bornAt: 0, kind: 'gem', fake: false }]);
    const picked = advance(s, 0.5, T);
    const later = advance(picked, 0.5, T);
    expect(later.player.pickedAt).toBeCloseTo(0.5, 9);
    expect(later.player.pickedPoints).toBe(ITEM_POINTS.gem);
  });

  it('同じフレームで拾い、踏んだときは両方の時刻が記録される', () => {
    const s = withTrail([
      { x: 0, z: FOOT.ahead + 0.45, bornAt: 0, kind: 'gem', fake: false },
      { x: 0, z: FOOT.ahead + 0.5, bornAt: 0, kind: 'choco', fake: true },
    ]);
    const next = advance(s, 0.5, T);
    expect(next.player.pickedAt).toBeCloseTo(0.5, 9);
    expect(next.player.steppedAt).toBeCloseTo(0.5, 9);
  });
});
