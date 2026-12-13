// 最初の 5 秒の操作案内（drawTutorial）：配置（introLayout）→ 描画（drawItems）の 1 段だけになっていることを確かめる
// 0〜4 秒は濃く、4〜5 秒は薄くなり、5 秒以降は何も描かない。状態を書き換えない、凍結しても例外が出ない
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';
import { drawTutorial } from '../src/render/tutorial.js';
import { ALPHA, TYPE, fontOf } from '../src/render/ui-tokens.js';

/** 描いた文字（字・不透明度つき）と、描いた回数を記録する偽の描画先。実際には描かない */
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
    fillRect: noop,
    fillText: (text) => {
      calls += 1;
      texts.push({ text, font: ctx.font, alpha: ctx.globalAlpha });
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

describe('(e-1) drawTutorial：時刻 0〜5 秒のあいだだけ描く', () => {
  it('時刻 0 では、2 つの指示の文を描く', () => {
    const { ctx, texts } = recordingCtx();
    drawTutorial(ctx, playingAt(0));
    expect(texts.map((t) => t.text)).toEqual(
      expect.arrayContaining(['画面をなぞる → 足を動かす', 'リングを上下に → ピントを合わせる']),
    );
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
});

describe('(e-2) 4 秒から 5 秒にかけて薄くなる', () => {
  it('0〜4 秒は濃い（most）より濃く、4 秒を過ぎても字は most のまま', () => {
    expect(alphaAt(1)).toBe(1);
    expect(alphaAt(4.2)).toBe(ALPHA.most);
    expect(alphaAt(4.7)).toBe(ALPHA.most); // 字は読める濃さを保つ（線・丸だけ half）
  });
});

describe('(f) 字は fontOf の形式（トークンの字だけ）', () => {
  it('描く字はすべて TYPE のどれか', () => {
    const tokenFonts = Object.keys(TYPE).map((name) => fontOf(name));
    const { ctx, texts } = recordingCtx();
    drawTutorial(ctx, playingAt(1));
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(tokenFonts).toContain(t.font);
  });
});

describe('(e-3) drawTutorial：状態は書き換えない・凍結しても例外が出ない', () => {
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
