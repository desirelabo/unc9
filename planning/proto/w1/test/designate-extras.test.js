// 指名の付帯機能：選べないタップの返事（tapMiss）・早押しボーナス
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, EARLY_BONUS } from '../src/core/constants.js';
import { tapDesignate } from '../src/core/designate.js';
import { project } from '../src/core/perspective.js';
import { evaluateRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, designateSeconds: 15 };
const inWindow = (s, left = 10) => ({ ...s, time: T.roundSeconds - left });

/** 手前の人（crowd）の真後ろに、犯人が隠れている場面 */
function hiddenScene() {
  const base = inWindow(createInitialState(1, T));
  const [culprit, crowd] = [
    base.people.find((p) => p.kind === 'culprit'),
    base.people.find((p) => p.kind === 'crowd'),
  ];
  const at = (p, dz) => ({ ...p, x: base.player.x, z: base.player.z + dz });
  return { ...base, people: [at(crowd, 3), at(culprit, 9)], crowd, culprit };
}

describe('選べないタップの返事（tapMiss）', () => {
  it('人のいない所をタップすると、指名は変わらず、理由 none の印が残る', () => {
    const s = inWindow(createInitialState(1, T));
    const r = tapDesignate(s, { sx: 5, sy: 5 }, T);
    expect(r.player.pick).toBe(-1);
    expect(r.player.tapMiss).toEqual({ at: s.time, sx: 5, sy: 5, why: 'none' });
  });

  it('手前に隠れた人をタップすると、手前の人が選ばれ、理由 hidden の印が残る', () => {
    const s = hiddenScene();
    const f = project(0, 9);
    const r = tapDesignate(s, { sx: f.sx, sy: f.sy - 20 }, T);
    expect(r.player.pick).toBe(s.crowd.id);
    expect(r.player.tapMiss?.why).toBe('hidden');
  });

  it('普通に人を選べたときは印を付けない', () => {
    const s = hiddenScene();
    const f = project(0, 3);
    const r = tapDesignate(s, { sx: f.sx, sy: f.sy - 40 }, T);
    expect(r.player.pick).toBe(s.crowd.id);
    expect(r.player.tapMiss).toBeUndefined();
  });
});

describe('早押しボーナス', () => {
  const lockedState = (pickCulprit, lockedAt) => {
    const base = createInitialState(1, T);
    const target = base.people.find((p) => (p.kind === 'culprit') === pickCulprit);
    return {
      ...base,
      time: lockedAt + 5,
      player: { ...base.player, pick: target.id, locked: true, lockedAt },
    };
  };

  it('当たりを確定したら、確定した時点の残り秒数 × EARLY_BONUS.perSecond 点が points に入る', () => {
    const done = evaluateRound(lockedState(true, T.roundSeconds - 12), T);
    expect(done.score.reason).toBe('spotted');
    expect(done.score.bonus).toBe(12 * EARLY_BONUS.perSecond);
    expect(done.score.points).toBe(12 * EARLY_BONUS.perSecond);
  });

  it('外れた確定・確定せずに時間切れの当たりは 0 点', () => {
    expect(evaluateRound(lockedState(false, T.roundSeconds - 12), T).score.bonus).toBe(0);
    const base = createInitialState(1, T);
    const culprit = base.people.find((p) => p.kind === 'culprit');
    const late = { ...base, time: T.roundSeconds, player: { ...base.player, pick: culprit.id } };
    const done = evaluateRound(late, T);
    expect(done.score.reason).toBe('spotted');
    expect(done.score.bonus).toBe(0);
  });
});
