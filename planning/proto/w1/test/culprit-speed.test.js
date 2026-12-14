// 犯人の速さ：距離が START_GAP から、早歩き→ゆっくりの計画で制限時間いっぱいかけて CATCH_GAP へ縮む（AIS-27 案 C）
import { describe, expect, it } from 'vitest';
import { CATCH_GAP } from '../src/core/constants.js';
import { START_GAP, culpritPace } from '../src/core/culprit-speed.js';

const q = (over) => ({
  dz: START_GAP,
  time: 0,
  roundSeconds: 60,
  base: 1,
  maxFactor: 1.5,
  chaos: 0,
  ...over,
});

describe('culpritPace', () => {
  it('計画どおりの位置なら、前半は基準より少し速い早歩き（1.15 m/s）', () => {
    expect(culpritPace(q({}))).toBeCloseTo(1.15, 9);
  });

  it('後半は基準よりずっとゆっくり歩き（約 0.49 m/s）、そのまま制限時間ちょうどに CATCH_GAP へ届く', () => {
    let atFifty = 0;
    let z = START_GAP;
    for (let t = 0; t < 60; t += 0.01) {
      const v = culpritPace(q({ time: t, dz: z }));
      if (Math.abs(t - 50) < 0.005) atFifty = v;
      z += (v - 1) * 0.01;
    }
    expect(atFifty).toBeCloseTo(0.4875, 2);
    expect(z).toBeCloseTo(CATCH_GAP, 1);
  });

  it('最初から 1.5 倍で歩くプレイヤーは、30 秒目より前には CATCH_GAP へ届かない', () => {
    let reach = -1;
    // 犯人の位置 z(t) と、最初から 1.5 倍のプレイヤーの位置 1.5t の差で測る
    let z = START_GAP;
    for (let t = 0; t < 60 && reach < 0; t += 0.01) {
      z += culpritPace(q({ time: t, dz: z - t })) * 0.01;
      if (z - 1.5 * (t + 0.01) <= CATCH_GAP) reach = t;
    }
    expect(reach).toBeGreaterThan(28);
    expect(reach).toBeLessThan(33);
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
});
