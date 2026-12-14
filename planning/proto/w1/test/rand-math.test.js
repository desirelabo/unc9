// 共通の小さな関数（core/rand.js・core/math.js）の単体テスト。式を変えると配置・見た目が変わるので、値を固定して守る。
import { describe, expect, it } from 'vitest';
import { clamp, clamp01, clueRatio } from '../src/core/math.js';
import { createRng, hash01 } from '../src/core/rand.js';

/** 複製されていた元の式（塩つきの hash01） */
const refHash = (id, seed, salt) => {
  const h = Math.sin(id * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return h - Math.floor(h);
};
/** face.js にあった mulberry32（整数版） */
const refMulberry = (seed) => {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('hash01', () => {
  it('元の式と 1 ビットも違わない（塩あり・なし）', () => {
    for (let id = 0; id < 40; id++) {
      for (const seed of [0, 1, 7, 12345, 0x51ed]) {
        expect(hash01(id, seed, 21)).toBe(refHash(id, seed, 21));
        expect(hash01(id, seed)).toBe(refHash(id, seed, 0));
      }
    }
  });
  it('0 以上 1 未満で、同じ入力なら同じ値', () => {
    const v = hash01(3, 9, 5);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
    expect(hash01(3, 9, 5)).toBe(v);
  });
  it('第 1・第 2 引数は入れ替えると別の値になる（順は (id, seed)）', () => {
    expect(hash01(3, 9, 5)).not.toBe(hash01(9, 3, 5));
  });
});

describe('createRng', () => {
  it('同じ種から同じ列で、face.js の整数版とも同じ列', () => {
    for (const seed of [0, 1, 42, -5, 0xdeadbeef, 123456789]) {
      const a = createRng(seed);
      const b = refMulberry(seed);
      for (let i = 0; i < 50; i++) expect(a()).toBe(b());
    }
  });
});

describe('clamp / clamp01 / clueRatio', () => {
  it('範囲に収める', () => {
    expect(clamp(5, -1, 2)).toBe(2);
    expect(clamp(-5, -1, 2)).toBe(-1);
    expect(clamp(0.5, -1, 2)).toBe(0.5);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0.25)).toBe(0.25);
  });
  it('見抜きの割合', () => {
    expect(clueRatio(0, 3)).toBe(0);
    expect(clueRatio(1.5, 3)).toBe(0.5);
    expect(clueRatio(9, 3)).toBe(1);
    expect(clueRatio(-1, 3)).toBe(0);
    expect(clueRatio(0, 0)).toBe(1);
  });
});
