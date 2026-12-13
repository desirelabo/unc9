// 効果音（sfx.js）の試験。偽の AudioContext と偽の楽曲で、鳴らした発音（周波数・開始時刻）を記録して確かめる。
import { describe, expect, it } from 'vitest';
import { CHORDS } from '../src/audio/music-plan.js';
import { createSfx } from '../src/audio/sfx.js';

const RATE = 8000; // 試験は小さいサンプリング周波数で行い、1 件を速く保つ
const EPS = 1e-6;
const near = (a, b) => Math.abs(a - b) < EPS;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const midiOf = (f) => 69 + 12 * Math.log2(f / 440);
const round6 = (x) => Math.round(x * 1e6) / 1e6;

/**
 * 偽の AudioContext。作った発音（oscillator）と、ノードの接続・AudioParam の予定を記録する。
 * @returns {any}
 */
function fakeContext() {
  const nodes = [];
  const oscs = [];
  /** AudioParam。setValueAtTime は value も更新する（周波数の初期値を読めるように） */
  const param = (value = 0) => ({
    value,
    events: [],
    setValueAtTime(v, t) {
      this.value = v;
      this.events.push({ kind: 'set', v, t });
    },
    linearRampToValueAtTime(v, t) {
      this.events.push({ kind: 'ramp', v, t });
    },
    setTargetAtTime(v, t, tau) {
      this.events.push({ kind: 'target', v, t, tau });
    },
    cancelScheduledValues(t) {
      this.events.push({ kind: 'cancel', t });
    },
  });
  /** 接続を記録するノード */
  const node = (extra = {}) => {
    const n = {
      edges: [],
      connect(to) {
        n.edges.push(to);
        return to;
      },
      disconnect() {},
      ...extra,
    };
    nodes.push(n);
    return n;
  };
  return {
    sampleRate: RATE,
    currentTime: 0,
    nodes,
    oscs,
    createGain: () => node({ kind: 'gain', gain: param(1) }),
    createOscillator() {
      const o = node({ kind: 'osc', type: 'sine', frequency: param(0), startAt: null, stopAt: null });
      o.start = (t) => {
        o.startAt = t;
      };
      o.stop = (t) => {
        o.stopAt = t;
      };
      oscs.push(o);
      return o;
    },
  };
}

/**
 * 偽の楽曲。どの時刻でも和音の番号 chord を返し、効果音の入口（sfxIn・reverbIn）を持つ
 * @param {any} ctx
 * @param {number} chord
 */
function fakeMusic(ctx, chord) {
  return { chordAt: () => chord, sfxIn: ctx.createGain(), reverbIn: ctx.createGain() };
}

/**
 * 試験の 1 組：偽の文脈と効果音
 * @param {number} [chord] 和音の番号（0＝Dmaj9）
 * @param {number} [seed]
 */
function setup(chord = 0, seed = 1) {
  const ctx = fakeContext();
  const sfx = createSfx(ctx, fakeMusic(ctx, chord), { seed });
  return { ctx, sfx };
}

/** 発音の開始時刻の列（同じ時刻は 1 つにまとめる。時刻の誤差は 1e-6 で丸める） */
const startTimes = (ctx) => [...new Set(ctx.oscs.map((o) => round6(o.startAt)))].sort((a, b) => a - b);

/** 時刻 t に始まる発音のうち一番低い周波数（基音）の MIDI */
const baseMidiAt = (ctx, t) => {
  const freqs = ctx.oscs.filter((o) => near(o.startAt, t)).map((o) => o.frequency.value);
  return midiOf(Math.min(...freqs));
};

/** 開始時刻の順に、各音の基音の MIDI の列 */
const midisInOrder = (ctx) => startTimes(ctx).map((t) => baseMidiAt(ctx, t));

/** 基音の MIDI が expected と 0.1 半音以内（鍵盤の音の揺らぎ ±0.3% を許す） */
function expectMidis(actual, expected, tolerance = 0.1) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((m, i) => expect(Math.abs(m - expected[i])).toBeLessThan(tolerance));
}

/** ピッチのゆらぎ ±2.5% は ±0.43 半音。これ以内なら許す */
const JITTER_SEMITONES = 0.45;

describe('見抜いた音（spotted）(a)', () => {
  it('鍵盤の音が 4 つ、0・80・160・240ms に、そのときの和音の使う音で始まる（最後は +12）', () => {
    const { ctx, sfx } = setup(1); // Bm9：使う音 69 73 74 78 81
    sfx.play({ type: 'spotted' }, 0);
    const use = CHORDS[1].use;
    expect(ctx.oscs).toHaveLength(12); // 鍵盤の音 4 つ × 部分音 3 つ
    expect(startTimes(ctx)).toEqual([0, 0.08, 0.16, 0.24]);
    expectMidis(midisInOrder(ctx), [use[1], use[2], use[4], use[1] + 12]);
  });
});

describe('鳴らさない音（sidestep・slowStart・restart・pickReal）(b)', () => {
  it('どれも何も作らない（ノードも発音も増えない）', () => {
    const { ctx, sfx } = setup();
    const nodesBefore = ctx.nodes.length;
    for (const cue of [
      { type: 'sidestep', dir: 1 },
      { type: 'slowStart' },
      { type: 'restart' },
      { type: 'pickReal', kind: 'gem' },
    ]) {
      sfx.play(cue, 0);
    }
    expect(ctx.nodes).toHaveLength(nodesBefore);
    expect(ctx.oscs).toHaveLength(0);
  });
});

