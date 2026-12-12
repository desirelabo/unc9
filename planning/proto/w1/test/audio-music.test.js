// 楽曲の時計と層（music.js）の試験。偽の AudioContext で、組んだ音・層の予定・停止を記録して確かめる。
import { describe, expect, it } from 'vitest';
import { createMusic } from '../src/audio/music.js';
import { reverbImpulse, softClipCurve } from '../src/audio/music-voices.js';
import { createRng } from '../src/core/state.js';

const RATE = 8000; // 試験は小さいサンプリング周波数で行い、1 件を速く保つ
const BAR = (4 * 60) / 76; // 1 小節 3.158 秒（sound-proto2-w1.md 2 節）
const EPS = 1e-9;
const near = (a, b) => Math.abs(a - b) < EPS;

/**
 * 偽の AudioContext。作ったノード・発音（oscillator）・AudioParam の予定（set・ramp・target・cancel）を記録する。
 * @returns {any}
 */
function fakeContext() {
  const oscs = [];
  const params = [];
  /** AudioParam。予定を events に並べる */
  const param = (value = 0) => {
    const p = {
      value,
      events: [],
      setValueAtTime(v, t) {
        p.events.push({ kind: 'set', v, t });
      },
      linearRampToValueAtTime(v, t) {
        p.events.push({ kind: 'ramp', v, t });
      },
      setTargetAtTime(v, t) {
        p.events.push({ kind: 'target', v, t });
      },
      cancelScheduledValues(t) {
        p.events.push({ kind: 'cancel', t });
      },
      connect: (to) => to,
    };
    params.push(p);
    return p;
  };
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
    return n;
  };
  return {
    sampleRate: RATE,
    currentTime: 0,
    oscs,
    params,
    destination: node({ kind: 'destination' }),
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
    createGain: () => node({ kind: 'gain', gain: param(1) }),
    createBiquadFilter: () => node({ kind: 'biquad', type: 'lowpass', frequency: param(350), Q: param(1) }),
    createConvolver: () => node({ kind: 'convolver', buffer: null }),
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { channels, length, sampleRate: rate, getChannelData: (c) => data[c] };
    },
  };
}

/** 偽の出力先（createMusic の out）。接続の先として使うだけ */
const fakeOut = () => ({ kind: 'out', connect: (to) => to });

/** 記録した発音のうち、種類（sine・triangle）と開始時刻で選ぶ */
const oscsOf = (ctx, type) => ctx.oscs.filter((o) => o.type === type);
const startsAt = (ctx, t, type = 'sine') => oscsOf(ctx, type).filter((o) => near(o.startAt, t));
const midiOf = (f) => 69 + 12 * Math.log2(f / 440);

describe('小節の組み方（tick）', () => {
  it('(f) tick(0) と tick(0.5) で 0 小節目と 1 小節目だけが組まれ、同じ小節は 2 度組まれない', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    music.tick(0);
    music.tick(0.5);
    // パッドは 1 小節に 4 声（三角波 4 つ）。0 と 1 小節目の 2 小節ぶん
    const pads = oscsOf(ctx, 'triangle');
    expect(pads).toHaveLength(8);
    expect(pads.filter((o) => near(o.startAt, 0))).toHaveLength(4);
    expect(pads.filter((o) => near(o.startAt, BAR))).toHaveLength(4);
    // 2 小節目（6.316 秒）は組まれていない
    expect(pads.some((o) => o.startAt > BAR + EPS)).toBe(false);
    // もう一度呼んでも増えない
    music.tick(0.6);
    music.tick(0.5);
    expect(oscsOf(ctx, 'triangle')).toHaveLength(8);
  });

  it('(g) pickup(1.0) で鍵盤の音が 2 つ、1.0 と 1.07 に始まり、下の音は MIDI 72 以上でその小節の使う音に含まれる', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    music.pickup(1.0);
    // 鍵盤の音 1 つは部分音 3 つ（sine）。2 つだけ鳴る
    expect(oscsOf(ctx, 'sine')).toHaveLength(6);
    const low = startsAt(ctx, 1.0);
    const high = startsAt(ctx, 1.07);
    expect(low).toHaveLength(3);
    expect(high).toHaveLength(3);
    // 基音は部分音の中で一番低い（比 1）。揺らぎ ±0.3% を許す
    const midiLow = midiOf(Math.min(...low.map((o) => o.frequency.value)));
    const midiHigh = midiOf(Math.min(...high.map((o) => o.frequency.value)));
    const use = [69, 73, 76, 78, 81]; // Dmaj9 の使う音（1 小節目）
    const near12 = (m) => use.find((u) => Math.abs(u - m) < 0.1);
    expect(near12(midiLow)).toBeDefined();
    expect(near12(midiHigh)).toBeDefined();
    expect(Math.round(midiLow)).toBeGreaterThanOrEqual(72);
    // 上の音は下の音の 1 つか 2 つ上
    const gap = use.indexOf(near12(midiHigh)) - use.indexOf(near12(midiLow));
    expect([1, 2]).toContain(gap);
  });

  it('(i) stop の後の tick は新しい小節を組まない', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    music.tick(0);
    const before = ctx.oscs.length;
    music.stop(0.5);
    music.tick(10);
    music.tick(20);
    expect(ctx.oscs.length).toBe(before);
    // 全部の層と拾う音は 0.3 秒で 0 になる（0.5 から 0.8 まで）
    const fades = ctx.params.some((p) =>
      p.events.some((e) => e.kind === 'ramp' && e.v === 0 && near(e.t, 0.8)),
    );
    expect(fades).toBe(true);
  });
});

