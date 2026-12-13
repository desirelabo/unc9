// drawHud の検査：プレイ中だけ新しい UI（hudLayout → drawItems）を描き、結果画面では何も描かない。字は fontOf の形式。
import { describe, expect, it } from 'vitest';
import { drawHud } from '../src/render/hud.js';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';

/** 描いた字（text・font）と矩形の回数を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const rec = { texts: [], rects: 0, fonts: [] };
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    stroke: noop,
    strokeRect: noop,
    fill: noop,
    fillRect: () => (rec.rects += 1),
    measureText: (t) => ({ width: t.length * 10 }),
    fillText: (text) => {
      rec.texts.push(text);
      rec.fonts.push(ctx.font);
    },
  };
  return { ctx, rec };
}

/** プレイ中（phase を指定できる）の初期状態。引数の状態は書き換えない */
function stateIn(phase = 'playing') {
  return { ...startRound(1, DEFAULT_TUNABLES), phase };
}

describe('(g) drawHud：プレイ中は描き、結果画面では何も描かない', () => {
  it("phase 'playing' では字と矩形を描く（drawItems が ctx を使う）", () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, stateIn('playing'), DEFAULT_TUNABLES);
    expect(rec.texts.length).toBeGreaterThan(0);
    expect(rec.rects).toBeGreaterThan(0);
  });

  it("phase 'result' では何も描かない", () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, stateIn('result'), DEFAULT_TUNABLES);
    expect(rec.texts).toHaveLength(0);
    expect(rec.rects).toBe(0);
  });

  it('凍結した状態を描いても例外は出ない', () => {
    const { ctx } = recordingCtx();
    expect(() => drawHud(ctx, deepFreeze(stateIn('playing')), DEFAULT_TUNABLES)).not.toThrow();
  });
});

describe('(h) 描く字は fontOf の形式（新しい UI の字体）', () => {
  it('描いた字の font は Zen Kaku Gothic New か Dela Gothic One を含む', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, stateIn('playing'), DEFAULT_TUNABLES);
    expect(rec.fonts.length).toBeGreaterThan(0);
    for (const f of rec.fonts) expect(f).toMatch(/Zen Kaku Gothic New|Dela Gothic One/);
  });
});
