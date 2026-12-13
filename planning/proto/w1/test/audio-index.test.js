// 音の入口（index.js）を偽の AudioContext で確かめる：拾う音（鍵盤の音）・3 層の楽曲・結果の画面・ほかの SE
import { describe, expect, it, vi } from 'vitest';
import { createAudio } from '../src/audio/index.js';
import { DEFAULT_TUNABLES, ITEM_POINTS } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 60 }; // 既定の制限時間（180 秒）ではなく 60 秒に固定する
const RATE = 8000; // 試験は小さいサンプリング周波数で行い、1 件を速く保つ

// 楽曲の呼び出し（setLayers・setPadLevel）を数えるため、createMusic の結果を包む。動きはそのまま。
const spy = vi.hoisted(() => ({ music: null }));
vi.mock('../src/audio/music.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createMusic: (...args) => {
      const m = actual.createMusic(...args);
      spy.music = { ...m, setLayers: vi.fn(m.setLayers), setPadLevel: vi.fn(m.setPadLevel) };
      return spy.music;
    },
  };
});

/** 偽の AudioContext。生成したノードを nodes に、接続と予定（ゲインの変化・オシレーターの開始）を記録する */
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

/** 鍵盤の音などのオシレーター（楽曲の音はすべてこれで鳴る） */
const oscillators = (ctx) => ctx.nodes.filter((n) => n.kind === 'osc');
/** 1 回だけ鳴らす波形（one-shot）のソース。環境音のループは除く */
const oneShotBuffers = (ctx) => ctx.nodes.filter((n) => n.kind === 'source' && n.loop === false);
/** ゲインを value へ向ける予定（linearRampToValueAtTime）の数。層の入り（1）と消え（0）を数える */
const rampsTo = (ctx, value) =>
  ctx.nodes.reduce(
    (sum, n) => sum + n.gain.linearRampToValueAtTime.mock.calls.filter(([v]) => v === value).length,
    0,
  );

/**
 * 層 2・3 の音量の、0 へ向かう予定の数。層の音量だけを数える（setLayer が予定を組み直すノードには cancelScheduledValues が呼ばれる）。
 * 効果音（sfx.js）も音量を 0 へ下げるので、全部の音量を数えると結果の画面の成功・失敗の音まで入ってしまう。
 */
const layerRampsTo = (ctx, value) =>
  ctx.nodes.reduce(
    (sum, n) =>
      n.gain && n.gain.cancelScheduledValues.mock.calls.length > 0
        ? sum + n.gain.linearRampToValueAtTime.mock.calls.filter(([v]) => v === value).length
        : sum,
    0,
  );

const withPoints = (s, points) => ({ ...s, score: { ...s.score, points } });
const withClue = (s, clue) => ({ ...s, player: { ...s.player, clue } });

/** unlock 済みの音の入口を作り、0 小節目を組ませておく（最初の update は cue を鳴らさない） */
function started() {
  const ctx = fakeContext();
  const audio = createAudio(() => ctx);
  audio.unlock();
  const s0 = createInitialState(3);
  audio.update(s0, T);
  return { ctx, audio, s0 };
}

describe('unlock の前', () => {
  it('(a) unlock の前の update は何も鳴らさず、AudioContext も作らない', () => {
    const ctx = fakeContext();
    const make = vi.fn(() => ctx);
    const audio = createAudio(make);
    const s0 = createInitialState(3);
    audio.update(s0, T);
    audio.update(withPoints(s0, 100), T);
    audio.update(withClue(s0, T.clueSeconds), T);
    expect(make).not.toHaveBeenCalled();
    expect(ctx.nodes).toHaveLength(0);
  });
});