describe('層の予定（setLayers）', () => {
  it('(h) 層 2 は次の小節の頭（約 3.158）から 2 秒で 1 になる予定が入り、同じ値で 2 回呼んでも増えない', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    music.setLayers({ 2: true, 3: false }, 1.0);
    const rampsTo1 = () =>
      ctx.params.filter((p) => p.events.some((e) => e.kind === 'ramp' && e.v === 1 && near(e.t, BAR + 2)));
    expect(rampsTo1()).toHaveLength(1);
    const layer2 = rampsTo1()[0];
    expect(layer2.events.some((e) => e.kind === 'set' && e.v === 0 && near(e.t, BAR))).toBe(true);
    // 同じ値をもう一度呼んでも予定は増えない
    const count = ctx.params.reduce((n, p) => n + p.events.length, 0);
    music.setLayers({ 2: true, 3: false }, 1.0);
    expect(ctx.params.reduce((n, p) => n + p.events.length, 0)).toBe(count);
    // 層 3 は False のままなので、予定は入らない（層 3 の 2 秒後の 1 も無い）
    expect(
      ctx.params.some((p) => p.events.some((e) => e.kind === 'ramp' && near(e.t, BAR + 2) && e.v === 0)),
    ).toBe(false);
  });
});

describe('パッドの音量（setPadLevel）', () => {
  it('(f) setPadLevel(0.35, 1.0) は 1.0 から 2 秒（3.0 まで）で 0.35 へ動かす予定を入れ、同じ値では入れない', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    const rampsTo35 = () =>
      ctx.params.filter((p) => p.events.some((e) => e.kind === 'ramp' && e.v === 0.35 && near(e.t, 3.0)));
    music.setPadLevel(0.35, 1.0);
    expect(rampsTo35()).toHaveLength(1);
    // 1.0 の時点で今の音量（1）から始める
    expect(rampsTo35()[0].events.some((e) => e.kind === 'set' && e.v === 1 && near(e.t, 1.0))).toBe(true);
    // 同じ値をもう一度呼んでも予定は増えない
    const count = ctx.params.reduce((n, p) => n + p.events.length, 0);
    music.setPadLevel(0.35, 5.0);
    expect(ctx.params.reduce((n, p) => n + p.events.length, 0)).toBe(count);
  });
});

describe('同じ seed', () => {
  it('(j) 同じ seed なら同じ音（周波数と時刻の列が一致）。違う seed なら違う', () => {
    /** 同じ操作をして、記録された発音の列（種類・周波数・開始時刻）を返す */
    const run = (seed) => {
      const ctx = fakeContext();
      const music = createMusic(ctx, fakeOut(), { seed });
      music.tick(0);
      music.tick(0.5);
      music.setLayers({ 2: true, 3: true }, 0);
      music.pickup(1.0);
      return ctx.oscs.map((o) => [o.type, o.frequency.value, o.startAt]);
    };
    expect(run(7)).toEqual(run(7));
    expect(run(8)).not.toEqual(run(7));
  });
});

describe('音の部品（music-voices）', () => {
  it('ソフトクリップの曲線は 0 を通り、奇関数で、入力 1 付近で 1 未満に抑える', () => {
    const curve = softClipCurve();
    const mid = (curve.length - 1) / 2;
    expect(curve[Math.round(mid)]).toBeCloseTo(0, 3);
    expect(curve[curve.length - 1]).toBeLessThan(1);
    expect(curve[0]).toBeCloseTo(-curve[curve.length - 1], 6);
  });

  it('残響の応答は 1.2 秒で −60dB ほどに減衰する（左右のチャンネルは別のノイズ）', () => {
    const ctx = fakeContext();
    const ir = reverbImpulse(ctx, createRng(3));
    const d = ir.getChannelData(0);
    const n = d.length;
    expect(n).toBe(Math.round(1.2 * RATE));
    const mean = (from, to) => {
      let s = 0;
      for (let i = from; i < to; i++) s += Math.abs(d[i]);
      return s / (to - from);
    };
    const tenth = Math.floor(n / 10);
    expect(mean(n - tenth, n)).toBeLessThan(mean(0, tenth) * 0.05);
    expect(ir.getChannelData(1)).not.toEqual(d);
  });
});

describe('和音と効果音の入口（chordAt・sfxIn・reverbIn）', () => {
  it('chordAt は tick の前は 0、そのあとは時刻どおりの和音の番号（4 小節で一周）', () => {
    const ctx = fakeContext();
    const music = createMusic(ctx, fakeOut(), { seed: 1 });
    expect(music.chordAt(5)).toBe(0);
    music.tick(0);
    expect(music.chordAt(0.1)).toBe(0);
    expect(music.chordAt(BAR + 0.1)).toBe(1);
    expect(music.chordAt(3 * BAR + 0.1)).toBe(3);
    expect(music.chordAt(4 * BAR + 0.1)).toBe(0);
  });

  it('sfxIn は直接だけ out へつなぎ、reverbIn は残響（convolver）を通って out へ', () => {
    const ctx = fakeContext();
    const out = fakeOut();
    const music = createMusic(ctx, out, { seed: 1 });
    expect(music.sfxIn.edges).toEqual([out]);
    expect(music.reverbIn.edges).toHaveLength(1);
    const reverb = music.reverbIn.edges[0];
    expect(reverb.kind).toBe('convolver');
    expect(reverb.edges).toEqual([out]);
  });
});
