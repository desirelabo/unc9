// 音の経路（engine.js）と音の入口（index.js）を、偽の AudioContext（ノードの生成と接続を記録する）で確かめる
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
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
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
    createDynamicsCompressor: () => node('compressor'),
    createBiquadFilter: () => node('biquad', { Q: param() }),
    createConvolver: () => node('convolver'),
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

/** 1 frame 分の前後の状態を作って、音を鳴らす（unlock 済みの audio に与える） */
function playBetween(audio, prev, next) {
  audio.update(prev, T);
  audio.update(next, T);
}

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

describe('SE の経路', () => {
  it('SE（本物を拾う音）は圧縮を通って出る', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    playBetween(audio, s0, withPoints(s0, 30));
    const [src] = oneShots(ctx);
    expect(src).toBeDefined();
    const reach = reachable(src);
    expect([...reach].some((n) => n.kind === 'compressor')).toBe(true);
    expect(reach.has(ctx.destination)).toBe(true);
  });

  it('情報の SE（ウンコを踏んだ音・拾った音）は帯のローパスを通らない', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    playBetween(audio, s0, withStepped(s0, 1));
    playBetween(audio, withStepped(s0, 1), withPoints(withStepped(s0, 1), 15));
    const sources = oneShots(ctx);
    expect(sources.length).toBe(2);
    for (const src of sources) {
      expect([...reachable(src)].some((n) => n.kind === 'biquad')).toBe(false);
    }
  });

  it('見抜いた音は 3 音の和音（同時に 3 つの one-shot）で鳴る', () => {
    const ctx = fakeContext();
    const audio = createAudio(() => ctx);
    audio.unlock();
    const s0 = createInitialState(3);
    const spotted = { ...s0, player: { ...s0.player, clue: T.clueSeconds } };
    playBetween(audio, s0, spotted);
    expect(oneShots(ctx)).toHaveLength(3);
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

  it('createEngine は AudioContext が null なら何も作らずに null を返す', () => {
    expect(createEngine(() => null)).toBeNull();
  });
});

describe('環境音（ambience）', () => {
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
