import { describe, expect, it } from 'vitest';
import { FOOT } from '../src/core/constants.js';
import { PRINT, stepPrints } from '../src/core/player-prints.js';

const move = (prints, prevZ, z, hits = []) => stepPrints(prints, { hits, prevZ, z, x: 0.2, time: z });

describe('自分の足跡（core/player-prints.js）', () => {
  it('踏んでいなければ、何も残さない', () => {
    expect(move([], 0, 5)).toEqual([]);
  });

  it('ウンコを踏むと、その場所に踏みつぶし（splat）が残る', () => {
    const out = move([], 3, 3.1, [{ x: 0.1, z: 4.2 }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ form: 'splat', x: 0.1, z: 4.2, level: 1 });
  });

  it('踏んだあと、歩幅ごとに左右交互の靴底の跡が残り、歩くたびに薄れる', () => {
    let prints = move([], 3, 3.1, [{ x: 0, z: 4.2 }]);
    let z = 3.1;
    for (let i = 0; i < 18; i++, z += 0.2) prints = move(prints, z, z + 0.2);
    const soles = prints.filter((p) => p.form === 'sole');
    expect(soles.length).toBeGreaterThan(0);
    expect(soles.length).toBeLessThanOrEqual(PRINT.dirtyStrides);
    const levels = soles.map((p) => p.level);
    expect([...levels].sort((a, b) => b - a)).toEqual(levels);
    expect(levels[0]).toBe(1);
    expect(new Set(soles.map((p) => p.side)).size).toBe(soles.length > 1 ? 2 : 1);
    // 靴底の跡は足元の前（FOOT.ahead）に置かれる
    for (const s of soles) expect(s.z).toBeGreaterThan(3.1 + FOOT.ahead - 0.01);
  });

  it('汚れが落ちたら（dirtyStrides 歩を超えたら）新しい靴底の跡は増えない', () => {
    let prints = move([], 0, 0.1, [{ x: 0, z: 1 }]);
    let z = 0.1;
    for (let i = 0; i < 200; i++, z += 0.1) prints = move(prints, z, z + 0.1);
    expect(prints.filter((p) => p.form === 'sole')).toEqual([]);
  });

  it('後ろへ消えた足跡は捨て、数は上限（max）を超えない', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      x: 0,
      z: 100 + i * 0.01,
      side: 1,
      bornAt: 0,
      form: 'sole',
      level: 1,
    }));
    expect(move(many, 100, 100.1).length).toBeLessThanOrEqual(PRINT.max);
    const old = [{ x: 0, z: 1, side: 1, bornAt: 0, form: 'sole', level: 1 }];
    expect(move(old, 10, 10.1)).toEqual([]);
  });

  it('足を前へ出していると、靴底の跡もその分（footOffset）前に付く', () => {
    const at = (foot) =>
      stepPrints([{ x: 0, z: 1, side: 1, bornAt: 0, form: 'splat', level: 1 }], {
        hits: [],
        prevZ: 0.5,
        z: 1.5,
        x: 0,
        time: 1,
        foot,
      }).find((p) => p.form === 'sole');
    expect(at(0.2).z - at(0).z).toBeCloseTo(0.2, 9);
  });
});
