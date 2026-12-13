// resultLayout（結果画面）と introLayout（最初の 5 秒の操作案内）のテスト（AIS-6 / U4）
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { introLayout, resultLayout } from '../src/render/ui-layout.js';
import { ALPHA, LINE, TYPE, UI_COLOR } from '../src/render/ui-tokens.js';

const BASE = Object.freeze({
  reason: 'spotted',
  round: 3,
  points: 180,
  items: 2,
  itemGoal: 3,
  fakeHint: '表面にわずかな曇りが出る',
});

const COLOR_KEYS = Object.keys(UI_COLOR);
const FONT_KEYS = Object.keys(TYPE);
const ALPHA_KEYS = Object.keys(ALPHA);
const LINE_KEYS = Object.keys(LINE);

/** 1 項目の色・字・線・透明度がトークン名であることを確かめる */
function assertTokens(it) {
  for (const k of ['color', 'fill', 'stroke']) {
    if (it[k] !== undefined) expect(COLOR_KEYS).toContain(it[k]);
  }
  if (it.alpha !== undefined) expect(ALPHA_KEYS).toContain(it.alpha);
  if (it.line !== undefined) expect(LINE_KEYS).toContain(it.line);
  if (it.kind === 'text') expect(FONT_KEYS).toContain(it.font);
}

/** 1 項目の外接矩形 [x1, x2, y1, y2] を返す */
function boundsOf(it) {
  if (it.kind === 'text') return [it.x, it.x, it.y, it.y];
  if (it.kind === 'rect' || it.kind === 'slot') return [it.x, it.x + it.w, it.y, it.y + it.h];
  if (it.kind === 'line')
    return [Math.min(it.x1, it.x2), Math.max(it.x1, it.x2), Math.min(it.y1, it.y2), Math.max(it.y1, it.y2)];
  return [it.x - it.r, it.x + it.r, it.y - it.r, it.y + it.r];
}

/** 全項目が画面（390×844）内に収まり、トークンキーのみであることを確かめる */
function assertScreenValid(list) {
  for (const it of list) {
    assertTokens(it);
    const [x1, x2, y1, y2] = boundsOf(it);
    expect(x1).toBeGreaterThanOrEqual(0);
    expect(x2).toBeLessThanOrEqual(SCREEN.width);
    expect(y1).toBeGreaterThanOrEqual(0);
    expect(y2).toBeLessThanOrEqual(SCREEN.height);
  }
}

describe('resultLayout', () => {
  it.each([
    ['spotted', '見抜いた', 'paper', 'タップで次へ'],
    ['items', '顔は見えなかった', 'paper', 'タップで次へ'],
    ['escaped', '取り逃がした', 'ink', 'タップでもう一度'],
    ['stepped', '踏みすぎた', 'ink', 'タップでもう一度'],
  ])('(g) reason=%s で見出し=%s、背景=%s、slot fake 96×96', (reason, heading, bg, cta) => {
    const list = resultLayout({ ...BASE, reason });
    expect(list[0]).toEqual({ kind: 'rect', x: 0, y: 0, w: SCREEN.width, h: SCREEN.height, fill: bg });
    expect(list.some((it) => it.kind === 'text' && it.font === 'display' && it.text === heading)).toBe(true);
    expect(list.some((it) => it.kind === 'text' && it.text === cta)).toBe(true);
    const slots = list.filter((it) => it.kind === 'slot' && it.name === 'fake');
    expect(slots).toHaveLength(1);
    expect(slots[0].w).toBe(96);
    expect(slots[0].h).toBe(96);
  });

  it('(h) すべての項目が画面（390×844）内に収まり、12 字超の fakeHint は 12 字ごとに分かれる（最大 3 行）', () => {
    const longHint = '近づくと表面の角に薄い湯気と小さなハエが寄ってくる';
    for (const reason of ['spotted', 'items', 'escaped', 'stepped']) {
      const list = resultLayout({ ...BASE, reason, fakeHint: longHint });
      assertScreenValid(list);
      expect(list.some((it) => it.kind === 'text' && it.text === longHint.slice(0, 12))).toBe(true);
      expect(list.some((it) => it.kind === 'text' && it.text === longHint.slice(12, 24))).toBe(true);
      expect(list.some((it) => it.kind === 'text' && it.text === longHint.slice(24))).toBe(true);
    }
  });

  it('(j) 入力を書き換えず、同じ入力で同じ結果を返す', () => {
    const input = { ...BASE };
    const snap = structuredClone(input);
    expect(resultLayout(input)).toEqual(resultLayout(input));
    expect(input).toEqual(snap);
  });
});

describe('introLayout', () => {
  it('(i) 0・3.9 秒で不透明、4.2 秒で most、4.7 秒で half、5 秒で空配列', () => {
    for (const t of [0, 3.9]) {
      const list = introLayout(t);
      expect(list.length).toBeGreaterThan(0);
      assertScreenValid(list);
      for (const it of list) expect(it.alpha).toBeUndefined();
      expect(list.some((it) => it.kind === 'rect')).toBe(false);
      expect(list.filter((it) => it.kind === 'circle' && it.r === 11)).toHaveLength(2);
      for (const it of list) {
        const y = it.kind === 'line' ? it.y1 : it.y;
        expect(y).toBeGreaterThanOrEqual(460);
        expect(y).toBeLessThanOrEqual(600);
      }
    }
    for (const it of introLayout(4.2)) expect(it.alpha).toBe('most');
    for (const it of introLayout(4.7)) expect(it.alpha).toBe('half');
    expect(introLayout(5)).toEqual([]);
    expect(introLayout(6.5)).toEqual([]);
    expect(introLayout(-1)).toEqual([]);
    expect(introLayout(Number.NaN)).toEqual([]);
  });

  it('(j) 同じ入力で同じ結果を返す', () => {
    expect(introLayout(2.5)).toEqual(introLayout(2.5));
  });
});
