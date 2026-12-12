// 音の経路（engine.js）と環境音（ambience.js）を、偽の AudioContext（ノードの生成と接続を記録する）で確かめる
import { describe, expect, it, vi } from 'vitest';
import { createAmbience } from '../src/audio/ambience.js';
import { createEngine } from '../src/audio/engine.js';
import { createAudio } from '../src/audio/index.js';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';

const T = DEFAULT_TUNABLES; // clueSeconds 15
const RATE = 8000; // 試験は小さいサンプリング周波数で行い、1 件を速く保つ

/** 偽の AudioContext。生成したノードを nodes に、接続の向きを各ノードの edges に記録する */
function fakeContext() {
  const nodes = [];
  const param = () => ({
    value: 0,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = (kind, extra = {}) => {
    const n = { kind, edges: [], disconnect: vi.fn(), gain: param(), frequency: param(), ...extra };
    n.connect = vi.fn((to) => {
      n.edges.push(to);
      return to;
    });
    nodes.push(n);
    return n;
  };
  return {
    sampleRate: RATE,
    currentTime: 0,
    nodes,
    // 出力先は AudioContext が用意するもので、こちらが作るノードではないので記録しない
    destination: { kind: 'destination', edges: [] },
    suspend: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve()),
    createGain: () => node('gain'),
    createBiquadFilter: () => node('biquad', { Q: param() }),
    createConvolver: () => node('convolver'),
    createDynamicsCompressor: () => node('compressor'),
    createWaveShaper: () => node('shaper', { curve: null, oversample: 'none' }),
    createOscillator: () => node('osc', { type: 'sine', start: vi.fn(), stop: vi.fn() }),
    createBufferSource: () => node('source', { start: vi.fn(), loop: false, buffer: null }),
    createBuffer: (channels, length, rate) => {
      const data = new Float32Array(length);
      return { channels, length, rate, getChannelData: () => data };
    },
  };
}

/** 出発点から接続をたどって届く先の一覧（出発点を含む） */
function reachable(from) {
  const seen = new Set();
  const stack = [from];
  while (stack.length > 0) {
    const n = stack.pop();
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...n.edges);
  }
  return seen;
}

/** 1 回だけ鳴らす音（one-shot）のソース。環境音のループは除く */
const oneShots = (ctx) => ctx.nodes.filter((n) => n.kind === 'source' && n.loop === false);

/** 点数を増やした状態・踏んだ回数を増やした状態を作る */
const withPoints = (s, add) => ({ ...s, score: { ...s.score, points: s.score.points + add } });
const withStepped = (s, add) => ({ ...s, player: { ...s.player, stepped: s.player.stepped + add } });

describe('unlock の前後', () => {
  it('unlock の前は AudioContext もノードも作らない。unlock で 1 回だけ作る', () => {
    const ctx = fakeContext();
    const make = vi.fn(() => ctx);
    const audio = createAudio(make);
    const s0 = createInitialState(3);
    audio.update(s0, T);
    audio.update(withPoints(s0, 30), T);
    audio.setHidden(true);
    expect(make).not.toHaveBeenCalled();
    expect(ctx.nodes).toHaveLength(0);

    audio.unlock();
    audio.unlock();
    expect(make).toHaveBeenCalledTimes(1);
    expect(ctx.nodes.length).toBeGreaterThan(0);
  });

  it('AudioContext が無い環境（Node）でも、import と操作で落ちない', () => {
    const audio = createAudio();
    const s0 = createInitialState(3);
    expect(() => {
      audio.unlock();
      audio.setHidden(false);
      audio.update(s0, T);
      audio.update(withPoints(s0, 30), T);
    }).not.toThrow();
  });

  it('裏に回ると suspend、戻ると resume を呼ぶ', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    audio.setHidden(true);
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    audio.setHidden(false);
    expect(ctx.resume).toHaveBeenCalled();
  });
});

describe('効果音（sfx）の経路（圧縮器を使わず、軟クリップを通す）', () => {
  /** 効果音の発音（オシレーター）。鍵盤の音も踏んだ音も、sfx.js は oscillator で鳴らす */
  const sfxOscs = (ctx) => ctx.nodes.filter((n) => n.kind === 'osc');

  /**
   * prev の後に next へ進めたときに増えた発音（効果音のもの）だけを返す。
   * 楽曲は小節を組むときにも発音を作るので、prev の時点までに作られたものは数えない。
   */
  function sfxAdded(audio, ctx, prev, next) {
    audio.update(prev, T);
    const before = sfxOscs(ctx).length;
    audio.update(next, T);
    return sfxOscs(ctx).slice(before);
  }

  it('圧縮器は作らず、効果音は 楽曲の入口（sfxIn）から WaveShaper（軟クリップ）を通って出る', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    const added = sfxAdded(audio, ctx, s0, withStepped(s0, 1));
    expect(ctx.nodes.some((n) => n.kind === 'compressor')).toBe(false);
    expect(added.length).toBeGreaterThan(0);
    const reach = reachable(added[0]);
    expect([...reach].some((n) => n.kind === 'shaper')).toBe(true);
    expect(reach.has(ctx.destination)).toBe(true);
  });

  it('効果音（情報の音：ウンコを踏んだ音）は帯のローパスを通らない', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    sfxAdded(audio, ctx, s0, withStepped(s0, 1));
    ctx.currentTime = 1; // 150ms の間隔を空けて、2 回目も鳴らす
    const second = sfxAdded(audio, ctx, withStepped(s0, 1), withStepped(s0, 2));
    expect(second.length).toBeGreaterThan(0);
    for (const o of second) {
      expect([...reachable(o)].some((n) => n.kind === 'biquad')).toBe(false);
    }
  });

  it('見抜いた音は鍵盤の音 4 つ（0・80・160・240ms）で鳴り、軟クリップを通る', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    const spotted = { ...s0, player: { ...s0.player, clue: T.clueSeconds } };
    const added = sfxAdded(audio, ctx, s0, spotted);
    const starts = [...new Set(added.map((o) => Math.round(o.start.mock.calls[0][0] * 1000)))];
    expect(starts.sort((a, b) => a - b)).toEqual([0, 80, 160, 240]);
    expect([...reachable(added[0])].some((n) => n.kind === 'shaper')).toBe(true);
  });
});

