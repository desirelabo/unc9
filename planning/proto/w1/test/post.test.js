// 後処理（周辺減光・粒状感）drawPost の性質を、偽の Canvas で確認する
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN, THUMB_ZONE_TOP } from '../src/core/constants.js';

/** 偽の変形行列（単位行列） */
const IDENTITY = Object.freeze({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

/**
 * 描画の呼び出しを記録する偽の 2D コンテキスト。変形と save / restore の積み重ねも本物と同じように持つ。
 * @param {object[]} log
 * @param {object} target 描画先（画面、または偽の canvas）
 */
function makeCtx(log, target) {
  let m = { ...IDENTITY };
  const stack = [];
  return {
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {
      stack.push({ m, alpha: this.globalAlpha, fill: this.fillStyle });
      log.push({ op: 'save', target });
    },
    restore() {
      const s = stack.pop();
      if (s) {
        m = s.m;
        this.globalAlpha = s.alpha;
        this.fillStyle = s.fill;
      }
      log.push({ op: 'restore', target });
    },
    getTransform() {
      return { ...m };
    },
    setTransform(...v) {
      const [a, b, c, d, e, f] = v;
      m = { a, b, c, d, e, f };
      log.push({ op: 'setTransform', target, m: { ...m } });
    },
    drawImage(src, x, y) {
      log.push({ op: 'drawImage', target, src, x, y, alpha: this.globalAlpha, m: { ...m } });
    },
    fillRect(x, y, w, h) {
      log.push({ op: 'fillRect', target, x, y, w, h, alpha: this.globalAlpha, fill: this.fillStyle });
    },
    createPattern(src, repeat) {
      log.push({ op: 'createPattern', target });
      return { kind: 'pattern', src, repeat };
    },
    createRadialGradient() {
      const stops = [];
      log.push({ op: 'gradient', target, stops });
      return {
        addColorStop(offset, color) {
          stops.push({ offset, color });
        },
      };
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(img) {
      log.push({ op: 'putImageData', target, img });
    },
  };
}

/** document の代わり。createElement で偽の canvas を作る */
function installFakeDocument(log) {
  let nextId = 0;
  globalThis.document = {
    createElement(tag) {
      log.push({ op: 'createElement', tag });
      const canvas = { id: nextId++, width: 0, height: 0, getContext: null };
      canvas.getContext = () => makeCtx(log, canvas);
      return canvas;
    },
  };
}

/**
 * 新しく読み込んだ post.js と、記録用の画面コンテキストを用意する。
 * 画面の変形は main.js と同じく、実画素の倍率（sx, sy）で始まる。
 * @param {number} [scale]
 */
async function setup(scale = 1.6) {
  vi.resetModules();
  const log = [];
  installFakeDocument(log);
  const mod = await import('../src/render/effects/post.js');
  const screen = makeCtx(log, 'screen');
  screen.setTransform(scale, 0, 0, scale, 0, 0);
  return { log, screen, drawPost: mod.drawPost };
}

const countOf = (log, op) => log.filter((e) => e.op === op).length;
/** 画面（target が screen）への描画だけ取り出す */
const onScreen = (log) => log.filter((e) => e.target === 'screen');
const alphaOf = (color) => Number(/([\d.]+)\)$/.exec(color)?.[1]);

afterEach(() => {
  delete globalThis.document;
});

describe('drawPost（周辺減光・粒状感）', () => {
  it('document が無くても import でエラーにならない', async () => {
    vi.resetModules();
    delete globalThis.document;
    const mod = await import('../src/render/effects/post.js');
    expect(typeof mod.drawPost).toBe('function');
  });

  it('(a) 1 フレームの drawPost は画面へ drawImage をちょうど 1 回だけ行い、fillRect と createPattern は 0 回', async () => {
    const { log, screen, drawPost } = await setup();
    const before = log.length;
    drawPost(screen, 0.5);
    const frame = onScreen(log.slice(before));
    expect(frame.filter((e) => e.op === 'drawImage')).toHaveLength(1);
    expect(frame.filter((e) => e.op === 'fillRect')).toHaveLength(0);
    expect(frame.filter((e) => e.op === 'createPattern')).toHaveLength(0);
  });

  it('(b) 描くときの変形は単位行列（拡大なし）で、絵の大きさは GAME × 倍率（ゲーム画面の範囲）', async () => {
    const { log, screen, drawPost } = await setup(1.6);
    drawPost(screen, 0);
    const draw = onScreen(log).find((e) => e.op === 'drawImage');
    expect(draw.m).toEqual(IDENTITY);
    expect(draw.x).toBe(0);
    expect(draw.y).toBe(0);
    expect(draw.alpha).toBe(1);
    // 390×633 に倍率 1.6 を掛けて丸めた大きさ（624×1013）。操作域（下 1/4）の高さまでしか描かない
    expect(draw.src.width).toBe(Math.round(SCREEN.width * 1.6));
    expect(draw.src.height).toBe(Math.round(THUMB_ZONE_TOP * 1.6));
  });

  it('(b) drawPost の後、画面の変形は元の倍率のまま（save / restore で守る）', async () => {
    const { screen, drawPost } = await setup(1.6);
    drawPost(screen, 0);
    expect(screen.getTransform().a).toBeCloseTo(1.6, 9);
    expect(screen.getTransform().d).toBeCloseTo(1.6, 9);
  });

  it('(c) 倍率が変わると絵を作り直し、同じ倍率なら作り直さない', async () => {
    const { log, screen, drawPost } = await setup(1.6);
    drawPost(screen, 0);
    const first = onScreen(log).find((e) => e.op === 'drawImage').src;
    const made = countOf(log, 'createElement');

    for (let i = 1; i <= 100; i++) drawPost(screen, i / 30);
    expect(countOf(log, 'createElement')).toBe(made);

    screen.setTransform(2, 0, 0, 2, 0, 0);
    drawPost(screen, 0);
    const draws = onScreen(log).filter((e) => e.op === 'drawImage');
    const second = draws[draws.length - 1].src;
    expect(countOf(log, 'createElement')).toBeGreaterThan(made);
    expect(second).not.toBe(first);
    expect(second.width).toBe(SCREEN.width * 2);
    expect(second.height).toBe(THUMB_ZONE_TOP * 2);
  });

  it('(d) 時間で 4 枚を 12fps で切り替え、4 フレームで一周する', async () => {
    const { log, screen, drawPost } = await setup();
    const srcs = [];
    for (let k = 0; k < 5; k++) {
      const before = log.length;
      drawPost(screen, (k + 0.5) / 12);
      srcs.push(onScreen(log.slice(before)).find((e) => e.op === 'drawImage').src);
    }
    expect(new Set(srcs.slice(0, 4)).size).toBe(4);
    expect(srcs[4]).toBe(srcs[0]);
  });
});

describe('drawPost の作り置き（減光・粒の中身）', () => {
  it('作り置きの 4 枚は、粒の不透明度 0.05・0.06・0.07・0.06 を焼き込んでいる', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0);
    const grains = log.filter(
      (e) => e.op === 'fillRect' && e.target !== 'screen' && e.fill?.kind === 'pattern',
    );
    expect(grains.map((g) => g.alpha)).toEqual([0.05, 0.06, 0.07, 0.06]);
  });

  it('作り置きは倍率の大きさで作る（粒のノイズ 4 枚を含めて canvas を 8 枚作る）', async () => {
    const { log, screen, drawPost } = await setup(2);
    drawPost(screen, 0);
    expect(countOf(log, 'createElement')).toBe(8);
    const sizes = onScreen(log)
      .filter((e) => e.op === 'drawImage')
      .map((e) => [e.src.width, e.src.height]);
    expect(sizes).toEqual([[SCREEN.width * 2, THUMB_ZONE_TOP * 2]]);
  });

  it('減光：中心は素通しで、四隅へ向かって単調に濃くなり、最大は黒 35% 以下', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0);
    const grad = log.find((e) => e.op === 'gradient');
    expect(grad).toBeDefined();
    const offsets = grad.stops.map((s) => s.offset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    const alphas = grad.stops.map((s) => alphaOf(s.color));
    expect(alphas[0]).toBe(0);
    expect(alphas[alphas.length - 1]).toBeCloseTo(0.35, 6);
    for (let i = 1; i < alphas.length; i++) expect(alphas[i]).toBeGreaterThanOrEqual(alphas[i - 1]);
    for (const a of alphas) expect(a).toBeLessThanOrEqual(0.35 + 1e-9);
    for (const e of log.filter((x) => x.op === 'gradient')) {
      for (const s of e.stops) expect(s.color).toMatch(/^rgba\(0,0,0,[\d.]+\)$/);
    }
  });

  it('粒状感：128px のノイズが 4 枚あり、どの画素も r=g=b（白黒）で、ばらついている', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0);
    const puts = log.filter((e) => e.op === 'putImageData');
    expect(puts).toHaveLength(4);
    for (const p of puts) {
      expect(p.img.width).toBe(128);
      expect(p.img.height).toBe(128);
      const values = new Set();
      for (let i = 0; i < p.img.data.length; i += 4) {
        expect(p.img.data[i]).toBe(p.img.data[i + 1]);
        expect(p.img.data[i]).toBe(p.img.data[i + 2]);
        values.add(p.img.data[i]);
      }
      expect(values.size).toBeGreaterThan(1);
    }
  });

  it('倍率を変えても、粒のノイズ 4 枚は作り直さない（作り置きだけ作り直す）', async () => {
    const { log, screen, drawPost } = await setup(1.6);
    drawPost(screen, 0);
    screen.setTransform(2, 0, 0, 2, 0, 0);
    drawPost(screen, 0);
    expect(countOf(log, 'putImageData')).toBe(4);
  });
});
