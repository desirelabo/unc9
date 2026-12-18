// 全画面の色調合成 drawGrade の性質を、記録用の偽の Canvas コンテキストで確認する
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { drawGrade } from '../src/render/effects/grade.js';

/** 描画系のメソッド名。これらが呼ばれたかどうかを記録する */
const DRAW_METHODS = ['fillRect', 'drawImage', 'strokeRect', 'clearRect', 'putImageData', 'fill'];

/**
 * 描画の呼び出しと、合成モード・不透明度の変化を記録する偽の 2D コンテキスト。
 * save / restore は状態（合成モード・不透明度・塗り）をスタックで積み、元に戻せるように再現する。
 * @param {object[]} log
 */
function makeCtx(log) {
  const stack = [];
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    save() {
      stack.push({
        globalAlpha: ctx.globalAlpha,
        globalCompositeOperation: ctx.globalCompositeOperation,
        fillStyle: ctx.fillStyle,
      });
      log.push({ op: 'save' });
    },
    restore() {
      Object.assign(ctx, stack.pop());
      log.push({ op: 'restore' });
    },
    fillRect(x, y, w, h) {
      log.push({
        op: 'fillRect',
        x,
        y,
        w,
        h,
        alpha: ctx.globalAlpha,
        mode: ctx.globalCompositeOperation,
        fill: ctx.fillStyle,
      });
    },
  };
  for (const name of DRAW_METHODS.filter((m) => m !== 'fillRect')) {
    ctx[name] = (...args) => log.push({ op: name, args });
  }
  return ctx;
}

/** 描画メソッドの呼び出しだけを取り出す */
const drawCalls = (log) => log.filter((e) => DRAW_METHODS.includes(e.op));

describe('drawGrade（全画面の色調合成）', () => {
  it('既定の theme は白黒（彩度 0）なので、描画メソッドを 1 つも呼ばない', () => {
    const log = [];
    const ctx = makeCtx(log);
    drawGrade(ctx);
    expect(drawCalls(log)).toHaveLength(0);
    expect(log).toHaveLength(0);
  });

  it('彩度 0 の theme では、描画メソッドを呼ばず、状態も変えない', () => {
    const log = [];
    const ctx = makeCtx(log);
    ctx.globalAlpha = 0.4;
    ctx.globalCompositeOperation = 'multiply';
    drawGrade(ctx, { hue: 200, saturation: 0 });
    expect(drawCalls(log)).toHaveLength(0);
    expect(ctx.globalAlpha).toBe(0.4);
    expect(ctx.globalCompositeOperation).toBe('multiply');
  });

  it('彩度があると、合成モード color と soft-light で全画面を塗る', () => {
    const log = [];
    const ctx = makeCtx(log);
    drawGrade(ctx, { hue: 30, saturation: 0.5 });
    const fills = log.filter((e) => e.op === 'fillRect');
    expect(fills.length).toBeGreaterThan(0);
    const modes = new Set(fills.map((f) => f.mode));
    expect(modes.has('color')).toBe(true);
    expect(modes.has('soft-light')).toBe(true);
    for (const f of fills) {
      expect(f.x).toBe(0);
      expect(f.y).toBe(0);
      expect(f.w).toBe(SCREEN.width);
      expect(f.h).toBe(SCREEN.height);
    }
  });

  it('色の面は theme の色相と彩度を使い、不透明度は 0 より大きく 1 以下', () => {
    const log = [];
    const ctx = makeCtx(log);
    drawGrade(ctx, { hue: 30, saturation: 0.5 });
    for (const f of log.filter((e) => e.op === 'fillRect')) {
      expect(f.fill).toMatch(/^hsl\(30, /);
      expect(f.alpha).toBeGreaterThan(0);
      expect(f.alpha).toBeLessThanOrEqual(1);
    }
  });

  it('終わったあと、合成モード・不透明度・塗りを元の値に戻す', () => {
    const log = [];
    const ctx = makeCtx(log);
    ctx.globalAlpha = 0.7;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = '#123456';
    drawGrade(ctx, { hue: 120, saturation: 0.8 });
    expect(ctx.globalAlpha).toBe(0.7);
    expect(ctx.globalCompositeOperation).toBe('screen');
    expect(ctx.fillStyle).toBe('#123456');
  });

  it('save と restore は必ず対になる', () => {
    const log = [];
    const ctx = makeCtx(log);
    drawGrade(ctx, { hue: 0, saturation: 1 });
    const saves = log.filter((e) => e.op === 'save').length;
    const restores = log.filter((e) => e.op === 'restore').length;
    expect(saves).toBeGreaterThan(0);
    expect(restores).toBe(saves);
  });

  it('彩度が大きいほど不透明度も大きい（彩度 0 に近いほど薄い）', () => {
    const weak = [];
    const strong = [];
    drawGrade(makeCtx(weak), { hue: 0, saturation: 0.1 });
    drawGrade(makeCtx(strong), { hue: 0, saturation: 0.9 });
    const alphaOf = (log) => Math.max(...log.filter((e) => e.op === 'fillRect').map((f) => f.alpha));
    expect(alphaOf(strong)).toBeGreaterThan(alphaOf(weak));
  });
});