describe('engine（音の経路と上限）', () => {
  it('同時発音は 16 まで。鳴り終わると 1 つ空き、そのノードは外される', () => {
    const ctx = fakeContext();
    const engine = createEngine(() => ctx);
    const results = Array.from({ length: 20 }, () => engine.play(new Float32Array(4)));
    expect(results.filter(Boolean)).toHaveLength(16);
    expect(oneShots(ctx)).toHaveLength(16);

    const first = oneShots(ctx)[0];
    first.onended();
    expect(first.disconnect).toHaveBeenCalled();
    expect(engine.play(new Float32Array(4))).toBe(true);
  });

  it('setMix は帯のローパスの境目を、50ms の時定数でなめらかに動かす', () => {
    const ctx = fakeContext();
    const engine = createEngine(() => ctx);
    const band = (cutoffHz, muffle = 0) => ({
      bands: [
        { name: 'near', cutoffHz, gain: 0.5 },
        { name: 'mid', cutoffHz: 500, gain: 0.5 },
        { name: 'far', cutoffHz: 500, gain: 0.5 },
      ],
      tension: 0,
      slow: muffle,
      zone: 'platform',
      muffle,
    });
    const [near] = ctx.nodes.filter((n) => n.kind === 'biquad');
    engine.setMix(band(16000));
    expect(near.frequency.setTargetAtTime).toHaveBeenLastCalledWith(16000, 0, 0.05);
    engine.setMix(band(16000, 1));
    expect(near.frequency.setTargetAtTime).toHaveBeenLastCalledWith(6400, 0, 0.05);
  });

  it('軟クリップは WaveShaper（4 倍のオーバーサンプル・4096 点の曲線）で、圧縮器は無い', () => {
    const ctx = fakeContext();
    createEngine(() => ctx);
    const shaper = ctx.nodes.find((n) => n.kind === 'shaper');
    expect(shaper.oversample).toBe('4x');
    expect(shaper.curve.length).toBe(4096);
  });

  it('楽曲の入口（musicIn）は帯のローパスを通らず、軟クリップへ入る', () => {
    const ctx = fakeContext();
    const engine = createEngine(() => ctx);
    const reach = reachable(engine.musicIn);
    expect([...reach].some((n) => n.kind === 'shaper')).toBe(true);
    expect([...reach].some((n) => n.kind === 'biquad')).toBe(false);
  });

  it('createEngine は AudioContext が null なら何も作らずに null を返す', () => {
    expect(createEngine(() => null)).toBeNull();
  });
});

describe('環境音（ambience）', () => {
  it('ピンクノイズの音源は 12 秒のループで、lowpass 2000Hz を通り、7 秒周期で揺れる', () => {
    const ctx = fakeContext();
    const engine = createEngine(() => ctx);
    createAmbience(engine);
    const src = ctx.nodes.find((n) => n.kind === 'source');
    expect(src.loop).toBe(true);
    expect(src.buffer.length).toBe(12 * RATE);
    expect(src.edges[0].kind).toBe('biquad');
    expect(src.edges[0].frequency.value).toBe(2000);
    const lfo = ctx.nodes.find((n) => n.kind === 'osc');
    expect(lfo.frequency.value).toBeCloseTo(1 / 7);
  });

  it('通路に入ると通路の反響が上がり、ホームの反響が下がる（作った順は ホーム → 通路）', () => {
    const ctx = fakeContext();
    const engine = createEngine(() => ctx);
    const ambience = createAmbience(engine);
    const [platformConv, corridorConv] = ctx.nodes.filter((n) => n.kind === 'convolver');
    const platformZone = platformConv.edges[0];
    const corridorZone = corridorConv.edges[0];
    const mix = { bands: [], tension: 0, slow: 0, zone: 'corridor', muffle: 0 };
    ambience.update(mix);
    expect(corridorZone.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.2);
    expect(platformZone.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.2);
  });
});