describe('拾う音と楽曲（unlock 後）', () => {
  it('(b) 本物を拾うと鍵盤の音が 2 つ（部分音 6 つ）鳴り、one-shot の波形は鳴らさない', () => {
    const { ctx, audio, s0 } = started();
    const oscBefore = oscillators(ctx).length;
    const shotsBefore = oneShotBuffers(ctx).length;
    audio.update(withPoints(s0, ITEM_POINTS.choco), T);
    const added = oscillators(ctx).slice(oscBefore);
    expect(added).toHaveLength(6);
    // 2 音目は 70ms 遅れ（下 → 上）
    const starts = new Set(added.map((o) => o.start.mock.calls[0][0]));
    expect(starts).toEqual(new Set([0, 0.07]));
    expect(oneShotBuffers(ctx).length).toBe(shotsBefore);
  });

  it('(c) 点数が進むと層 2・3 が入り、見抜きだけでも層 2 が入る', () => {
    const { ctx, audio, s0 } = started();
    const before = rampsTo(ctx, 1);
    audio.update(withPoints(s0, 100), T);
    expect(rampsTo(ctx, 1) - before).toBe(2);

    const half = started();
    const halfBefore = rampsTo(half.ctx, 1);
    half.audio.update(withClue(half.s0, T.clueSeconds / 2), T); // 進み 0.5 → 層 2 だけ
    expect(rampsTo(half.ctx, 1) - halfBefore).toBe(1);
  });

  it('(d) 結果の画面に入ると層 2・3 が消え、パッド（層 1）は残る', () => {
    const { ctx, audio, s0 } = started();
    const full = withPoints(s0, 100);
    audio.update(full, T);
    const offBefore = layerRampsTo(ctx, 0);
    const result = { ...full, phase: 'result', score: { ...full.score, caught: true, endedAt: 1 } };
    audio.update(result, T);
    // 消えたのは層 2・3 の 2 本だけ（パッドは 0 へ向かわない）
    expect(layerRampsTo(ctx, 0) - offBefore).toBe(2);
  });

  it('(f) 新しいラウンド（時刻が戻る）では層の状態を最初に戻し、また層 2・3 が入る', () => {
    const { ctx, audio, s0 } = started();
    const full = withPoints(s0, 100);
    audio.update(full, T);
    audio.update(
      { ...full, time: 5, phase: 'result', score: { ...full.score, caught: false, endedAt: 5 } },
      T,
    );
    const onBefore = rampsTo(ctx, 1);
    audio.update(withPoints(createInitialState(3), 100), T);
    expect(rampsTo(ctx, 1) - onBefore).toBe(2);
  });

  it('(e) 踏んだ音（stepFake）は sfx で鳴る（engine.play の one-shot は作らず、発音が増える）', () => {
    const { ctx, audio, s0 } = started();
    const shotsBefore = oneShotBuffers(ctx).length;
    const oscBefore = oscillators(ctx).length;
    audio.update({ ...s0, player: { ...s0.player, stepped: s0.player.stepped + 1 } }, T);
    expect(oneShotBuffers(ctx).length).toBe(shotsBefore);
    expect(oscillators(ctx).length - oscBefore).toBe(4); // MIDI 69・70 の 2 音 × 部分音 2 つ
  });
});

// 制限時間 60 秒。残り 10 秒になるのは time 50
const QUIET_TIME = 50;
const at = (s, time) => ({ ...s, time });
const withResult = (s) => ({ ...s, phase: 'result', score: { ...s.score, caught: true, endedAt: s.time } });

describe('残り 10 秒の静けさ', () => {
  it('(a) 残り 11 秒では何もしない（層もパッドも変えない）', () => {
    const { audio, s0 } = started();
    const full = withPoints(s0, 100);
    audio.update(full, T);
    spy.music.setLayers.mockClear();
    spy.music.setPadLevel.mockClear();
    audio.update(at(full, QUIET_TIME - 1), T); // 残り 11 秒
    expect(spy.music.setLayers).not.toHaveBeenCalled();
    expect(spy.music.setPadLevel).not.toHaveBeenCalled();
  });

  it('(b) 残り 10 秒で層 2・3 を消し、パッドを 0.35 にする。続くフレームでは繰り返さない', () => {
    const { audio, s0 } = started();
    const full = withPoints(s0, 100);
    audio.update(full, T);
    spy.music.setLayers.mockClear();
    spy.music.setPadLevel.mockClear();
    const quiet = at(full, QUIET_TIME);
    audio.update(quiet, T);
    expect(spy.music.setLayers).toHaveBeenCalledTimes(1);
    expect(spy.music.setLayers).toHaveBeenCalledWith({ 2: false, 3: false }, 0);
    expect(spy.music.setPadLevel).toHaveBeenCalledTimes(1);
    expect(spy.music.setPadLevel).toHaveBeenCalledWith(0.35, 0);
    audio.update(quiet, T);
    audio.update(at(quiet, QUIET_TIME + 1), T);
    expect(spy.music.setLayers).toHaveBeenCalledTimes(1);
    expect(spy.music.setPadLevel).toHaveBeenCalledTimes(1);
  });

  it('(c) 静けさのあとに見抜きや点数が進んでも、層は入らない', () => {
    const { audio, s0 } = started();
    audio.update(at(withPoints(s0, 100), QUIET_TIME), T);
    spy.music.setLayers.mockClear();
    spy.music.setPadLevel.mockClear();
    audio.update(at(withClue(withPoints(s0, 200), T.clueSeconds), QUIET_TIME + 2), T);
    expect(spy.music.setLayers).not.toHaveBeenCalled();
    expect(spy.music.setPadLevel).not.toHaveBeenCalled();
  });

  it('(d) 結果の画面に入るとパッドが 1 に戻る（余韻）', () => {
    const { audio, s0 } = started();
    const quiet = at(withPoints(s0, 100), QUIET_TIME);
    audio.update(quiet, T);
    spy.music.setPadLevel.mockClear();
    audio.update(withResult(at(quiet, 55)), T);
    expect(spy.music.setPadLevel).toHaveBeenCalledTimes(1);
    expect(spy.music.setPadLevel).toHaveBeenCalledWith(1, 0);
  });

  it('(e) やり直し（restart）で元に戻る：パッドは 1、層はまた点数で入る', () => {
    const { audio, s0 } = started();
    audio.update(at(withPoints(s0, 100), QUIET_TIME), T);
    const fresh = createInitialState(3);
    audio.update(fresh, T); // 時刻が戻る＝やり直し
    expect(spy.music.setPadLevel).toHaveBeenLastCalledWith(1, 0);
    spy.music.setLayers.mockClear();
    audio.update(withPoints(fresh, 100), T);
    expect(spy.music.setLayers).toHaveBeenLastCalledWith({ 2: true, 3: true }, 0);
  });
});
