// 点の字の収まり：枠より長い行は、縮めずに動かして全部を見せる（はみ出して切れない）。札の右に置く字は札に重ならない。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setReduceMotion } from '../src/render/shared/motion-pref.js';
import { createGrid, say, tag } from '../src/render/board/dot-grid.js';

/** 字は「最初と最後の列だけに点がある 1 行」とみなす（どの端が見えているかを調べやすい） */
vi.mock('../src/render/board/dot-text.js', () => ({
  GLYPH_H: 18,
  dotsOf: (text) => {
    const w = [...text].length * 16 + 1;
    return {
      w,
      pts: [
        [0, 0],
        [w - 2, 0],
      ],
      ready: true,
    };
  },
}));
beforeEach(() => setReduceMotion(false));

const LONG = 'ABCDEFGHIJ'; // 幅 161 点（盤 126 点に入らない）
/** 0 段目で光っている x の列 @param {import('../src/render/board/dot-grid.js').Grid} g */
const litX = (g) => [...g.cells.slice(0, g.cols)].flatMap((v, x) => (v ? [x] : []));
/** 時刻 time の盤に言い方 draw で字を置いた、光る x @param {(g: any) => void} draw @param {number} time @param {number} [cols] */
const at = (draw, time, cols = 126) => {
  const g = createGrid(cols, 18, time);
  draw(g);
  return litX(g);
};

const centered = (g) => say(g, LONG, [63, 0], { align: 'center' });

describe('枠に収まらない行', () => {
  it('左・中央・右のどれでも、範囲の外には光らず、時間が経つと先頭の字も末尾の字も見える', () => {
    for (const align of ['left', 'center', 'right']) {
      const seen = new Set();
      for (let t = 0; t < 40; t += 0.25) {
        const xs = at((g) => say(g, LONG, [align === 'left' ? 0 : 63, 0], { align }), t);
        xs.forEach((x) => seen.add(x));
      }
      expect([Math.min(...seen), Math.max(...seen)]).toEqual([0, 125]);
    }
  });

  it('動かす前に、先頭を止めて見せる。流しきると末尾まで見え、先頭へ戻る', () => {
    const total = 1.6 * 2 + (160 - 126) / 24;
    expect(at(centered, 0)).toEqual([0]);
    expect(at(centered, 1.5)).toEqual([0]);
    expect(at(centered, total - 0.1)).toEqual([125]);
    expect(at(centered, total + 0.05)).toEqual([0]);
  });

  it('収まる行は動かさず、いつも同じ位置に置く', () => {
    const draw = (g) => say(g, 'AB', [63, 0], { align: 'center' });
    expect(at(draw, 7.3)).toEqual(at(draw, 0));
    expect(at(draw, 0)[0]).toBe(Math.round(63 - 33 / 2));
  });

  it('札と同じ段の中央・右の字は、札の右の範囲に収める。左に置いた字は置いた位置から', () => {
    for (const time of [0, 2.5, 4, 6]) {
      const [g, base] = [createGrid(126, 18, time), createGrid(126, 18, time)];
      const edge = tag(g, 'AB'); // 札は 33 + 2 点で、字はその右から
      tag(base, 'AB');
      say(g, 'ABCDEFGHIJ', [125, 0], { align: 'right' });
      expect([...g.cells.slice(0, 18 * 126)]).toEqual(
        [...g.cells.slice(0, 18 * 126)].map((v, i) => (i % 126 < edge ? base.cells[i] : v)),
      );
    }
    expect(at((g) => say(g, 'ABCDEFGH', [100, 0]), 0)).toEqual([100]);
  });

  it('動きを減らす設定では流さず、入るだけを 1 枚ずつ出す（はみ出さない）', () => {
    setReduceMotion(true);
    expect(at(centered, 0)).toEqual([0]);
    expect(at(centered, 2.5)).toEqual([125]);
  });
});
