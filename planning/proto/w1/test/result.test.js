// 結果画面に点数を白黒で出すことを確かめる（靴底の絵は描画をまねた関数に差し替える）
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { GRAY } from '../src/render/floor.js';
import { drawResult } from '../src/render/result.js';

// 描画の登録（CSS Paint API）はブラウザ専用なので、テストでは読み込みを空にする
vi.mock('../src/render/trail.js', () => ({}));
vi.mock('../src/render/sprites.js', () => ({ drawSprite: () => {} }));

/** 描いた文字（色つき）を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const texts = [];
  const ctx = {
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    filter: '',
    save: () => {},
    restore: () => {},
    fillRect: () => {},
    fillText: (text) => texts.push({ text, color: ctx.fillStyle }),
  };
  return { ctx, texts };
}

/** 結果画面の状態。引数の状態は書き換えない。time と endedAt を指定すると、やり直しの受付時刻を変えられる */
function resultState({ caught, spotted, points, time = 0, endedAt = -1 }) {
  const base = startRound(1, DEFAULT_TUNABLES);
  return { ...base, phase: 'result', time, score: { caught, spotted, points, endedAt } };
}

describe('drawResult（点数）', () => {
  it.each([
    ['追いついて見抜いた', { caught: true, spotted: true }],
    ['追いついたが見抜けなかった', { caught: true, spotted: false }],
    ['踏みすぎた', { caught: false, spotted: null }],
  ])('%s の結果でも「点数 N」を黒で描く', (_name, result) => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ ...result, points: 42 }));
    const line = texts.find((t) => t.text === '点数 42');
    expect(line).toBeDefined();
    expect(line.color).toBe(GRAY.black);
  });

  it('点数が 0 でも「点数 0」と描く', () => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ caught: false, spotted: null, points: 0 }));
    expect(texts.some((t) => t.text === '点数 0')).toBe(true);
  });

  it.each([
    ['追いついて見抜いた', { caught: true, spotted: true }],
    ['追いついたが見抜けなかった', { caught: true, spotted: false }],
    ['踏みすぎた', { caught: false, spotted: null }],
  ])('%s：結果が出てから 0.8 秒未満は「タップでもう一度」を出さない', (_name, result) => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ ...result, points: 0, time: 60.3, endedAt: 60 }));
    expect(texts.some((t) => t.text === 'タップでもう一度')).toBe(false);
  });

  it('0.8 秒たてば「タップでもう一度」を出す', () => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ caught: false, spotted: null, points: 0, time: 60.8, endedAt: 60 }));
    expect(texts.some((t) => t.text === 'タップでもう一度')).toBe(true);
  });
});
