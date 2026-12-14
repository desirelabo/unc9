// 本物とウンコの踏み分け、拾った・踏んだ時刻の記録（core/sim.js）。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT, ITEM_KINDS, ITEM_POINTS, SLOW } from '../src/core/constants.js';
import { DROP_RANGE } from '../src/core/item-drop.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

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

  it('同じシードなら本物の配置は同じになり、別のシードでは違う（配置は前方 DROP_RANGE m）', () => {
    /** 本物が置かれた順の一覧（置いた時の位置を含む）。置いた瞬間の前方の距離と横位置も確かめる */
    const placements = (seed) => {
      const seen = [];
      let s = createInitialState(seed, T);
      for (let i = 0; i < 120; i++) {
        const next = advance(s, 0.5, T);
        for (const t of next.trail) {
          if (t.fake !== false || s.trail.includes(t)) continue;
          const ahead = t.z - next.player.z;
          // 人の足元（DROP_RANGE 6〜14m）に出る。落とし主の性質は item-drop.test.js
          expect(ahead).toBeGreaterThanOrEqual(DROP_RANGE.min - 1e-9);
          expect(ahead).toBeLessThanOrEqual(DROP_RANGE.max + 1e-9);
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