describe('残り秒（countdown）(c)', () => {
  it('残り 6 秒では鳴らず、5 秒で使う音の 0 番目が 1 音、3 秒では 7 半音上がる', () => {
    const six = setup();
    six.sfx.play({ type: 'countdown', sec: 6 }, 0);
    expect(six.ctx.oscs).toHaveLength(0);

    const five = setup();
    five.sfx.play({ type: 'countdown', sec: 5 }, 0);
    expect(startTimes(five.ctx)).toEqual([0]);
    // 実測で基音が低すぎたため、1 オクターブ上げてある（ピッチのゆらぎ ±2.5% を許す）
    expectMidis(midisInOrder(five.ctx), [CHORDS[0].use[0] + 12], JITTER_SEMITONES);

    const three = setup();
    three.sfx.play({ type: 'countdown', sec: 3 }, 0);
    expectMidis(midisInOrder(three.ctx), [CHORDS[0].use[0] + 19], JITTER_SEMITONES);
  });
});

describe('ピントの音（focusTick）(d)', () => {
  it('30ms おきに 3 回呼ぶと、70ms の間隔のため 1 回だけ鳴り、100ms で呼ぶと 2 回目が鳴る', () => {
    const { ctx, sfx } = setup();
    const cue = { type: 'focusTick', dir: 'near' };
    sfx.play(cue, 0);
    sfx.play(cue, 0.03);
    sfx.play(cue, 0.06);
    expect(ctx.oscs).toHaveLength(1);
    sfx.play(cue, 0.1);
    expect(ctx.oscs).toHaveLength(2);
  });
});

describe('同じ音のゆらぎ（連打の単調さを和らげる）', () => {
  it('ピントの音は、同じ種類でも鳴らすたびに高さが変わり、基準から ±2.5% を超えない', () => {
    const { ctx, sfx } = setup();
    const cue = { type: 'focusTick', dir: 'near' };
    for (let i = 0; i < 8; i++) sfx.play(cue, i * 0.2);
    const freqs = ctx.oscs.map((o) => o.frequency.value);
    expect(new Set(freqs.map((f) => f.toFixed(3))).size).toBeGreaterThan(1);
    freqs.forEach((f) => expect(Math.abs(f / 1175 - 1)).toBeLessThanOrEqual(0.0251));
  });
});

describe('踏んだ音（stepFake）(e)', () => {
  it('MIDI 74 と 75 の 2 音が 0 に同時に鳴り、周波数が 0.15 秒で 8% 下がる予定が入る', () => {
    const { ctx, sfx } = setup();
    sfx.play({ type: 'stepFake' }, 0);
    expect(startTimes(ctx)).toEqual([0]);
    for (const m of [74, 75]) {
      const f = mtof(m);
      // ピッチのゆらぎ（±2.5%）を許して、基準の周波数に近い発音を探す
      const base = ctx.oscs.find(
        (o) => Math.abs(o.frequency.value / f - 1) <= 0.026 && o.frequency.events.length > 0,
      );
      expect(base).toBeDefined();
      const ratio = base.frequency.value / f;
      const dropped = base.frequency.events.some(
        (e) => e.kind === 'ramp' && near(e.v, f * ratio * 0.92) && near(e.t, 0.15),
      );
      expect(dropped).toBe(true);
    }
  });

  it('同じ種類の音は前回から 150ms 以内なら鳴らさない', () => {
    const { ctx, sfx } = setup();
    sfx.play({ type: 'stepFake' }, 0);
    sfx.play({ type: 'stepFake' }, 0.1);
    expect(startTimes(ctx)).toEqual([0]);
    sfx.play({ type: 'stepFake' }, 0.2);
    expect(startTimes(ctx)).toEqual([0, 0.2]);
  });
});

describe('成功（caught）と失敗（failed）(f)', () => {
  it('成功は 6 音。使う音を 70ms おきに上がり、最後（420ms）は 0 番目の +12', () => {
    const { ctx, sfx } = setup(0);
    sfx.play({ type: 'caught' }, 0);
    const use = CHORDS[0].use;
    expect(startTimes(ctx)).toEqual([0, 0.07, 0.14, 0.21, 0.28, 0.42]);
    expectMidis(midisInOrder(ctx), [...use, use[0] + 12]);
  });

  it('失敗は 3 音。使う音の 3・1・0 番目を 120ms おき（0・120・240ms）', () => {
    const { ctx, sfx } = setup(0);
    sfx.play({ type: 'failed' }, 0);
    const use = CHORDS[0].use;
    expect(startTimes(ctx)).toEqual([0, 0.12, 0.24]);
    expectMidis(midisInOrder(ctx), [use[3], use[1], use[0]]);
  });
});

describe('乱数の seed (g)', () => {
  it('同じ seed なら周波数と時刻の列が同じ。違う seed なら違う', () => {
    const list = (seed) => {
      const { ctx, sfx } = setup(0, seed);
      sfx.play({ type: 'caught' }, 0);
      return ctx.oscs.map((o) => [round6(o.frequency.value), round6(o.startAt)]);
    };
    expect(list(5)).toEqual(list(5));
    expect(list(6)).not.toEqual(list(5));
  });
});
