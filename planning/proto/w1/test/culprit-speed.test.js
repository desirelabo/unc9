// 犯人の速さ：距離が START_GAP から制限時間いっぱいかけて CATCH_GAP へ縮む計画に沿う
import { describe, expect, it } from 'vitest';
import { CATCH_GAP } from '../src/core/constants.js';
import { START_GAP, culpritPace } from '../src/core/culprit-speed.js';

const q = (over) => ({
  dz: START_GAP,
  time: 0,
  roundSeconds: 180,
  base: 1,
  maxFactor: 1.5,
  chaos: 0,
  ...over,
});

describe('culpritPace', () => {
  it('計画どおりの位置なら、基準より少しだけ遅い（計画の縮む速さ）', () => {
    expect(culpritPace(q({}))).toBeCloseTo(1 - (START_GAP - CATCH_GAP) / 180, 9);
  });

  it('計画より先へ行きすぎていると遅く、近すぎると速く歩く。残り時間が長くても補正は弱くならない', () => {
    expect(culpritPace(q({ dz: START_GAP + 2 }))).toBeLessThan(culpritPace(q({})));
    expect(culpritPace(q({ dz: START_GAP - 2 }))).toBeGreaterThan(culpritPace(q({})));
    const a = culpritPace(q({ dz: START_GAP + 1, roundSeconds: 60 }));
    const b = culpritPace(q({ dz: START_GAP + 1, roundSeconds: 600 }));
    expect(Math.abs(a - b)).toBeLessThan(0.06); // 差は計画の縮む速さ（START_GAP/残り）の違いだけ;
  });

  it('止まる分（bodyChaos）を見込んで、歩くときは速くする。上限と下限を守る', () => {
    expect(culpritPace(q({ chaos: 0.7 }))).toBeGreaterThan(culpritPace(q({})));
    expect(culpritPace(q({ dz: 100 }))).toBeGreaterThanOrEqual(0);
    expect(culpritPace(q({ dz: -100, chaos: 1.5 }))).toBeLessThanOrEqual(1.5);
  });

  it('終わり（time = roundSeconds）に CATCH_GAP にいれば、基準から計画の縮む速さだけ引いた速さ', () => {
    expect(culpritPace(q({ dz: CATCH_GAP, time: 180 }))).toBeCloseTo(1 - (START_GAP - CATCH_GAP) / 180, 9);
  });
});
