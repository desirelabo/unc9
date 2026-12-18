// resultLayout（結果画面）と introLayout（最初の 5 秒の操作案内）のテスト（AIS-6 / U4）
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { introLayout, resultLayout } from '../src/render/ui/ui-layout.js';
import { ALPHA, LINE, TYPE, UI_COLOR } from '../src/render/ui/ui-tokens.js';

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
    for (const reason of ['spotted', 'escaped', 'stepped']) {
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

describe('resultLayout：指名の正誤（verdict）', () => {
  const texts = (list) => list.filter((it) => it.kind === 'text').map((it) => it.text);
  const slotNames = (list) => list.filter((it) => it.kind === 'slot').map((it) => it.name);
  const faceSlots = {
    correct: ['face-culprit'],
    wrong: ['face-picked', 'face-culprit'],
    none: ['face-culprit'],
  };
  const CASES = [
    ['correct', 'spotted', 'paper', ['指名した人が犯人だった。', '犯人（一致）', '犯人の靴底の欠け']],
    ['wrong', 'escaped', 'ink', ['選んだ人とは別の人が犯人だった。', '指名した人', '犯人', '靴底の欠け']],
    ['none', 'escaped', 'ink', ['時間内に指名できなかった。', '犯人', '犯人の靴底の欠け']],
  ];

  it.each(CASES)('%s：犯人の顔と靴底の slot を出し、偽物の slot は出さない', (verdict, reason, bg, words) => {
    const list = resultLayout({ ...BASE, reason, verdict });
    expect(list[0].fill).toBe(bg);
    expect(slotNames(list)).toEqual([...faceSlots[verdict], 'sole']);
    for (const w of words) expect(texts(list)).toContain(w);
    expect(texts(list)).not.toContain('このラウンドの偽物');
    expect(texts(list)).toContain(reason === 'spotted' ? 'タップで次へ' : 'タップでもう一度');
    assertScreenValid(list);
  });

  it('wrong：指名した人と犯人の 2 つの顔の場所が左右に並び、犯人にだけ反転の札がある', () => {
    const list = resultLayout({ ...BASE, reason: 'escaped', verdict: 'wrong' });
    const faces = list.filter((it) => it.kind === 'slot' && it.name.startsWith('face-'));
    expect(faces.map((f) => f.name)).toEqual(['face-picked', 'face-culprit']);
    expect(faces[0].x).toBeLessThan(faces[1].x);
    expect(list.filter((it) => it.kind === 'text' && it.text === '犯人')).toHaveLength(1);
  });

  it('踏みすぎは verdict があっても従来どおり（指名の話は出さず、偽物の slot）', () => {
    const list = resultLayout({ ...BASE, reason: 'stepped', verdict: 'wrong' });
    expect(resultLayout({ ...BASE, reason: 'stepped' })).toEqual(list);
    expect(slotNames(list)).toEqual(['fake']);
    expect(texts(list)).toContain('踏みすぎた。');
  });

  it('verdict なし（指名なし）は従来どおり：偽物の slot と偽物の要点', () => {
    const list = resultLayout({ ...BASE, reason: 'escaped' });
    expect(slotNames(list)).toEqual(['fake']);
    expect(texts(list)).toContain('このラウンドの偽物');
    expect(texts(list)).not.toContain('犯人の靴底の欠け');
  });

  it('入力を書き換えない・責める言い方をしない', () => {
    const input = Object.freeze({ ...BASE, reason: 'escaped', verdict: 'none' });
    expect(() => resultLayout(input)).not.toThrow();
    for (const [, reason, ,] of CASES) {
      for (const v of ['wrong', 'none']) {
        const all = texts(resultLayout({ ...BASE, reason, verdict: v })).join('');
        expect(all).not.toMatch(/ダメ|失敗|間違|残念/);
      }
    }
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
    for (const it of introLayout(4.7)) expect(it.alpha).toBe(it.kind === 'text' ? 'most' : 'half'); // 字は読める濃さを保つ
    expect(introLayout(5)).toEqual([]);
    expect(introLayout(6.5)).toEqual([]);
    expect(introLayout(-1)).toEqual([]);
    expect(introLayout(Number.NaN)).toEqual([]);
  });

  it('(j) 同じ入力で同じ結果を返す', () => {
    expect(introLayout(2.5)).toEqual(introLayout(2.5));
  });
});
