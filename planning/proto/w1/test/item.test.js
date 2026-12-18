// 床の物（item.js）の回転の性質を確かめる：itemSpin の秒数で 1 コマずつ進むこと、itemSpin 0 では回らないこと、
// 物ごとの位相で同じ時刻でもコマがばらけること
import { describe, expect, it } from 'vitest';
import { FRAMES } from '../src/render/items/crystal.js';
import { phaseOf, spinFrame } from '../src/render/items/item.js';
import { createBrain, recognizeRate, recognizes } from '../tools/tune-bot.mjs';

describe('item.js の回転のコマ（spinFrame）', () => {
  it('itemSpin 5 では 5/8 秒ごとに 1 コマ進み、5 秒で一周して 0 に戻る', () => {
    const eps = 0.01; // 境目の浮動小数点の誤差を避けて、コマの中ほどの時刻で見る
    for (let k = 0; k < 17; k++) {
      const t = (k * 5) / FRAMES + eps;
      expect(spinFrame(t, 5, 0)).toBe(k % FRAMES);
    }
    expect(spinFrame(5 + eps, 5, 0)).toBe(spinFrame(eps, 5, 0));
  });

  it('itemSpin 8 では 1 秒ごとに 1 コマ進む', () => {
    expect([0.1, 1.1, 2.1, 7.1, 8.1].map((t) => spinFrame(t, 8, 0))).toEqual([0, 1, 2, 7, 0]);
  });

  it('itemSpin 0 では回らず、いつも 0 番のコマで止まる', () => {
    for (const t of [0, 0.5, 3.3, 100]) {
      for (const phase of [0, 0.37, 0.9]) expect(spinFrame(t, 0, phase)).toBe(0);
    }
  });

  it('コマは常に 0〜7 の範囲に収まる（位相が 0〜1 のとき）', () => {
    for (let t = 0; t < 20; t += 0.137) {
      for (const phase of [0, 0.25, 0.5, 0.99]) {
        const f = spinFrame(t, 3.5, phase);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(FRAMES);
      }
    }
  });
});

describe('item.js の物ごとの位相（phaseOf）', () => {
  it('位相は 0〜1 の値で、物の位置から決まる（同じ位置なら同じ位相）', () => {
    const a = { x: 0.2, z: 7.5 };
    expect(phaseOf(a)).toBeGreaterThanOrEqual(0);
    expect(phaseOf(a)).toBeLessThan(1);
    expect(phaseOf({ ...a })).toBe(phaseOf(a));
  });

  it('同じ時刻でも、位相が違う物はコマがばらける（8 つの物で 4 種類以上のコマ）', () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ x: (i % 3) * 0.4 - 0.4, z: 2 + i * 0.9 }));
    const frames = new Set(items.map((t) => spinFrame(3.0, 5, phaseOf(t))));
    expect(frames.size).toBeGreaterThanOrEqual(4);
  });
});

// 模擬プレイヤーの見分け（tune-bot の recognizeRate・recognizes）。tune.test.js は行数の上限があるので、ここに置く
describe('模擬プレイヤーの見分け（itemSpin で擬態を見分けにくくする）', () => {
  const fake = { x: 0, z: 3, kind: 'gem', fake: true, bornAt: 0 };
  const real = { x: 0, z: 3, kind: 'gem', fake: false, bornAt: 0 };

  it('見分けられる確率は itemSpin 0 で 1、5 秒で 0.7、12 秒で約 0.53（遅いほど見分けにくい）', () => {
    expect(recognizeRate(0)).toBe(1);
    expect(recognizeRate(5)).toBeCloseTo(0.7, 10);
    expect(Math.abs(recognizeRate(12) - 0.53)).toBeLessThan(0.01);
  });

  it('itemSpin 0 では乱数を引かない（擬態も本物も必ず見分け、乱数の流れは変わらない）', () => {
    const brain = createBrain(1, 0);
    const fresh = createBrain(1, 0);
    for (let i = 0; i < 50; i++) expect(recognizes(fake, brain)).toBe(true);
    expect(brain.rnd()).toBe(fresh.rnd());
  });

  it('itemSpin 5 では本物は必ず見分けられ、擬態は約 0.7 の確率で見分けられる', () => {
    const brain = createBrain(1, 5);
    expect(recognizes(real, brain)).toBe(true);
    let ok = 0;
    for (let i = 0; i < 2000; i++) if (recognizes(fake, brain)) ok++;
    expect(Math.abs(ok / 2000 - 0.7)).toBeLessThan(0.05);
  });
});
