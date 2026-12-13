// 顔の生成（core/face.js）：決定論、kind を読まない、パーツの偏りの無さ、表情の対応。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPRESSIONS, FACE_KINDS, FACE_SLOTS, expressionFor, faceOf } from '../src/core/face.js';

const SRC = readFileSync(new URL('../src/core/face.js', import.meta.url), 'utf8');

describe('faceOf', () => {
  it('同じ (seed, id) なら同じ顔。違えば違う顔', () => {
    expect(faceOf(5, 9)).toEqual(faceOf(5, 9));
    expect(faceOf(5, 9)).not.toEqual(faceOf(5, 10));
    expect(faceOf(5, 9)).not.toEqual(faceOf(6, 9));
  });

  it('引数は seed と id の 2 つだけ（kind などを取らない）。ソースは kind・culprit を読まない', () => {
    expect(faceOf.length).toBe(2);
    expect(expressionFor.length).toBe(3);
    expect(SRC.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.kind\b|culprit(?!-)|isCulprit/);
    // 余分な引数を渡しても結果は変わらない
    expect(/** @type {any} */ (faceOf)(5, 9, 'culprit')).toEqual(faceOf(5, 9));
  });

  it('パーツの種類は範囲内の整数。ずれは有限で、福笑いのずれ（dx・dy・rot・sc）と飛来の元を全パーツが持つ', () => {
    const f = faceOf(1, 2);
    for (const [k, n] of Object.entries(FACE_KINDS)) {
      const v = /** @type {any} */ (f)[k];
      expect(Number.isInteger(v) && v >= 0 && v < n).toBe(true);
    }
    for (const slot of FACE_SLOTS) {
      for (const v of [...Object.values(f.jit[slot]), ...Object.values(f.fly[slot])])
        expect(Number.isFinite(v)).toBe(true);
      expect(f.jit[slot].sc).toBeGreaterThan(0.5);
    }
  });

  it('1000 人で、各パーツの種類がほぼ均等に出る（期待値の ±35% 以内）', () => {
    for (const k of Object.keys(FACE_KINDS)) {
      const n = FACE_KINDS[/** @type {keyof typeof FACE_KINDS} */ (k)];
      const count = Array(n).fill(0);
      for (let id = 0; id < 1000; id++) count[/** @type {any} */ (faceOf(7, id))[k]]++;
      for (const c of count) {
        expect(c, `${k}: ${count}`).toBeGreaterThan((1000 / n) * 0.65);
        expect(c, `${k}: ${count}`).toBeLessThan((1000 / n) * 1.35);
      }
    }
  });

  it('1000 人のずれが片寄らない（平均がほぼ 0）で、種類の組み合わせが散らばる', () => {
    let sx = 0;
    const combos = new Set();
    for (let id = 0; id < 1000; id++) {
      const f = faceOf(3, id);
      sx += f.jit.mouth.dx;
      combos.add(`${f.shape}${f.hair}${f.brow}${f.eye}${f.nose}${f.extra}`);
    }
    expect(Math.abs(sx / 1000)).toBeLessThan(0.02);
    expect(combos.size).toBeGreaterThan(600);
  });
});

describe('expressionFor', () => {
  const ids = Array.from({ length: 300 }, (_, i) => i);
  const set = (outcome) => new Set(ids.map((id) => expressionFor(4, id, outcome)));

  it('neutral は無表情', () => {
    expect([...set('neutral')]).toEqual(['neutral']);
  });

  it('指名した人がハズレは worry か sad（両方出る）', () => {
    expect([...set('picked-miss')].sort()).toEqual(['sad', 'worry']);
  });

  it('ハズレのときの本物の犯人は smirk', () => {
    expect([...set('culprit-miss')]).toEqual(['smirk']);
  });

  it('当たりは surprise か smirk（両方出る）', () => {
    expect([...set('hit')].sort()).toEqual(['smirk', 'surprise']);
  });

  it('同じ入力なら同じ表情。未知の場面は無表情。表情の名前は 5 つ', () => {
    expect(expressionFor(4, 8, 'hit')).toBe(expressionFor(4, 8, 'hit'));
    expect(expressionFor(4, 8, /** @type {any} */ ('?'))).toBe('neutral');
    expect(EXPRESSIONS).toEqual(['neutral', 'worry', 'sad', 'surprise', 'smirk']);
  });
});
