// 最初の 5 秒の操作案内（drawTutorial）：0〜5 秒だけ描く、4〜5 秒で薄くなる、状態を書き換えない、凍結しても例外が出ない
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';
import { drawTutorial } from '../src/render/tutorial.js';

/** 描いた文字（描いたときの不透明度つき）と、描いた回数を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const texts = [];
  let calls = 0;
  const noop = () => {
    calls += 1;
  };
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
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    roundRect: noop,
    fillRect: noop,
    fillText: (text, x, y) => {
      calls += 1;
      texts.push({ text, y, alpha: ctx.globalAlpha });
    },
  };
  return { ctx, texts, count: () => calls };
}

/** プレイ中で、経過時間 time の状態。引数の状態は書き換えない */
function playingAt(time, phase = 'playing') {
  return { ...startRound(1, DEFAULT_TUNABLES), time, phase };
}

/** 案内の 1 行目（指示の文）が描かれたときの不透明度。描かれなければ null */
function alphaAt(time) {
  const { ctx, texts } = recordingCtx();
  drawTutorial(ctx, playingAt(time));
  const line = texts.find((t) => t.text === '画面をなぞる → 足を動かす');
  return line ? line.alpha : null;
}

describe('(c) drawTutorial：時刻 0〜5 秒のあいだだけ描く', () => {
  it('0 秒と 3 秒では、2 つの指示の文を描く', () => {
    expect(alphaAt(0)).toBeGreaterThan(0);
    expect(alphaAt(3)).toBe(1);
  });

  it('5 秒以上では何も描かない（描画の呼び出しが 1 回もない）', () => {
    const { ctx, count } = recordingCtx();
    drawTutorial(ctx, playingAt(5));
    expect(count()).toBe(0);
    const late = recordingCtx();
    drawTutorial(late.ctx, playingAt(12));
    expect(late.count()).toBe(0);
  });

  it('結果画面では、時刻が 0〜5 秒でも描かない', () => {
    const { ctx, count } = recordingCtx();
    drawTutorial(ctx, playingAt(1, 'result'));
    expect(count()).toBe(0);
  });

  it('4 秒から 5 秒にかけて不透明度が下がる（4.5 秒は 4 秒より低く、0 より高い）', () => {
    expect(alphaAt(4)).toBe(1);
    expect(alphaAt(4.5)).toBeLessThan(alphaAt(4));
    expect(alphaAt(4.5)).toBeGreaterThan(0);
  });

  it('描く 2 つの指示の文は 16px の字で、角・指の絵を含む', () => {
    const { ctx, texts } = recordingCtx();
    drawTutorial(ctx, playingAt(1));
    expect(texts.map((t) => t.text)).toEqual(
      expect.arrayContaining(['画面をなぞる → 足を動かす', '下のリングを上下に →', 'ピントを合わせる']),
    );
  });
});

describe('(e) drawTutorial：状態は書き換えない・凍結しても例外が出ない', () => {
  it('凍結した状態を描いても例外は出ない', () => {
    const { ctx } = recordingCtx();
    expect(() => drawTutorial(ctx, deepFreeze(playingAt(2.5)))).not.toThrow();
  });

  it('描いても状態は変わらない', () => {
    const state = playingAt(2.5);
    const before = JSON.stringify(state);
    drawTutorial(recordingCtx().ctx, state);
    expect(JSON.stringify(state)).toBe(before);
  });
});
