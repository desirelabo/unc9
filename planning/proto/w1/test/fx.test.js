// 手応えの表示（render/fx.js）の振る舞いを確かめる。偽の描画先に記録して、描く・描かないの切り替わりを見る
import { describe, expect, it } from 'vitest';
import { CAMERA, DEFAULT_TUNABLES, SCREEN, SLOW, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { footDepth } from '../src/core/foot.js';
import { createInitialState, deepFreeze } from '../src/core/state.js';
import { drawFx, dimAt, pumpAt, ringAt, sparklesAt } from '../src/render/fx.js';
import { GRAY } from '../src/render/floor.js';

/** 描いた文字・矩形・濃さ・楕円・塗りを記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const rec = {
    texts: [],
    strokes: [],
    rects: [],
    gradients: 0,
    radials: [],
    ellipses: [],
    fills: 0,
    lines: [],
  };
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
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    stroke: () => rec.lines.push({ color: ctx.strokeStyle, lw: ctx.lineWidth, alpha: ctx.globalAlpha }),
    fill: () => {
      rec.fills++;
    },
    ellipse: (x, y, rx, ry) =>
      rec.ellipses.push({ x, y, rx, ry, alpha: ctx.globalAlpha, color: ctx.strokeStyle }),
    createLinearGradient: () => {
      rec.gradients++;
      return { addColorStop: noop };
    },
    createRadialGradient: (...args) => {
      const stops = [];
      rec.radials.push({ x: args[3], y: args[4], r: args[5], stops });
      return { addColorStop: (o, c) => stops.push({ o, c }) };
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

/** 拾った時刻 5 秒・点数 30 の状態を、拾ってから age 秒後の時刻で描いた記録 */
function drawPickedAge(age, pickedPoints = 30) {
  const { ctx, rec } = recordingCtx();
  drawFx(ctx, at({ time: 5 + age, pickedAt: 5, pickedPoints }));
  return rec;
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

describe('拾った瞬間の演出（第 1 段）：(a) 拾っていない・0.5 秒より後は何も描かない', () => {
  it('拾っていない（pickedAt＝-1）と、拾う前（時刻が拾った時刻より前）は何も描かない', () => {
    const none = recordingCtx();
    drawFx(none.ctx, at({ time: 1, pickedAt: -1, pickedPoints: 30 }));
    expect(none.rec.ellipses).toHaveLength(0);
    expect(none.rec.fills).toBe(0);
    expect(none.rec.radials).toHaveLength(0);

    const before = recordingCtx();
    drawFx(before.ctx, at({ time: 4.9, pickedAt: 5, pickedPoints: 30 }));
    expect(before.rec.ellipses).toHaveLength(0);
    expect(before.rec.fills).toBe(0);
    expect(before.rec.radials).toHaveLength(0);
  });

  it('0.5 秒たつと、輪・きらめき・暗がりは描かない（+N はまだ残る）', () => {
    const rec = drawPickedAge(0.5);
    expect(rec.ellipses).toHaveLength(0);
    expect(rec.fills).toBe(0);
    expect(rec.radials).toHaveLength(0);
    expect(rec.texts).toHaveLength(1);
  });
});

describe('(b) 床の輪：足元から半径 0.15→0.6m に 0.3 秒で広がり、不透明度 0.8→0', () => {
  it('0 秒・0.15 秒・0.3 秒の値が表どおり', () => {
    expect(ringAt(0)).toEqual({ radius: 0.15, alpha: 0.8 });
    expect(ringAt(0.3 - 1e-9).radius).toBeCloseTo(0.8, 6);
    const mid = ringAt(0.15);
    expect(mid.radius).toBeCloseTo(0.475, 9);
    expect(mid.alpha).toBeCloseTo(0.4, 9);
    expect(ringAt(0.3)).toBeNull();
  });

  it('描くとき、足元の位置に横長の楕円（縦は横の 0.3）。暗い縁（5px）の上に白い線（3px）', () => {
    const { ctx, rec } = recordingCtx();
    const state = at({ time: 5, pickedAt: 5, pickedPoints: 30 });
    drawFx(ctx, state);
    const [e] = rec.ellipses;
    const scale = 1 / footDepth(state.player);
    const rx = 0.15 * CAMERA.lateralScale * scale;
    expect(e.rx).toBeCloseTo(rx, 9);
    expect(e.ry).toBeCloseTo(rx * 0.3, 9);
    expect(e.x).toBe(SCREEN.width / 2);
    expect(e.alpha).toBeCloseTo(0.8, 9);
    expect(rec.lines[0]).toMatchObject({ color: 'rgba(0, 0, 0, 0.35)', lw: 5 });
    expect(rec.lines[1]).toMatchObject({ color: GRAY.white, lw: 3 });
  });
});

describe('(c) きらめき：白い星 5 個が外へ散り、0.4 秒で消える', () => {
  it('0.1 秒のとき 5 個、0.4 秒では 0 個', () => {
    expect(sparklesAt(0.1, 5)).toHaveLength(5);
    expect(sparklesAt(0.4, 5)).toHaveLength(0);
  });

  it('距離は 0→56px、不透明度は 1→0 へ変わる', () => {
    const start = sparklesAt(0, 5);
    const later = sparklesAt(0.2, 5);
    expect(start[0].dist).toBe(0);
    expect(later[0].dist).toBeCloseTo(28, 9);
    expect(later[0].alpha).toBeCloseTo(0.5, 9);
  });

  it('向きは 72° おきで、拾った時刻で少しずつ回る（時刻が違えば向きも違う）', () => {
    const a = sparklesAt(0, 5);
    const b = sparklesAt(0, 5.7);
    expect(a[1].angle - a[0].angle).toBeCloseTo((2 * Math.PI) / 5, 9);
    expect(a[0].angle).not.toBeCloseTo(b[0].angle, 3);
  });

  it('描くときは星の塗りを 5 回行う', () => {
    expect(drawPickedAge(0.1).fills).toBe(5);
  });
});

describe('(d) +N の弾み：最初の 0.15 秒で 1.0→1.3→1.0 倍', () => {
  it('0 秒・0.075 秒・0.15 秒の倍率', () => {
    expect(pumpAt(0)).toBe(1);
    expect(pumpAt(0.075)).toBeCloseTo(1.3, 9);
    expect(pumpAt(0.15)).toBe(1);
  });

  it('描くとき、0.075 秒の +N の文字は約 31px（24px の 1.3 倍）', () => {
    const rec = drawPickedAge(0.075);
    const px = Number.parseInt(rec.texts[0].font.match(/(\d+)px/)[1], 10);
    expect(px).toBeGreaterThanOrEqual(30);
    expect(px).toBeLessThanOrEqual(32);
  });
});

describe('周りが一瞬沈む：足元を中心にした放射状の暗がり（0.18→0・0.3 秒）', () => {
  it('0 秒で 0.18、0.3 秒で 0', () => {
    expect(dimAt(0)).toBeCloseTo(0.18, 9);
    expect(dimAt(0.3)).toBe(0);
  });

  it('足元を中心に放射状の暗がりを作り、外側ほど濃い（中心は透明）', () => {
    const rec = drawPickedAge(0);
    const [g] = rec.radials;
    expect(g.x).toBe(SCREEN.width / 2);
    expect(g.y).toBeCloseTo(rec.ellipses[0].y, 9);
    expect(g.stops[0].o).toBe(0);
    expect(g.stops[0].c).toBe('rgba(0, 0, 0, 0)');
    expect(g.stops[1].c).toBe('rgba(0, 0, 0, 0.18)');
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

describe('(f) 状態を書き換えない', () => {
  it('凍結した状態を渡しても例外にならず、同じ数だけ描く', () => {
    const { ctx, rec } = recordingCtx();
    drawFx(ctx, deepFreeze(at({ time: 3.1, pickedAt: 3, pickedPoints: 15, steppedAt: 3, slowUntil: 5 })));
    expect(rec.texts).toHaveLength(1);
    // 踏んだ暗がり 1 枚、足元の暗がり（拾った直後）1 枚、減速の帯 2 本
    expect(rec.gradients).toBe(1);
    expect(rec.radials).toHaveLength(1);
    expect(rec.rects).toHaveLength(4);
    expect(rec.ellipses).toHaveLength(1);
    expect(rec.fills).toBe(5);
  });
});
