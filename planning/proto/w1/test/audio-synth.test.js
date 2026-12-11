// 音色の数値表（PATCHES）と波形の合成（renderPatch）の性質を確認する
import { describe, expect, it } from 'vitest';
import { PATCHES } from '../src/audio/patches.js';
import { renderPatch } from '../src/audio/synth.js';

const RATE = 44100;
const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

/** 数値表を平らにして [名前, 音色] の列にする（pickReal は kind ごとにさらに入れ子） */
function flatPatches() {
  const out = [];
  for (const [name, value] of Object.entries(PATCHES)) {
    if (value.wave) {
      out.push([name, value]);
    } else {
      for (const [kind, patch] of Object.entries(value)) out.push([`${name}.${kind}`, patch]);
    }
  }
  return out;
}

const ALL = flatPatches();

describe('PATCHES（音色の数値表）', () => {
  it('SE を 8 種以上持ち、必要な出来事をすべて含む', () => {
    expect(ALL.length).toBeGreaterThanOrEqual(8);
    for (const key of ['focusTick', 'sidestep', 'stepFake', 'spotted', 'countdown', 'caught', 'failed']) {
      expect(PATCHES[key]).toBeDefined();
    }
  });

  it('pickReal は 4 種の kind ごとに音が違う（高さか波形が異なる）', () => {
    const kinds = ['gem', 'choco', 'curry', 'acorn'];
    const sigs = kinds.map((k) => `${PATCHES.pickReal[k].wave}:${PATCHES.pickReal[k].freq}`);
    expect(new Set(sigs).size).toBe(4);
  });

  it('各 SE は数値の形（波形・高さ・長さ・音量の形・ノイズ・フィルタ）を持つ', () => {
    for (const [name, p] of ALL) {
      expect(WAVES, name).toContain(p.wave);
      expect(p.freq, name).toBeGreaterThan(0);
      expect(p.endFreq, name).toBeGreaterThan(0);
      expect(p.duration, name).toBeGreaterThan(0);
      expect(p.volume, name).toBeGreaterThan(0);
      expect(p.volume, name).toBeLessThanOrEqual(1);
      expect(p.noise, name).toBeGreaterThanOrEqual(0);
      expect(p.noise, name).toBeLessThanOrEqual(1);
      expect(p.env.attack + p.env.decay + p.env.release, name).toBeLessThanOrEqual(p.duration + 1e-9);
      expect(p.env.sustain, name).toBeGreaterThanOrEqual(0);
      expect(p.env.sustain, name).toBeLessThanOrEqual(1);
    }
  });

  it('stepFake は 200ms 前後で、音程が下がる（上がらない）', () => {
    const p = PATCHES.stepFake;
    expect(p.duration).toBeGreaterThanOrEqual(0.15);
    expect(p.duration).toBeLessThanOrEqual(0.25);
    expect(p.endFreq).toBeLessThan(p.freq);
  });
});

describe('renderPatch（波形の合成）', () => {
  it('全 PATCHES が描け、長さが duration × sampleRate と合う', () => {
    for (const [name, p] of ALL) {
      const wave = renderPatch(p, RATE, 1);
      expect(wave, name).toBeInstanceOf(Float32Array);
      expect(wave.length, name).toBe(Math.round(p.duration * RATE));
    }
  });

  it('NaN が無く、絶対値の最大が 1 以下（音割れしない）', () => {
    for (const [name, p] of ALL) {
      const wave = renderPatch(p, RATE, 7);
      let peak = 0;
      for (const v of wave) {
        expect(Number.isNaN(v), name).toBe(false);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak, name).toBeLessThanOrEqual(1);
      expect(peak, name).toBeGreaterThan(0.01);
    }
  });

  it('同じ引数（同じシード）なら同じ波形になる', () => {
    for (const [, p] of ALL) {
      const a = renderPatch(p, RATE, 42);
      const b = renderPatch(p, RATE, 42);
      expect(b).toEqual(a);
    }
  });

  it('ノイズを含む音は、シードが違えば波形も違う', () => {
    const noisy = ALL.map(([, p]) => p).find((p) => p.noise > 0);
    expect(noisy).toBeDefined();
    const a = renderPatch(noisy, RATE, 1);
    const b = renderPatch(noisy, RATE, 2);
    expect(b).not.toEqual(a);
  });

  it('数値の表を書き換えない（引数は読むだけ）', () => {
    const p = structuredClone(PATCHES.caught);
    renderPatch(p, RATE, 3);
    expect(p).toEqual(PATCHES.caught);
  });
});
