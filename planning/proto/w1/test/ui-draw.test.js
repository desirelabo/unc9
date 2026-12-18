// 描画リスト（DrawItem）を Canvas に描く drawItems を確かめる。ブラウザは使わず、呼び出しを記録する偽の ctx で見る。
import { describe, expect, it } from 'vitest';
import { drawItems } from '../src/render/ui/ui-draw.js';
import { ALPHA, LINE, UI_COLOR, fontOf } from '../src/render/ui/ui-tokens.js';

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

describe('drawItems：text', () => {
  it('font・fillStyle をトークンから引き、座標と文字で fillText する', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'text', x: 10, y: 20, text: '点', font: 'body', color: 'ink' }]);
    const t = ctx.calls.find((c) => c.name === 'fillText');
    expect(t.args).toEqual(['点', 10, 20]);
    expect(t.state.font).toBe(fontOf('body'));
    expect(t.state.fillStyle).toBe(UI_COLOR.ink);
  });

  it('align と baseline を設定し、省略は left と alphabetic', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [
      {
        kind: 'text',
        x: 0,
        y: 0,
        text: 'a',
        font: 'label',
        color: 'mute',
        align: 'center',
        baseline: 'middle',
      },
      { kind: 'text', x: 0, y: 0, text: 'b', font: 'label', color: 'mute' },
    ]);
    const [first, second] = ctx.calls.filter((c) => c.name === 'fillText');
    expect(first.state.textAlign).toBe('center');
    expect(first.state.textBaseline).toBe('middle');
    expect(second.state.textAlign).toBe('left');
    expect(second.state.textBaseline).toBe('alphabetic');
  });
});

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

describe('drawItems：circle・line・diamond・tri', () => {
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

  it('diamond は中心と半径から 4 つの頂点を通る菱形を描き、fill と stroke を呼ぶ', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'diamond', x: 100, y: 200, r: 10, fill: 'ink', stroke: 'paper' }]);
    expect(names(ctx)).toEqual([
      'beginPath',
      'moveTo',
      'lineTo',
      'lineTo',
      'lineTo',
      'closePath',
      'fill',
      'stroke',
    ]);
    const points = ctx.calls.filter((c) => c.name === 'moveTo' || c.name === 'lineTo').map((c) => c.args);
    expect(points).toEqual([
      [100, 190],
      [110, 200],
      [100, 210],
      [90, 200],
    ]);
  });

  it('tri は先端から底辺へ三角形を塗る（底辺は size、高さは size × 0.8）', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'tri', x: 100, y: 200, size: 10, dir: 'right', fill: 'ink' }]);
    expect(names(ctx)).toEqual(['beginPath', 'moveTo', 'lineTo', 'lineTo', 'closePath', 'fill']);
    const points = ctx.calls.filter((c) => c.name === 'moveTo' || c.name === 'lineTo').map((c) => c.args);
    // 右向き：先端 (100, 200)、底辺は x = 92 の縦の線（上下に ±5）
    expect(points[0]).toEqual([100, 200]);
    expect(points[1][0]).toBeCloseTo(92);
    expect(points[2][0]).toBeCloseTo(92);
    expect(Math.abs(points[1][1] - points[2][1])).toBeCloseTo(10);
    expect(ctx.calls.find((c) => c.name === 'fill').state.fillStyle).toBe(UI_COLOR.ink);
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

describe('drawItems：slot と未知の kind', () => {
  it('slot は何も描かない（描画命令が 0 回）', () => {
    const ctx = fakeCtx();
    drawItems(ctx, [{ kind: 'slot', name: 'fake-crystal', x: 0, y: 0, w: 50, h: 50 }]);
    expect(names(ctx)).toEqual([]);
  });

  it('未知の kind は例外にせず無視する', () => {
    const ctx = fakeCtx();
    expect(() =>
      drawItems(ctx, [
        { kind: 'wat', x: 0, y: 0 },
        { kind: 'text', x: 1, y: 2, text: 'あ', font: 'body', color: 'ink' },
      ]),
    ).not.toThrow();
    expect(names(ctx)).toEqual(['fillText']);
  });
});

describe('drawItems：状態の後始末', () => {
  it('描き終わったあと、ctx の状態は描く前と同じ（save と restore が対になる）', () => {
    const ctx = fakeCtx();
    const before = Object.fromEntries(STATE_KEYS.map((k) => [k, ctx[k]]));
    drawItems(ctx, [
      {
        kind: 'text',
        x: 0,
        y: 0,
        text: 'a',
        font: 'display',
        color: 'ink',
        align: 'right',
        baseline: 'top',
        alpha: 'most',
      },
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
