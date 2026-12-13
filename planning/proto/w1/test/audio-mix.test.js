// 音のピント（焦点に連動する 3 帯のローパス・音量・緊張・減速）の値を確かめる（src/audio/mix.js）
import { describe, expect, it } from 'vitest';
import { mixFor } from '../src/audio/mix.js';
import { DEFAULT_TUNABLES, SLOW } from '../src/core/constants.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';

/** 焦点だけを変えた状態を作る */
const withFocus = (s, focus) => ({ ...s, player: { ...s.player, focus } });
/** 名前で帯を取り出す */
const band = (mix, name) => mix.bands.find((b) => b.name === name);

describe('mixFor（音のピント）', () => {
  it('3 帯（近く・中・遠く）を、この順で返す', () => {
    const mix = mixFor(createInitialState(3), DEFAULT_TUNABLES);
    expect(mix.bands.map((b) => b.name)).toEqual(['near', 'mid', 'far']);
  });

  it('焦点を近くにすると near の cutoff が上がり、far の cutoff が下がる', () => {
    const base = createInitialState(3);
    const nearFocus = mixFor(withFocus(base, 1.5), DEFAULT_TUNABLES);
    const farFocus = mixFor(withFocus(base, 10), DEFAULT_TUNABLES);
    expect(band(nearFocus, 'near').cutoffHz).toBeGreaterThan(band(farFocus, 'near').cutoffHz);
    expect(band(nearFocus, 'far').cutoffHz).toBeLessThan(band(farFocus, 'far').cutoffHz);
  });

  it('cutoff は 500Hz〜16000Hz の範囲に収まる（ぼけ 0px で 16000Hz、上限 12px で 500Hz）', () => {
    const base = createInitialState(3);
    for (const focus of [0.8, 1.5, 4, 10, 12]) {
      for (const b of mixFor(withFocus(base, focus), DEFAULT_TUNABLES).bands) {
        expect(b.cutoffHz).toBeGreaterThanOrEqual(500 - 1e-6);
        expect(b.cutoffHz).toBeLessThanOrEqual(16000 + 1e-6);
      }
    }
  });

  it('焦点の上にある帯は素通し（16000Hz）になる', () => {
    const mix = mixFor(withFocus(createInitialState(3), 1.5), DEFAULT_TUNABLES);
    expect(band(mix, 'near').cutoffHz).toBeCloseTo(16000, 6);
  });

  it('減速中（time < slowUntil）は slow が 1、減速なし（slowUntil 0）は 0', () => {
    const base = createInitialState(3);
    const slowing = { ...base, time: 5, player: { ...base.player, slowUntil: 6 } };
    expect(mixFor(slowing, DEFAULT_TUNABLES).slow).toBe(1);
    expect(mixFor(base, DEFAULT_TUNABLES).slow).toBe(0);
  });

  it('減速が終わると、SLOW.recover 秒かけて slow が 0 に戻る', () => {
    const base = createInitialState(3);
    const ended = { ...base, time: 10, player: { ...base.player, slowUntil: 10 } };
    const half = { ...ended, time: 10 + SLOW.recover / 2 };
    const done = { ...ended, time: 10 + SLOW.recover };
    expect(mixFor(half, DEFAULT_TUNABLES).slow).toBeGreaterThan(0);
    expect(mixFor(half, DEFAULT_TUNABLES).slow).toBeLessThan(1);
    expect(mixFor(done, DEFAULT_TUNABLES).slow).toBe(0);
  });

  it('残り 10 秒になると tension が上がり、残りが少ないほど強い（0〜1）', () => {
    const base = createInitialState(3);
    const left = (remaining) => ({ ...base, time: DEFAULT_TUNABLES.roundSeconds - remaining });
    expect(mixFor(left(30), DEFAULT_TUNABLES).tension).toBe(0);
    const at5 = mixFor(left(5), DEFAULT_TUNABLES).tension;
    const at2 = mixFor(left(2), DEFAULT_TUNABLES).tension;
    expect(at5).toBeGreaterThan(0);
    expect(at2).toBeGreaterThan(at5);
    expect(at2).toBeLessThanOrEqual(1);
  });

  it('コースの区間が通路（corridor）なら zone は corridor、ホームなら platform', () => {
    const base = createInitialState(3);
    const corridor = {
      ...base,
      course: { segments: [{ kind: 'straight', length: 20, zone: 'corridor' }] },
    };
    expect(mixFor(corridor, DEFAULT_TUNABLES).zone).toBe('corridor');
    expect(mixFor(base, DEFAULT_TUNABLES).zone).toBe('platform');
  });

  it('近くにいる人が多い帯ほど音量（gain）が上がる。人がいなければ帯は静か', () => {
    const base = { ...createInitialState(3), people: [] };
    const quiet = band(mixFor(base, DEFAULT_TUNABLES), 'near').gain;
    const crowded = {
      ...base,
      people: [
        { id: 0, kind: 'crowd', x: 0.3, z: 1.5, speed: 1 },
        { id: 1, kind: 'crowd', x: 0.1, z: 1.4, speed: 1 },
      ],
    };
    expect(band(mixFor(crowded, DEFAULT_TUNABLES), 'near').gain).toBeGreaterThan(quiet);
  });

  it('犯人と群衆は同じ位置なら同じ音量（犯人だけ特別扱いしない）', () => {
    const base = { ...createInitialState(3), people: [] };
    const person = (kind) => ({ ...base, people: [{ id: 0, kind, x: 0.3, z: 4, speed: 1 }] });
    const asCrowd = mixFor(person('crowd'), DEFAULT_TUNABLES);
    const asCulprit = mixFor(person('culprit'), DEFAULT_TUNABLES);
    expect(asCulprit).toEqual(asCrowd);
  });

  describe('横断者の足音', () => {
    const base = { ...createInitialState(3), people: [] };
    const crosser = (z) => ({ id: 100, kind: 'crowd', x: 0.2, z, speed: 1 });
    const total = (mix) => mix.bands.reduce((a, b) => a + b.gain, 0);

    it('crossers を省略しても空でも、結果は同じ', () => {
      expect(mixFor({ ...base, crossers: [] }, DEFAULT_TUNABLES)).toEqual(mixFor(base, DEFAULT_TUNABLES));
    });

    it('近くに横断者を足すと、足音の量がわずかに増える（1 人分を超えない）', () => {
      const none = band(mixFor(base, DEFAULT_TUNABLES), 'near').gain;
      const withC = band(mixFor({ ...base, crossers: [crosser(1.5)] }, DEFAULT_TUNABLES), 'near').gain;
      expect(withC).toBeGreaterThan(none);
      expect(withC - none).toBeLessThanOrEqual(0.1 + 1e-9);
    });

    it('遠い横断者は、近い横断者より寄与が小さい', () => {
      const t0 = total(mixFor(base, DEFAULT_TUNABLES));
      const near = total(mixFor({ ...base, crossers: [crosser(1.5)] }, DEFAULT_TUNABLES)) - t0;
      const far = total(mixFor({ ...base, crossers: [crosser(10)] }, DEFAULT_TUNABLES)) - t0;
      expect(far).toBeGreaterThan(0);
      expect(far).toBeLessThan(near);
    });
  });

  it('同じ状態なら同じ結果になり、引数の状態を書き換えない', () => {
    const state = deepFreeze(withFocus(createInitialState(9), 2.5));
    const first = mixFor(state, DEFAULT_TUNABLES);
    const second = mixFor(state, DEFAULT_TUNABLES);
    expect(second).toEqual(first);
  });
});
