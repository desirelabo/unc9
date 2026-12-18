// UI のルール（docs/rules-ui-system.md）：トークンの値の決まりと、UI の描画ファイルに直書きが無いこと。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALPHA,
  BANNER,
  BUTTON,
  FAMILY,
  GAP,
  GRID,
  HUD_COLUMNS,
  HUD_ZONE,
  LINE,
  LINE_HEIGHT,
  MARGIN,
  MIN_FONT_PX,
  MOTION,
  TYPE,
  UI_COLOR,
  fontOf,
} from '../src/render/ui/ui-tokens.js';
import { SCREEN } from '../src/core/constants.js';
import { loadUiFonts } from '../src/render/ui/ui-font.js';

/** UI の描画ファイル（字・色をトークンで書く対象）。新しい UI のファイル（ui-*.js）は自動で対象 */
const UI_FILES = [
  'ui/hud.js',
  'ui/tutorial.js',
  'result/result.js',
  'result/result-fake.js',
  'designate/designate-view.js',
  'ui/ui-parts.js',
  'ui/ui-layout-countdown.js',
  'face/face-parts.js',
  'face/face-features.js',
  'face/face-extras.js',
  'face/face-shapes.js',
  'face/face-geom.js',
  'designate/montage.js',
  'result/result-faces.js',
  'shared/motion-pref.js',
  'ui/ui-layout-verdict.js',
];
/** まだトークンに替えていない UI のファイル。替えたらここから外す（U5・U6 で空にする） */
const LEGACY = [];
const read = (f) => readFileSync(new URL(`../src/render/${f}`, import.meta.url), 'utf8');

describe('トークンの値', () => {
  it('色は白黒の 5 段（rgb の 3 つが同じ）', () => {
    expect(Object.keys(UI_COLOR).sort()).toEqual(['ink', 'ink2', 'mute', 'paper', 'plate']);
    for (const v of Object.values(UI_COLOR)) expect(v).toMatch(/^#([0-9a-f]{2})\1\1$/i);
  });

  it('間隔・余白は GRID（4px）の倍数', () => {
    for (const v of [MARGIN, ...Object.values(GAP)]) expect(v % GRID).toBe(0);
  });

  it('線は 1px と 2px だけ。透明度は 3 段だけ', () => {
    expect(Object.values(LINE)).toEqual([1, 2]);
    expect(Object.values(ALPHA)).toEqual([0.5, 0.625, 0.75]);
  });

  it('字は 13px 以上で、字体は 2 つだけ。fontOf が Canvas の font 文字列を返す', () => {
    expect(Object.keys(FAMILY).sort()).toEqual(['display', 'ui']);
    for (const t of Object.values(TYPE)) {
      expect(t.size).toBeGreaterThanOrEqual(MIN_FONT_PX);
      expect(Object.keys(FAMILY)).toContain(t.family);
    }
    expect(fontOf('body')).toBe('500 16px "Zen Kaku Gothic New", sans-serif');
    expect(fontOf('display')).toBe('400 40px "Dela Gothic One", sans-serif');
    expect(LINE_HEIGHT).toBeGreaterThan(1);
  });

  it('動きの値は正の数。操作域の列は左右の余白を除いた幅（358）にちょうど収まり、画面の下 1/4 にある', () => {
    for (const v of Object.values(MOTION)) expect(v).toBeGreaterThan(0);
    const { info, foot, ring } = HUD_COLUMNS;
    expect(info.x).toBe(MARGIN);
    expect(foot.x).toBe(info.x + info.w);
    expect(ring.x).toBe(foot.x + foot.w);
    expect(ring.x + ring.w).toBe(SCREEN.width - MARGIN);
    expect(HUD_ZONE.top + HUD_ZONE.height).toBe(SCREEN.height);
  });
});

describe('UI の描画ファイルに直書きが無い', () => {
  it('LEGACY は UI_FILES の中にある（外し忘れの防止）', () => {
    for (const f of LEGACY) expect(UI_FILES).toContain(f);
  });

  it('トークンに替えたファイルには、字（px sans-serif）・色（#rrggbb）の直書きが無い', () => {
    for (const f of UI_FILES.filter((x) => !LEGACY.includes(x))) {
      const src = read(f);
      expect(src, `${f} に字の直書き`).not.toMatch(/\d+px\s+(sans-serif|serif|monospace)/);
      expect(src, `${f} に色の直書き`).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    }
  });
});

describe('座標の直書きが無い（designate-view.js・ui-parts.js）', () => {
  it('x・y・w・h に 0 以外の数字を直書きしない（トークン・定数から引く）', () => {
    for (const f of ['designate/designate-view.js', 'ui/ui-parts.js', 'ui/ui-layout-countdown.js']) {
      expect(read(f), `${f} に座標の直書き`).not.toMatch(/\b[xywh]\s*:\s*[1-9]\d*\b/);
    }
  });

  it('追加したトークン：特大の字・ボタンの最小の高さ・帯の位置（幅は左右の余白を除いた 358）', () => {
    expect(TYPE.hero.size).toBeGreaterThanOrEqual(80);
    expect(BUTTON.minH).toBeGreaterThanOrEqual(48);
    expect(BANNER).toEqual({ x: MARGIN, y: 64, w: 358, h: 40 });
    expect(BANNER.w).toBe(SCREEN.width - MARGIN * 2);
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

  it('字体の CSS を足し、3 つの字体の読み込みを始め、全部読めれば true', async () => {
    const calls = [];
    const { doc, links } = fakeDoc((face) => (calls.push(face), Promise.resolve([])));
    expect(await loadUiFonts(doc)).toBe(true);
    expect(links[0].href).toContain('fonts.googleapis.com');
    expect(calls).toHaveLength(3);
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
