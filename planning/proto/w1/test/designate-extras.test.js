// 指名の付帯機能：選べないタップの返事（tapMiss と描画）・早押しボーナス・顔カードの小型化
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, EARLY_BONUS } from '../src/core/constants.js';
import { tapDesignate } from '../src/core/designate.js';
import { project } from '../src/core/perspective.js';
import { evaluateRound } from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';
import { designateLayout } from '../src/render/designate/designate-view.js';
import { MONTAGE_CARD } from '../src/render/designate/montage.js';
import { setReduceMotion } from '../src/render/shared/motion-pref.js';
import { resultLayout } from '../src/render/ui/ui-layout.js';

const T = { ...DEFAULT_TUNABLES, designateSeconds: 15 };
const inWindow = (s, left = 10) => ({ ...s, time: T.roundSeconds - left });
const bannerText = (items) => items.find((i) => i.kind === 'text')?.text;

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

  it('帯に返事の文言を 1 秒出し、輪は 0.3 秒だけ（動きを減らす設定では輪なし）。確定後は出さない', () => {
    const s = inWindow(createInitialState(1, T));
    const miss = (age, over = {}) => ({
      ...s,
      time: s.time + age,
      player: { ...s.player, tapMiss: { at: s.time, sx: 100, sy: 300, why: 'none' }, ...over },
    });
    const circles = (st) => designateLayout(st, T).filter((i) => i.kind === 'circle');
    expect(bannerText(designateLayout(miss(0.1), T))).toBe('そこに人はいない');
    expect(circles(miss(0.1))).toHaveLength(2);
    expect(circles(miss(0.2))[0].alpha).toBe('half');
    expect(circles(miss(0.4))).toHaveLength(0);
    expect(bannerText(designateLayout(miss(0.9), T))).toBe('そこに人はいない');
    expect(bannerText(designateLayout(miss(1.1), T))).toBe('犯人だと思う人をタップ');
    expect(bannerText(designateLayout(miss(0.1, { locked: true, lockedAt: s.time }), T))).not.toBe(
      'そこに人はいない',
    );
    setReduceMotion(true);
    expect(circles(miss(0.1))).toHaveLength(0);
    expect(bannerText(designateLayout(miss(0.1), T))).toBe('そこに人はいない');
    setReduceMotion(false);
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

  it('結果カードの点数の下に「早押し +N」を出す（なければ従来の「持ち越し」）', () => {
    const m = {
      reason: 'spotted',
      round: 1,
      points: 36,
      items: 0,
      itemGoal: 3,
      fakeHint: 'x',
      verdict: 'correct',
    };
    const texts = (b) =>
      resultLayout({ ...m, bonus: b })
        .filter((i) => i.kind === 'text')
        .map((i) => i.text);
    expect(texts(36)).toContain('早押し +36');
    expect(texts(0)).toContain('持ち越し');
    expect(texts(0)).not.toContain('早押し +0');
  });
});

describe('顔カードの小型化', () => {
  it('以前（152×200）より小さく、案内帯と確定ボタンに重ならない', () => {
    expect(MONTAGE_CARD.w).toBeLessThan(152);
    expect(MONTAGE_CARD.h).toBeLessThan(200);
  });
});
