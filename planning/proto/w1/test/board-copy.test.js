// 文言の表（board-copy.js）の検査：キーの網羅・1 行の幅・点字体にある字・比喩語の不在・各キーのコメント。
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import {
  COPY_KEYS,
  FLOWING,
  LINE_LIMIT,
  METAPHOR_OK,
  SAMPLE_VARS,
  copy,
  longest,
} from '../src/render/board/board-copy.js';
import { BOARD_SIZE } from '../src/render/board/board-pages.js';
import { FONT_SAMPLE } from '../src/render/ui/ui-font.js';

const ROOT = new URL('../src/render/', import.meta.url);
const COPY_FILE = 'board/board-copy.js';
/** DotGothic16 の cmap から作った、使える字の一覧（Google Fonts の v22 から取得） */
const GLYPHS = new Set(readFileSync(new URL('./helpers/dotgothic16-glyphs.txt', import.meta.url), 'utf8'));

/** render 配下の .js を（パス, 中身）で返す */
const files = (dir = '') =>
  readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(`${dir}${e.name}/`)
      : e.name.endsWith('.js')
        ? [[`${dir}${e.name}`, readFileSync(new URL(`${dir}${e.name}`, ROOT), 'utf8')]]
        : [],
  );
/** コメントを除いた中身 */
const code = (s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const sources = files().filter(([p]) => p !== COPY_FILE);
/** 点字体での幅の見積もり [点]：半角 8・全角 16・先頭に 1（dot-text.js の estimate と同じ） */
const width = (text) => [...text].reduce((w, ch) => w + (ch.charCodeAt(0) < 0x100 ? 8 : 16), 1);

/** copy( の引数の文字列（対応する閉じ括弧まで） @param {string} src */
function copyArgs(src) {
  const text = code(src);
  const out = [];
  for (const m of text.matchAll(/\bcopy\(/g)) {
    const from = m.index + m[0].length;
    let [depth, i] = [1, from];
    for (; depth > 0 && i < text.length; i++) depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0;
    out.push(text.slice(from, i - 1));
  }
  return out;
}

describe('キーの網羅', () => {
  const calls = sources.flatMap(([p, s]) => copyArgs(s).map((args) => ({ p, args })));
  const keysOf = (args) => [...args.matchAll(/'([a-z]+\.[A-Za-z0-9]+)'/g)].map((k) => k[1]);
  const used = new Set(calls.flatMap(({ args }) => keysOf(args)));

  it('描画側が引くキーは、全部表にある', () => {
    expect([...used].filter((k) => !COPY_KEYS.includes(k))).toEqual([]);
    expect(used.size).toBeGreaterThan(50);
  });

  it('表にあって使われていないキーがない', () => {
    expect(COPY_KEYS.filter((k) => !used.has(k))).toEqual([]);
  });

  it('copy の呼び出しは、必ず文字列のキーを書く（検査できない作り方をしない）', () => {
    expect(
      calls.filter(({ args }) => keysOf(args).length === 0).map(({ p, args }) => `${p}: ${args}`),
    ).toEqual([]);
  });

  it('知らないキーは例外にする。流す文・幅の特例のキーも表にある', () => {
    expect(() => copy('no.such')).toThrow();
    for (const k of [...FLOWING, ...Object.keys(LINE_LIMIT)]) expect(COPY_KEYS).toContain(k);
  });

  it('描画側に、日本語の文言を直接書いていない（表を引くだけ）', () => {
    // world/ の壁のポスターの標語は、世界の飾り（駅・電車の話ではない）なので対象外
    const own = sources
      .filter(([p]) => !p.startsWith('world/'))
      .flatMap(([p, s]) =>
        code(s)
          .split('\n')
          .filter(
            (l) =>
              /['"`][^'"`\n]*[\u3040-\u30ff\u4e00-\u9fff][^'"`\n]*['"`]/.test(l) &&
              !/throw new Error/.test(l),
          )
          .map((l) => `${p}: ${l.trim()}`),
      );
    expect(own).toEqual([]);
  });
});

describe('各キーの注釈', () => {
  it('どのキーにも、いつ出るかのコメントがある', () => {
    const src = readFileSync(new URL(COPY_FILE, ROOT), 'utf8');
    const block = src.slice(src.indexOf('const ENTRIES'), src.indexOf('/** 全部のキー */'));
    const parts = block.split(/\n(?=\s*'[\w.]+':)/).slice(1);
    expect(parts.length).toBe(COPY_KEYS.length);
    expect(parts.filter((p) => !/\/\/ \S/.test(p))).toEqual([]);
  });
});

describe('長さ', () => {
  it('止めて出す字は、1 行の幅（板 126 点・絵の横は個別の上限）に収まる（最長の変数で）', () => {
    const over = COPY_KEYS.filter((k) => !FLOWING.includes(k)).filter(
      (k) => width(longest(k)) > (LINE_LIMIT[k] ?? BOARD_SIZE.cols),
    );
    expect(over.map((k) => `${k}: ${width(longest(k))}`)).toEqual([]);
  });

  it('最長の変数の例は、調整値の上限（240 秒・10 個・10 回）と同じ', () => {
    expect(SAMPLE_VARS).toMatchObject({ sec: 240, goal: 10, limit: 10, round: 10 });
  });

  it('改行を含まず、空でもない', () => {
    for (const k of COPY_KEYS) expect(longest(k)).toMatch(/^[^\n]+$/);
  });
});

describe('字', () => {
  it('表の字は、すべて点字体（DotGothic16）にある', () => {
    const missing = new Set(COPY_KEYS.flatMap((k) => [...longest(k)]).filter((ch) => !GLYPHS.has(ch)));
    expect([...missing]).toEqual([]);
  });

  it('字体の先読み（FONT_SAMPLE）に、表の字が全部入り、その字もすべて点字体にある', () => {
    const missing = COPY_KEYS.flatMap((k) => [...longest(k)]).filter((ch) => !FONT_SAMPLE.includes(ch));
    expect(missing).toEqual([]);
    expect([...FONT_SAMPLE].filter((ch) => !GLYPHS.has(ch))).toEqual([]);
  });

  it('英語は決めた語だけ（案内板らしい短い英語）', () => {
    const words = new Set(COPY_KEYS.flatMap((k) => longest(k).match(/[A-Za-z]{2,}/g) ?? []));
    const allowed = ['Soon', 'Accuse', 'in', 'Find', 'Watch', 'your', 'step', 'GET'];
    expect([...words].filter((w) => !allowed.includes(w))).toEqual([]);
  });
});

describe('比喩語', () => {
  /** 駅・電車の言い回し。舞台そのものを述べるときだけ METAPHOR_OK に書く */
  const BANNED =
    /電車|発車|出発|遅延|遅れ|ホーム|駅|番線|急行|普通|終点|乗車|運転|見合わせ|ドア|お忘れ物|路線|停車|到着|時間調整|係員|お出口|ご利用|ご注意|Shimei|Next/;

  it('文言に、電車・駅の比喩語が残っていない', () => {
    const hits = COPY_KEYS.filter((k) => !METAPHOR_OK.includes(k) && BANNED.test(longest(k)));
    expect(hits.map((k) => `${k}: ${longest(k)}`)).toEqual([]);
  });

  it('例外の一覧は、表にあるキーだけ', () => {
    for (const k of METAPHOR_OK) expect(COPY_KEYS).toContain(k);
  });
});
