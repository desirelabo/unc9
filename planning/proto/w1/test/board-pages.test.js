// 掲示板と板の文言：字体の先読みに漏れがないこと、板の幅に収まること、上限の設定でも下の段が重ならないこと。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_TUNABLES as T } from '../src/core/constants.js';
import { TUNABLE_RANGES as R } from '../src/core/tunables.js';
import { startRound } from '../src/core/rules.js';
import { setReduceMotion } from '../src/render/shared/motion-pref.js';
import { BOARD_SIZE, boardPage, endingPage } from '../src/render/board/board-pages.js';
import { boardInfo } from '../src/render/board/board-scene.js';
import { createGrid, say, tag, ticker } from '../src/render/board/dot-grid.js';
import { copy } from '../src/render/board/board-copy.js';
import { FONT_SAMPLE } from '../src/render/ui/ui-font.js';

const { said } = vi.hoisted(() => ({ said: [] }));
/** 字は「幅いっぱいの四角」とみなす（置いた範囲を点で確かめるため） */
vi.mock('../src/render/board/dot-text.js', () => ({
  GLYPH_H: 18,
  dotsOf: (text) => {
    const w = [...text].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x100 ? 8 : 16), 1);
    said.push({ text, w });
    const pts = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < w - 1; x++) pts.push([x, y]);
    return { w, pts, ready: true };
  },
}));
beforeEach(() => {
  said.length = 0;
  setReduceMotion(false);
});

const info = { ...boardInfo(startRound(1, T), T), picked: 45 };
const KINDS = 'count go judge lock open step gem boost confirm aim stop near walk route'.split(' ');
const ages = [0, 0.8, 1.5, 3.2, 4.5];
const lit = (g, [x0, x1, y0, y1]) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += g.cells[y * g.cols + x];
  return n;
};

describe('文言', () => {
  it('どの場面も描け、止めて出す字は盤の幅に収まる（流す字は長くてよい）', () => {
    for (const kind of KINDS)
      for (const age of ages) expect(() => boardPage({ ...info, kind, age, count: 3 })).not.toThrow();
    const long = said.filter((s) => s.w > BOARD_SIZE.cols && !/。/.test(s.text));
    expect(long).toEqual([]);
  });

  it('1 段目の左と右の字が重ならない（残り 240 秒・加速・10 面でも）', () => {
    /** 1 段目に置く字の数（札は 1 回の描画で幅も測るので 2 回記録される） */
    const top = { walk: 4, step: 2, gem: 3, boost: 3, confirm: 3, aim: 2, near: 2, route: 2, count: 3 };
    for (const [kind, n] of Object.entries(top)) {
      for (const age of [0, 3.2, 4.5]) {
        said.length = 0;
        boardPage({ ...info, round: 10, sec: 240, until: 240, express: true, kind, age, count: 3 });
        const width = new Map(said.slice(0, n).map((s) => [s.text, s.w]));
        const sum = [...width.values()].reduce((a, b) => a + b, 0);
        expect(sum, `${kind}：${[...width.keys()]}`).toBeLessThanOrEqual(BOARD_SIZE.cols);
      }
    }
  });

  it('src の描く字は、すべて字体の先読み（FONT_SAMPLE）に入っている', () => {
    const root = new URL('../src/render/', import.meta.url);
    const codes = ['board', 'designate', 'result', 'ui', 'effects'].flatMap((dir) =>
      readdirSync(new URL(dir, root)).map((f) => readFileSync(new URL(`${dir}/${f}`, root), 'utf8')),
    );
    const strings = codes.flatMap((c) => [
      ...c.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/['`]([^'`\n]*)['`]/g),
    ]);
    const missing = new Set(strings.flatMap((m) => [...m[1]]).filter((ch) => ch > '\u2fff'));
    for (const ch of FONT_SAMPLE) missing.delete(ch);
    expect(strings.length).toBeGreaterThan(50);
    expect([...missing]).toEqual([]);
  });

  it('結果の画面も描け、止めて出す字は収まる', () => {
    for (const reason of ['spotted', 'escaped', 'stepped'])
      for (const age of [0, 2, 3, 6, 20]) endingPage(info, reason, age);
    expect(said.filter((s) => s.w > BOARD_SIZE.cols && !s.text.includes('。'))).toEqual([]);
  });

  it('踏みすぎたときは、見分け方（偽物＝湯気とハエ、本物＝湯気が ない）を止めて交互に出す。ほかの結果では出さない', () => {
    const texts = (reason, age) => {
      said.length = 0;
      endingPage(info, reason, age);
      return said.map((s) => s.text);
    };
    expect(texts('stepped', 1)).toContain(copy('stepped.held'));
    expect(texts('stepped', 3)).toEqual(expect.arrayContaining([copy('guide.fakeHead'), copy('guide.fake')]));
    expect(texts('stepped', 6)).toEqual(expect.arrayContaining([copy('guide.realHead'), copy('guide.real')]));
    expect(texts('stepped', 8)).toContain(copy('guide.fake'));
    for (const reason of ['spotted', 'escaped']) expect(texts(reason, 3)).not.toContain(copy('guide.fake'));
  });
});

