// 描画リスト（DrawItem）を Canvas に描く drawItems を確かめる。ブラウザは使わず、呼び出しを記録する偽の ctx で見る。
import { describe, expect, it } from 'vitest';
import { drawItems } from '../src/render/ui/ui-draw.js';
import { ALPHA, LINE, UI_COLOR } from '../src/render/ui/ui-tokens.js';

/** 描画の状態（save / restore で戻す対象） */
const STATE_KEYS = [
  'font',
  'fillStyle',
  'strokeStyle',
  'globalAlpha',
  'textAlign',
  'textBaseline',
  'lineWidth',
];

/**
 * 偽の ctx。呼ばれた描画命令と、その時点の状態を記録する。save / restore は状態を実際に積んで戻す。
 * @returns {any}
 */
function fakeCtx() {
  /** @type {Array<{ name: string, args: unknown[], state: Record<string, unknown> }>} */
  const calls = [];
  /** @type {Array<Record<string, unknown>>} */
  const stack = [];
  const snap = () => Object.fromEntries(STATE_KEYS.map((k) => [k, ctx[k]]));
  const rec =
    (name) =>
    (...args) =>
      calls.push({ name, args, state: snap() });
  const ctx = {
    font: '10px sans-serif',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    textAlign: 'start',
    textBaseline: 'alphabetic',
    lineWidth: 1,
    calls,
    save: () => {
      stack.push(snap());
      calls.push({ name: 'save', args: [], state: snap() });
    },
    restore: () => {
      Object.assign(ctx, stack.pop());
      calls.push({ name: 'restore', args: [], state: snap() });
    },
    fillText: rec('fillText'),
    fillRect: rec('fillRect'),
    strokeRect: rec('strokeRect'),
    beginPath: rec('beginPath'),
    closePath: rec('closePath'),
    arc: rec('arc'),
    moveTo: rec('moveTo'),
    lineTo: rec('lineTo'),
    fill: rec('fill'),
    stroke: rec('stroke'),
  };
  return ctx;
}

/** 描画命令の名前だけを並べる（save・restore を除く） */
const names = (ctx) => ctx.calls.map((c) => c.name).filter((n) => n !== 'save' && n !== 'restore');

describe('drawItems：rect', () => {
  it('fill があれば fillRect、stroke があれば strokeRect。stroke の lineWidth は LINE の値', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'rect', x: 0, y: 0, w: 40, h: 20, fill: 'plate', stroke: 'ink', line: 'bold' }]);
    expect(names(ctx)).toEqual(['fillRect', 'strokeRect']);
    const fill = ctx.calls.find((c) => c.name === 'fillRect');
    const stroke = ctx.calls.find((c) => c.name === 'strokeRect');
    expect(fill.state.fillStyle).toBe(UI_COLOR.plate);
    expect(stroke.state.strokeStyle).toBe(UI_COLOR.ink);
    expect(stroke.state.lineWidth).toBe(LINE.bold);
  });

  it('線は 1px がにじまないよう座標に 0.5 を足す。line 省略は thin', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'rect', x: 4, y: 8, w: 40, h: 20, stroke: 'ink' }]);
    const stroke = ctx.calls.find((c) => c.name === 'strokeRect');
    expect(stroke.args).toEqual([4.5, 8.5, 40, 20]);
    expect(stroke.state.lineWidth).toBe(LINE.thin);
  });
});

describe('drawItems：circle・line', () => {
  it('circle は arc で丸を作り、fill と stroke を呼ぶ', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'circle', x: 50, y: 60, r: 12, fill: 'paper', stroke: 'ink', line: 'bold' }]);
    expect(names(ctx)).toEqual(['beginPath', 'arc', 'fill', 'stroke']);
    const arc = ctx.calls.find((c) => c.name === 'arc');
    expect(arc.args.slice(0, 3)).toEqual([50, 60, 12]);
    expect(ctx.calls.find((c) => c.name === 'fill').state.fillStyle).toBe(UI_COLOR.paper);
    expect(ctx.calls.findLast((c) => c.name === 'stroke').state.lineWidth).toBe(LINE.bold);
  });

  it('line は色と太さを設定し、moveTo・lineTo・stroke で描く', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'line', x1: 1, y1: 2, x2: 30, y2: 40, color: 'mute', line: 'thin' }]);
    expect(names(ctx)).toEqual(['beginPath', 'moveTo', 'lineTo', 'stroke']);
    expect(ctx.calls.find((c) => c.name === 'moveTo').args).toEqual([1, 2]);
    expect(ctx.calls.find((c) => c.name === 'lineTo').args).toEqual([30, 40]);
    const stroke = ctx.calls.find((c) => c.name === 'stroke');
    expect(stroke.state.strokeStyle).toBe(UI_COLOR.mute);
    expect(stroke.state.lineWidth).toBe(LINE.thin);
  });
});

describe('drawItems：alpha', () => {
  it('alpha が half なら globalAlpha は 0.5、省略なら 1', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [
      { kind: 'rect', x: 0, y: 0, w: 4, h: 4, fill: 'ink', alpha: 'half' },
      { kind: 'rect', x: 0, y: 0, w: 4, h: 4, fill: 'ink' },
    ]);
    const [first, second] = ctx.calls.filter((c) => c.name === 'fillRect');
    expect(first.state.globalAlpha).toBe(ALPHA.half);
    expect(first.state.globalAlpha).toBe(0.5);
    expect(second.state.globalAlpha).toBe(1);
  });
});

describe('drawItems：未知の kind', () => {
  it('未知の kind は例外にせず無視する', () => {
    const ctx = fakeCtx();
    expect(() =>
      drawItems(ctx, [
        { kind: 'wat', x: 0, y: 0 },
        { kind: 'rect', x: 1, y: 2, w: 3, h: 4, fill: 'ink' },
      ]),
    ).not.toThrow();
    expect(names(ctx)).toEqual(['fillRect']);
  });
});

describe('drawItems：状態の後始末', () => {
  it('描き終わったあと、ctx の状態は描く前と同じ（save と restore が対になる）', () => {
    const ctx = fakeCtx();
    const before = Object.fromEntries(STATE_KEYS.map((k) => [k, ctx[k]]));
    drawItems(ctx, [
      { kind: 'circle', x: 0, y: 0, r: 3, fill: 'ink', alpha: 'most' },
      { kind: 'rect', x: 0, y: 0, w: 4, h: 4, stroke: 'ink', line: 'bold', alpha: 'half' },
    ]);
    const after = Object.fromEntries(STATE_KEYS.map((k) => [k, ctx[k]]));
    expect(after).toEqual(before);
    expect(ctx.calls.filter((c) => c.name === 'save')).toHaveLength(1);
    expect(ctx.calls.filter((c) => c.name === 'restore')).toHaveLength(1);
  });
});

describe('drawItems：空の配列', () => {
  it('何も描かず、状態も変えない', () => {
    const ctx = fakeCtx();
    drawItems(ctx, []);
    expect(names(ctx)).toEqual([]);
    expect(ctx.globalAlpha).toBe(1);
  });
});
