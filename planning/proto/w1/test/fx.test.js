// 手応えの表示（render/fx.js）の振る舞いを確かめる。偽の描画先に記録して、描く・描かないの切り替わりを見る
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, SCREEN, SLOW, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';
import { drawFx } from '../src/render/fx.js';
import { GRAY } from '../src/render/floor.js';

/** 描いた文字・矩形・濃さを記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const rec = { texts: [], strokes: [], rects: [], gradients: 0 };
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    createLinearGradient: () => {
      rec.gradients++;
      return { addColorStop: noop };
    },
    fillRect: (x, y, w, h) => rec.rects.push({ x, y, w, h, alpha: ctx.globalAlpha }),
    fillText: (text, x, y) =>
      rec.texts.push({ text, x, y, alpha: ctx.globalAlpha, color: ctx.fillStyle, font: ctx.font }),
    strokeText: (text) => rec.strokes.push({ text, color: ctx.strokeStyle }),
  };
  return { ctx, rec };
}

/** 時刻と、拾った・踏んだ・減速の記録を指定した状態。引数の状態は書き換えない */
function at({ time, pickedAt = -1, pickedPoints = 0, steppedAt = -1, slowUntil = 0 }) {
  const base = createInitialState(3, DEFAULT_TUNABLES);
  return { ...base, time, player: { ...base.player, pickedAt, pickedPoints, steppedAt, slowUntil } };
}

describe('拾った点数の表示（拾ってから 0.8 秒）', () => {
  it('拾った直後は「+点数」を描く', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 5.1, pickedAt: 5, pickedPoints: 30 }));
    expect(rec.texts.map((t) => t.text)).toEqual(['+30']);
  });

  it('0.8 秒たつと描かなくなる（0.8 秒より前は描く）', () => {
    const early = recordingCtx();
    drawFx(early.ctx, at({ time: 5.79, pickedAt: 5, pickedPoints: 30 }));
    expect(early.rec.texts).toHaveLength(1);

    const late = recordingCtx();
    drawFx(late.ctx, at({ time: 5.85, pickedAt: 5, pickedPoints: 30 }));
    expect(late.rec.texts).toHaveLength(0);
  });

  it('まだ拾っていない（pickedAt＝-1）ときは描かない', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 1, pickedAt: -1, pickedPoints: 30 }));
    expect(rec.texts).toHaveLength(0);
  });

  it('上へ浮かんで消える（時間が進むほど文字の y が小さくなる）', () => {
    const ys = [5.05, 5.4].map((time) => {
      const { ctx, rec } = recordingCtx();
      drawFx(ctx, at({ time, pickedAt: 5, pickedPoints: 30 }));
      return rec.texts[0].y;
    });
    expect(ys[1]).toBeLessThan(ys[0]);
  });

  it('白抜きの太字・20px 以上・黒の縁取り（白い字に黒い縁）', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 5.1, pickedAt: 5, pickedPoints: 30 }));
    const [t] = rec.texts;
    expect(t.color).toBe(GRAY.white);
    expect(t.font).toMatch(/bold/);
    expect(Number.parseInt(t.font.match(/(\d+)px/)[1], 10)).toBeGreaterThanOrEqual(20);
    expect(rec.strokes[0].color).toBe(GRAY.black);
  });

  it('残りの濃さは時間とともに薄くなる', () => {
    const alphaAt = (time) => {
      const { ctx, rec } = recordingCtx();
      drawFx(ctx, at({ time, pickedAt: 5, pickedPoints: 30 }));
      return rec.texts[0].alpha;
    };
    expect(alphaAt(5.6)).toBeLessThan(alphaAt(5.1));
  });
});

describe('踏んだ暗がり（踏んでから 0.5 秒・ゲーム域の下端）', () => {
  it('踏んだ直後は、ゲーム域の下端に黒いにじみを描く', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 3.1, steppedAt: 3 }));
    expect(rec.gradients).toBe(1);
    const band = rec.rects[rec.rects.length - 1];
    expect(band.y + band.h).toBe(THUMB_ZONE_TOP);
    expect(band.w).toBe(SCREEN.width);
  });

  it('0.5 秒たつと描かなくなる', () => {
    const late = recordingCtx();
    drawFx(late.ctx, at({ time: 3.5, steppedAt: 3 }));
    expect(late.rec.gradients).toBe(0);
    expect(late.rec.rects).toHaveLength(0);
  });

  it('まだ踏んでいない（steppedAt＝-1）ときは描かない', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 1, steppedAt: -1 }));
    expect(rec.gradients).toBe(0);
  });
});

describe('減速中の黒い帯（左右の端・残り時間で薄くなる）', () => {
  it('減速中は左右の端に黒い細い帯を 2 本描く（幅 6px 程度）', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, at({ time: 2, slowUntil: 2 + SLOW.seconds }));
    expect(rec.rects).toHaveLength(2);
    rec.rects.forEach((r) => {
      expect(r.w).toBeGreaterThan(0);
      expect(r.w).toBeLessThanOrEqual(8);
      expect(r.h).toBe(THUMB_ZONE_TOP);
    });
    expect(rec.rects[0].x).toBe(0);
    expect(rec.rects[1].x + rec.rects[1].w).toBe(SCREEN.width);
  });

  it('減速の残りが少なくなるほど薄くなる', () => {
    const alphaAt = (time) => {
      const { ctx, rec } = recordingCtx();
      drawFx(ctx, at({ time, slowUntil: 2 + SLOW.seconds }));
      return rec.rects[0].alpha;
    };
    expect(alphaAt(2.1)).toBeGreaterThan(alphaAt(3.5));
  });

  it('減速が終わった（time が slowUntil 以上）ら描かない。減速なし（slowUntil＝0）も描かない', () => {
    const done = recordingCtx();
    drawFx(done.ctx, at({ time: 4, slowUntil: 4 }));
    expect(done.rec.rects).toHaveLength(0);

    const none = recordingCtx();
    drawFx(none.ctx, at({ time: 4, slowUntil: 0 }));
    expect(none.rec.rects).toHaveLength(0);
  });
});

describe('状態を書き換えない', () => {
  it('凍結した状態を渡しても例外にならず、同じ数だけ描く', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, deepFreeze(at({ time: 3.1, pickedAt: 3, pickedPoints: 15, steppedAt: 3, slowUntil: 5 })));
    expect(rec.texts).toHaveLength(1);
    expect(rec.gradients).toBe(1);
    // 減速の帯 2 本と、踏んだ暗がり 1 枚
    expect(rec.rects).toHaveLength(3);
  });
});
