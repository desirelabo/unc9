// 人が bodyPose に従って立ち止まる（core/sim.js の moveCrowd）を確かめる
import { describe, expect, it } from 'vitest';
import { bodyPose } from '../src/core/body.js';
import { CATCH_GAP, CORRIDOR, DEFAULT_TUNABLES, SIDESTEP } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const DT = 1 / 30;
const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');
const SEED = 7;
/** 振る舞いを最大にした調整値（止まり・かがみ・傾きが起きる） */
const FULL = { ...DEFAULT_TUNABLES, bodyChaos: 1 };
/** 犯人の速さの上限（PLAYER_SPEED 1.0 m/s の 1.5 倍。sim.js の CULPRIT_MAX_FACTOR と同じ） */
const CULPRIT_TOP_SPEED = 1.5;

/** 人 1 人だけの状態。プレイヤーは原点、押し合いや置き直しが起きない位置に置く */
const alone = (person, tunables) => {
  const b = createInitialState(SEED, tunables);
  return {
    ...b,
    time: 0,
    people: [person],
    trail: [],
    player: { ...b.player, x: 0, z: 0, targetX: 0 },
  };
};

/**
 * 条件を満たす最初の時刻を、DT 刻みで探す（stop は bodyPose の値）。
 * @param {number} id
 * @param {(stop: number) => boolean} isWanted
 * @param {number} limit 探す上限の時刻 [s]
 */
const firstTimeWhere = (id, isWanted, limit) => {
  for (let t = 0; t < limit; t += DT) {
    if (isWanted(bodyPose({ id }, { seed: SEED, t }, FULL.bodyChaos).stop)) return t;
  }
  throw new Error(`id ${id} で条件を満たす時刻が見つからない`);
};
const STOPPED = (stop) => stop >= 0.99;
const WALKING = (stop) => stop === 0;

/** 1 フレーム進めたあとの、同じ id の人の z の増え分 */
const stepZ = (person, s, tunables) => {
  const next = advance({ ...s, people: [person] }, DT, tunables);
  return next.people.find((p) => p.id === person.id).z - person.z;
};

describe('人が bodyPose に従って立ち止まる（moveCrowd の stop）', () => {
  it('(a) bodyChaos 0 なら、群衆の z は今までどおり speed×dt だけ毎フレーム進む（止まらない）', () => {
    const none = { ...DEFAULT_TUNABLES, bodyChaos: 0 };
    const person = { id: 3, kind: 'crowd', x: 0.3, z: 5, speed: 1.2 };
    let s = alone(person, none);
    for (let i = 0; i < 300; i++) {
      const before = s.people[0].z;
      s = advance(s, DT, none);
      expect(s.people[0].z - before).toBeCloseTo(1.2 * DT, 9);
    }
  });

  it('(b) bodyChaos 1 で stop ≥ 0.99 の時刻には、群衆の z はほとんど進まない（歩く時刻とは大きく違う）', () => {
    const person = { id: 3, kind: 'crowd', x: 0.3, z: 5, speed: 1.2 };
    const stopT = firstTimeWhere(person.id, STOPPED, 60);
    const walkT = firstTimeWhere(person.id, WALKING, 60);
    const walking = stepZ(person, { ...alone(person, FULL), time: walkT }, FULL);
    expect(walking).toBeCloseTo(1.2 * DT, 9);
    const stopped = stepZ(person, { ...alone(person, FULL), time: stopT }, FULL);
    expect(stopped).toBeLessThanOrEqual(1.2 * DT * 0.02);
    expect(stopped).toBeGreaterThanOrEqual(0);
  });

  it('(c) 犯人にも同じく効く：stop ≥ 0.99 の時刻には、犯人の z の進みが小さい', () => {
    const culprit = { id: 4, kind: 'culprit', x: 0, z: 20, speed: 1 };
    const stopT = firstTimeWhere(culprit.id, STOPPED, 60);
    const walkT = firstTimeWhere(culprit.id, WALKING, 60);
    const walking = stepZ(culprit, { ...alone(culprit, FULL), time: walkT }, FULL);
    expect(walking).toBeGreaterThan(0.2 * DT);
    const stopped = stepZ(culprit, { ...alone(culprit, FULL), time: stopT }, FULL);
    expect(stopped).toBeLessThanOrEqual(CULPRIT_TOP_SPEED * DT * 0.02);
    expect(stopped).toBeGreaterThanOrEqual(0);
  });

  it('(d) bodyChaos 1 で 60 秒進めても、人は通路の外に出ず、値は NaN にならない', () => {
    let s = createInitialState(SEED, FULL);
    for (let i = 0; i < Math.round(60 / DT); i++) {
      s = advance(s, DT, FULL);
      for (const p of s.people) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
        expect(p.x).toBeGreaterThanOrEqual(SIDESTEP.minX - 1e-9);
        expect(p.x).toBeLessThanOrEqual(SIDESTEP.maxX + 1e-9);
        expect(p.x).toBeGreaterThanOrEqual(CORRIDOR.leftX);
        expect(p.x).toBeLessThanOrEqual(CORRIDOR.rightX);
      }
    }
    expect(s.time).toBeCloseTo(60, 6);
  });
});

describe('犯人は目の前（CATCH_GAP）より手前に来ない（止まったあとに近づきすぎない）', () => {
  // 振る舞いを最大（bodyChaos 1.5）にし、プレイヤーは止まったまま 60 秒。人数は 8 人（時間を抑えるため）
  const MAX = { ...DEFAULT_TUNABLES, bodyChaos: 1.5, crowdCount: 8 };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    it(`seed ${seed}：どの時刻でも、犯人の z − player.z は CATCH_GAP − 0.01 以上`, () => {
      let s = createInitialState(seed, MAX);
      for (let i = 0; i < Math.round(60 / DT); i++) {
        s = advance(s, DT, MAX);
        const gap = culpritOf(s).z - s.player.z;
        expect(gap).toBeGreaterThanOrEqual(CATCH_GAP - 0.01);
      }
    });
  }
});
