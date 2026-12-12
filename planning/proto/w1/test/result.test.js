// 結果画面の文（点数・成否・やり直しの案内）と、このラウンドの偽物の振り返り（絵・見分けの丸・説明）を確かめる
// 靴底の絵と偽物の絵は描画をまねた関数に差し替える（実際のブラウザの描画は使わない）
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';
import { GRAY } from '../src/render/floor.js';
import { itemSpriteKind } from '../src/render/item.js';
import { drawResult } from '../src/render/result.js';
import { drawSprite } from '../src/render/sprites.js';

// 描画の登録（CSS Paint API）はブラウザ専用なので、テストでは読み込みを空にする
vi.mock('../src/render/trail.js', () => ({}));
vi.mock('../src/render/sprites.js', () => ({ drawSprite: vi.fn(), registerPainter: vi.fn() }));

/** 描いた文字（色つき）と丸を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const texts = [];
  const arcs = [];
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    filter: '',
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    arc: (x, y, r) => arcs.push({ x, y, r }),
    fillText: (text, x, y) => texts.push({ text, x, y, color: ctx.fillStyle }),
  };
  return { ctx, texts, arcs };
}

/** 結果画面の状態。引数の状態は書き換えない。time と endedAt を指定すると、やり直しの受付時刻を変えられる。seed でこのラウンドの偽物の種類を選ぶ */
function resultState({ caught, spotted, points, time = 0, endedAt = -1, seed = 1 }) {
  const base = startRound(seed, DEFAULT_TUNABLES);
  return { ...base, phase: 'result', time, score: { caught, spotted, points, endedAt } };
}

/** 4 種類の偽物（seed 0〜3 が gem・choco・curry・acorn に対応する：mimicKindOf） */
const KINDS = [
  ['gem', 0],
  ['choco', 1],
  ['curry', 2],
  ['acorn', 3],
];

const RESULTS = [
  ['追いついて見抜いた', { caught: true, spotted: true }],
  ['追いついたが見抜けなかった', { caught: true, spotted: false }],
  ['踏みすぎた', { caught: false, spotted: null }],
];

describe('drawResult（点数）', () => {
  it.each(RESULTS)('%s の結果でも「点数 N」を黒で描く', (_name, result) => {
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

  it.each(RESULTS)('%s：結果が出てから 0.8 秒未満は「タップでもう一度」を出さない', (_name, result) => {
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

describe('(d) このラウンドの偽物の振り返り（種類 4 つとも）', () => {
  it.each(KINDS)('種類 %s：偽物の絵を大きく描き、見分けの丸と説明の行を出す', (kind, seed) => {
    const { ctx, texts, arcs } = recordingCtx();
    drawResult(ctx, resultState({ caught: false, spotted: null, points: 0, seed }));
    // 偽物（fake）の近距離の絵を、画面の大きさ 100px 以上で描く
    const fake = vi
      .mocked(drawSprite)
      .mock.calls.find(([, s]) => s.kind === itemSpriteKind(kind, true, 'near'));
    expect(fake).toBeDefined();
    expect(fake[1].size).toBeGreaterThanOrEqual(100);
    // 見分けの窓を囲む白い丸（縁の黒い丸と組で描く）
    expect(arcs.length).toBeGreaterThan(0);
    // 1 行の説明（偽物と本物の違い）
    expect(texts.some((t) => t.text.startsWith('偽物は'))).toBe(true);
  });

  it('説明の行は種類ごとに違う', () => {
    const lines = KINDS.map(([, seed]) => {
      const { ctx, texts } = recordingCtx();
      drawResult(ctx, resultState({ caught: false, spotted: null, points: 0, seed }));
      return texts.find((t) => t.text.startsWith('偽物は')).text;
    });
    expect(new Set(lines).size).toBe(KINDS.length);
  });

  it.each(RESULTS)('%s の結果でも、偽物の振り返りを出す', (_name, result) => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ ...result, points: 0 }));
    expect(texts.some((t) => t.text.startsWith('偽物は'))).toBe(true);
  });

  it('(e) 凍結した結果の状態を描いても例外は出ない', () => {
    const { ctx } = recordingCtx();
    expect(() =>
      drawResult(ctx, deepFreeze(resultState({ caught: true, spotted: true, points: 5 }))),
    ).not.toThrow();
  });
});