describe('下の段', () => {
  it('U-K11 調整値の上限（踏める回数・本物の数・点数 6 桁）でも、残り・点数・宝石の間に空きがある', () => {
    const g = boardPage({
      ...info,
      kind: 'judge',
      age: 0,
      count: 0,
      stepLimit: R.stepLimit.max,
      stepsLeft: R.stepLimit.max,
      itemGoal: R.itemGoal.max,
      items: R.itemGoal.max,
      points: 999999,
    });
    const gaps = [];
    for (let x = 1; x < BOARD_SIZE.cols; x++)
      if (lit(g, [x, x + 1, 38, 47]) === 0 && lit(g, [x - 1, x, 38, 47]) > 0) gaps.push(x);
    expect(gaps.length).toBeGreaterThanOrEqual(3);
    expect(lit(g, [50, 53, 38, 47])).toBe(0);
    expect(lit(g, [87, 90, 38, 47])).toBe(0);
  });

  it('踏むほど塗りつぶしの靴底が減り、拾うほど宝石が満ちる', () => {
    const count = (o, x0, x1) =>
      lit(boardPage({ ...info, kind: 'judge', age: 0, count: 0, ...o }), [x0, x1, 38, 47]);
    expect(count({ stepsLeft: 5 }, 0, 46)).toBeGreaterThan(count({ stepsLeft: 2 }, 0, 46));
    expect(count({ items: 3 }, 92, 126)).toBeGreaterThan(count({ items: 0 }, 92, 126));
  });
});

describe('点の盤', () => {
  it('盤の外にはみ出す字・範囲の外の字は捨てる。札は字の形に光を抜く', () => {
    const g = createGrid(40, 18);
    say(g, '犯人', [30, 0], { x1: 34 });
    expect(lit(g, [34, 40, 0, 18])).toBe(0);
    expect(lit(g, [30, 34, 0, 18])).toBe(64);
    const t = createGrid(60, 18);
    expect(tag(t, '加速')).toBe(37);
    expect(lit(t, [1, 33, 0, 16])).toBe(0);
    expect(lit(t, [0, 35, 16, 17])).toBe(35);
  });

  it('流れる字は右から左へ。動きを減らす設定では流さず、1 枚ずつ替わる', () => {
    const left = (time) => {
      const g = createGrid(64, 18);
      ticker(g, '流れる字', 0, { time });
      return g.cells.slice(0, 64).indexOf(1);
    };
    expect(left(1)).toBeLessThan(left(0.5));
    setReduceMotion(true);
    expect([left(0), left(1), left(2)]).toEqual([0, 0, 0]);
  });
});
