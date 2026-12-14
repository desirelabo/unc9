// 層の決め方（music-plan.js）の試験。純粋関数なので、Web Audio なしで確かめる。
import { describe, expect, it } from 'vitest';
import {
  LAYER_HOLD_SECONDS,
  LAYER_OFF_WIDTH,
  LAYER_ON,
  layersFor,
  progressOf,
} from '../src/audio/music-plan.js';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';

/** 前回の戻り値を引き継いで、時刻 now に progress を与える */
const step = (prev, progress, now) => layersFor(progress, prev, now);

describe('層の決め方（layersFor）', () => {
  it('(a) progress 0 では層 2 も層 3 も入らない', () => {
    const r = step(null, 0, 0);
    expect(r.layers).toEqual({ 2: false, 3: false });
  });

  it('(b) progress 0.3 で層 2 が入り、0.7 で層 3 が入る', () => {
    const a = step(null, 0.3, 0);
    expect(a.layers).toEqual({ 2: true, 3: false });
    const b = step(a, 0.7, 1);
    expect(b.layers).toEqual({ 2: true, 3: true });
  });

  it('(c) 入った直後に progress が下がっても、4 秒は消えない', () => {
    const on = step(null, 0.3, 0);
    const later = step(on, 0, 1);
    expect(later.layers[2]).toBe(true);
    const at3s = step(on, 0, 3.9);
    expect(at3s.layers[2]).toBe(true);
  });

  it('(d) 4 秒後でも progress が 0.2 以上なら層 2 は残り、0.19 なら消える（ヒステリシス）', () => {
    const on = step(null, 0.3, 0);
    expect(LAYER_HOLD_SECONDS).toBe(4);
    const stays = step(on, 0.2, LAYER_HOLD_SECONDS);
    expect(stays.layers[2]).toBe(true);
    const goes = step(on, 0.19, LAYER_HOLD_SECONDS);
    expect(goes.layers[2]).toBe(false);
    expect(goes.changedAt[2]).toBe(LAYER_HOLD_SECONDS);
  });

  it('入れた・消したあとの 4 秒は、もう一方向へも変えない', () => {
    const on = step(null, 0.3, 0);
    const off = step(on, 0.19, LAYER_HOLD_SECONDS);
    const tooSoon = step(off, 0.5, LAYER_HOLD_SECONDS + 1);
    expect(tooSoon.layers[2]).toBe(false);
    const enough = step(off, 0.5, LAYER_HOLD_SECONDS * 2);
    expect(enough.layers[2]).toBe(true);
  });

  it('境目と幅と 4 秒は export されていて、入れる境目は 0.3 と 0.7', () => {
    expect(LAYER_ON).toEqual({ 2: 0.3, 3: 0.7 });
    expect(LAYER_OFF_WIDTH).toBe(0.1);
  });
});

describe('progressOf（経過時間の割合＋点数）', () => {
  const tunables = { ...DEFAULT_TUNABLES, roundSeconds: 60 };

  it('(e) 経過 30 秒（制限時間 60 秒の半分）と点数 30 で 0.8', () => {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    const state = { ...base, time: 30, score: { ...base.score, points: 30 } };
    expect(progressOf(state, tunables)).toBeCloseTo(0.8, 9);
  });

  it('経過時間の割合は 0〜1 に収まる（制限時間を過ぎても 1 まで）', () => {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    expect(progressOf({ ...base, time: 0 }, tunables)).toBe(0);
    expect(progressOf({ ...base, time: 999 }, tunables)).toBe(1);
  });

  it('旧ルールの見抜きの累計（player.clue）には左右されない', () => {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    const state = { ...base, time: 0, player: { ...base.player, clue: 999 } };
    expect(progressOf(state, tunables)).toBe(0);
  });
});
