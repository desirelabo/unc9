// 後処理（周辺減光・粒状感）drawPost の性質を、偽の Canvas で確認する
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN, THUMB_ZONE_TOP } from '../src/core/constants.js';

/**
 * 描画の呼び出しを記録する偽の 2D コンテキスト。
 * @param {object[]} log
 * @param {object} target 描画先（画面、または偽の canvas）
 */
function makeCtx(log, target) {
  return {
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {
      log.push({ op: 'save' });
    },
    restore() {
      log.push({ op: 'restore' });
    },
    drawImage(src, x, y) {
      log.push({ op: 'drawImage', target, src, x, y, alpha: this.globalAlpha });
    },
    fillRect(x, y, w, h) {
      log.push({ op: 'fillRect', target, x, y, w, h, alpha: this.globalAlpha, fill: this.fillStyle });
    },
    createPattern(src, repeat) {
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

/** 新しく読み込んだ post.js と、記録用の画面コンテキストを用意する */
async function setup() {
  vi.resetModules();
  const log = [];
  installFakeDocument(log);
  const mod = await import('../src/render/post.js');
  const screen = makeCtx(log, 'screen');
  return { log, screen, drawPost: mod.drawPost };
}

const countOf = (log, op) => log.filter((e) => e.op === op).length;
const screenDraws = (log) =>
  log.filter((e) => e.target === 'screen' && (e.op === 'drawImage' || e.op === 'fillRect'));
const alphaOf = (color) => Number(/([\d.]+)\)$/.exec(color)?.[1]);

afterEach(() => {
  delete globalThis.document;
});

describe('drawPost（周辺減光・粒状感）', () => {
  it('document が無くても import でエラーにならない', async () => {
    vi.resetModules();
    delete globalThis.document;
    const mod = await import('../src/render/post.js');
    expect(typeof mod.drawPost).toBe('function');
  });

  it('描画はゲーム画面（y < THUMB_ZONE_TOP）の内側だけに収まる', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0.5);
    const draws = screenDraws(log);
    expect(draws.length).toBeGreaterThan(0);
    for (const d of draws) {
      const w = d.op === 'fillRect' ? d.w : d.src.width;
      const h = d.op === 'fillRect' ? d.h : d.src.height;
      expect(d.x + w).toBeLessThanOrEqual(SCREEN.width);
      expect(d.y + h).toBeLessThanOrEqual(THUMB_ZONE_TOP);
      expect(d.y).toBe(0);
    }
    expect(draws.some((d) => d.op === 'drawImage' && d.src.height === THUMB_ZONE_TOP)).toBe(true);
  });

  it('周辺減光：中心は素通しで、四隅へ向かって単調に濃くなり、最大は黒 35% 以下', async () => {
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
  });

  it('減光の画像は、ゲーム画面と同じ大きさで、白黒（黒の透明度）だけで作る', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0);
    const vignetteDraw = log.find((e) => e.op === 'drawImage' && e.target === 'screen');
    expect(vignetteDraw.src.width).toBe(SCREEN.width);
    expect(vignetteDraw.src.height).toBe(THUMB_ZONE_TOP);
    expect(vignetteDraw.alpha).toBe(1);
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

  it('粒状感の不透明度は 0.05〜0.07 の範囲に収まる', async () => {
    const { log, screen, drawPost } = await setup();
    for (let k = 0; k < 24; k++) drawPost(screen, k / 12);
    const grains = screenDraws(log).filter((d) => d.op === 'fillRect');
    expect(grains.length).toBe(24);
    for (const g of grains) {
      expect(g.alpha).toBeGreaterThanOrEqual(0.05 - 1e-9);
      expect(g.alpha).toBeLessThanOrEqual(0.07 + 1e-9);
      expect(g.fill.kind).toBe('pattern');
    }
  });

  it('粒状感は time に応じて 4 枚を切り替え、4 フレームで一周する', async () => {
    const { log, screen, drawPost } = await setup();
    const srcs = [];
    for (let k = 0; k < 5; k++) {
      const before = log.length;
      drawPost(screen, (k + 0.5) / 12);
      const fill = log.slice(before).find((e) => e.op === 'fillRect' && e.fill?.kind === 'pattern');
      srcs.push(fill.fill.src);
    }
    expect(new Set(srcs.slice(0, 4)).size).toBe(4);
    expect(srcs[4]).toBe(srcs[0]);
  });

  it('毎フレームのノイズ生成と減光の作り直しはしない（初回だけ作る）', async () => {
    const { log, screen, drawPost } = await setup();
    drawPost(screen, 0);
    const canvases = countOf(log, 'createElement');
    const puts = countOf(log, 'putImageData');
    for (let i = 1; i <= 100; i++) drawPost(screen, i / 30);
    expect(countOf(log, 'createElement')).toBe(canvases);
    expect(countOf(log, 'putImageData')).toBe(puts);
    expect(canvases).toBe(5);
  });
});
