// UI のルール（docs/rules-ui.md）：トークンの値の決まりと、UI の描画ファイルに直書きが無いこと。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALPHA, DOT_FONT, HALO, LAMP, LINE, UI_COLOR } from '../src/render/ui/ui-tokens.js';
import { loadUiFonts } from '../src/render/ui/ui-font.js';

/** UI の描画ファイル（字・色をトークンで書く対象）。新しい UI のファイル（ui-*.js）は自動で対象 */
const UI_FILES = [
  'board/board-pages.js',
  'board/board-view.js',
  'board/dot-paint.js',
  'board/speed-gauge.js',
  'designate/designate-view.js',
  'effects/fx.js',
  'result/result.js',
  'result/result-faces.js',
  'result/reveal-tips.js',
  'ui/tutorial.js',
  'face/face-parts.js',
  'face/face-features.js',
  'face/face-extras.js',
  'face/face-shapes.js',
  'face/face-geom.js',
];
const read = (f) => readFileSync(new URL(`../src/render/${f}`, import.meta.url), 'utf8');

describe('トークンの値', () => {
  it('色は白黒の 5 段（rgb の 3 つが同じ）', () => {
    expect(Object.keys(UI_COLOR).sort()).toEqual(['ink', 'ink2', 'mute', 'paper', 'plate']);
    // 掲示板の光も今は白黒（色は最後に付ける）。白い点と消えた点の差は、読める濃さにする
    for (const v of Object.values(LAMP).filter((c) => c.startsWith('#')))
      expect(v).toMatch(/^#([0-9a-f]{2})\1\1$/i);
    for (const v of [LAMP.glow, HALO]) expect(v).toMatch(/^rgba\(255, 255, 255, /);
    for (const v of Object.values(UI_COLOR)) expect(v).toMatch(/^#([0-9a-f]{2})\1\1$/i);
  });

  it('線は 1px と 2px だけ。透明度は 3 段だけ', () => {
    expect(Object.values(LINE)).toEqual([1, 2]);
    expect(Object.values(ALPHA)).toEqual([0.5, 0.625, 0.75]);
  });
});

describe('UI の描画ファイルに直書きが無い', () => {
  it('トークンに替えたファイルには、字（px sans-serif）・色（#rrggbb）の直書きが無い', () => {
    for (const f of UI_FILES) {
      const src = read(f);
      expect(src, `${f} に字の直書き`).not.toMatch(/\d+px\s+(sans-serif|serif|monospace)/);
      expect(src, `${f} に色の直書き`).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    }
  });
});

describe('loadUiFonts', () => {
  /** 偽の document：link を記録し、fonts.load の呼び出しを数える */
  const fakeDoc = (load) => {
    const links = [];
    return {
      links,
      doc: {
        head: { appendChild: (el) => (links.push(el), el.onload?.()) },
        createElement: () => ({}),
        fonts: { load },
      },
    };
  };

  it('字体の CSS を足し、点の字体の読み込みを始め、読めれば true', async () => {
    const calls = [];
    const { doc, links } = fakeDoc((face) => (calls.push(face), Promise.resolve([])));
    expect(await loadUiFonts(doc)).toBe(true);
    expect(links[0].href).toContain('fonts.googleapis.com');
    expect(calls).toEqual([`16px ${DOT_FONT}`]);
  });

  it('読み込みに失敗しても例外にせず false（sans-serif のまま）', async () => {
    const { doc } = fakeDoc(() => Promise.reject(new Error('offline')));
    expect(await loadUiFonts(doc)).toBe(false);
  });

  it('スタイルシートが読めなかったとき（onerror）は字体を読まずに false', async () => {
    const calls = [];
    const doc = {
      head: { appendChild: (el) => el.onerror?.() },
      createElement: () => ({}),
      fonts: { load: (face) => (calls.push(face), Promise.resolve([])) },
    };
    expect(await loadUiFonts(doc)).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('document が使えない環境では false', async () => {
    expect(await loadUiFonts({})).toBe(false);
  });
});
