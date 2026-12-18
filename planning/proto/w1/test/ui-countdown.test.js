// カウントダウン（ui-layout-countdown.js）：各秒の文言・決定論・範囲外入力・コントラスト・動き・ctx への描画
import { describe, expect, it, vi } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { drawItems } from '../src/render/ui/ui-draw.js';
import { countdownLayout } from '../src/render/ui/ui-layout-countdown.js';
import { ALPHA, MOTION, TYPE, UI_COLOR } from '../src/render/ui/ui-tokens.js';

const nums = (list) => list.flatMap((i) => Object.values(i)).filter((v) => typeof v === 'number');
const colors = (list) => list.flatMap((i) => [i.fill, i.stroke, i.color]).filter(Boolean);
const words = (s) =>
  countdownLayout(s)
    .filter((i) => i.kind === 'text')
    .map((i) => i.text);
const ring = (s) => countdownLayout(s).find((i) => i.kind === 'circle' || (i.kind === 'rect' && i.stroke));
const lum = (hex) => {
  const ch = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
};

describe('countdownLayout の文言', () => {
  it('3→2→1→スタート（各秒の頭・中ほど・終わり際）', () => {
    expect(words(3)).toEqual(['3']);
    expect(words(2.5)).toEqual(['3']);
    expect(words(2.001)).toEqual(['3']);
    expect(words(2)).toEqual(['2']);
    expect(words(1.5)).toEqual(['2']);
    expect(words(1)).toEqual(['1']);
    expect(words(0.01)).toEqual(['1']);
    expect(words(0)).toEqual(['スタート']);
    expect(words(-0.3)).toEqual(['スタート']);
  });

  it('数字は hero・白、先頭は全面の暗幕（黒）', () => {
    const list = countdownLayout(1.5);
    expect(list[0]).toMatchObject({
      kind: 'rect',
      x: 0,
      y: 0,
      w: SCREEN.width,
      h: SCREEN.height,
      fill: 'ink',
    });
    expect(list.find((i) => i.kind === 'text')).toMatchObject({
      font: 'hero',
      color: 'paper',
      x: SCREEN.width / 2,
    });
  });
});

describe('決定論と範囲外入力', () => {
  it('同じ入力は同じ出力', () => {
    expect(countdownLayout(1.234)).toEqual(countdownLayout(1.234));
  });

  it('NaN・Infinity・負・巨大でも例外にせず、有限の座標の描画リストを返す', () => {
    for (const s of [NaN, Infinity, -Infinity, -5, 99, 1e9, -1e9, undefined]) {
      const list = countdownLayout(s);
      expect(list.length).toBeGreaterThan(0);
      expect(nums(list).every(Number.isFinite)).toBe(true);
    }
    expect(words(NaN)).toEqual(['3']);
    expect(words(99)).toEqual(['3']);
    expect(words(-Infinity)).toEqual(['スタート']);
  });
});

describe('動き', () => {
  it('切替の直後は枠が小さく薄く、MOTION.pop 後に定着（大きさ一定・薄れなし）', () => {
    const t0 = ring(1.999);
    const t1 = ring(2 - MOTION.pop / 2 / 1000);
    const done = ring(2 - (MOTION.pop + 1) / 1000);
    const later = ring(1.2);
    expect(t0.r).toBeLessThan(t1.r);
    expect(t1.r).toBeLessThan(done.r);
    expect(done.r).toBe(later.r);
    expect(t0.alpha).toBe('half');
    expect(done.alpha).toBeUndefined();
  });

  it('数字は 1 秒に 1 回しか変わらない（0.01 秒刻みで切替が 1 秒に 3 回を超えない）', () => {
    let changes = 0;
    let prev = words(3)[0];
    for (let s = 3; s >= -0.01; s -= 0.01) {
      const w = words(s)[0];
      if (w !== prev) changes++;
      prev = w;
    }
    expect(changes).toBe(3);
  });

  it('白黒のトークンだけを使う', () => {
    for (let s = 3.2; s >= -0.2; s -= 0.1)
      for (const c of colors(countdownLayout(s))) expect(Object.keys(UI_COLOR)).toContain(c);
  });
});

describe('コントラスト', () => {
  it('白い字は、暗幕（黒 75%）を白い地に重ねた最悪の背景でも 7:1 以上', () => {
    const bg = 255 * (1 - ALPHA.most) + 0x11 * ALPHA.most; // 暗幕 ink のチャンネル値は 0x11
    const hex = '#' + Math.round(bg).toString(16).padStart(2, '0').repeat(3);
    expect(1.05 / (lum(hex) + 0.05)).toBeGreaterThanOrEqual(7);
  });
});

describe('ctx への描画（モック）', () => {
  it('drawItems で例外なく描け、数字は hero の字体で白、描画後に ctx を戻す', () => {
    const calls = [];
    const ctx = new Proxy(
      { fillText: (...a) => calls.push(['text', ctx.font, ctx.fillStyle, ...a]) },
      {
        get: (t, k) => (k in t ? t[k] : () => {}),
        set: (t, k, v) => ((t[k] = v), true),
      },
    );
    ctx.save = vi.fn();
    ctx.restore = vi.fn();
    for (const s of [3, 2.9, 1, 0.5, 0, -1]) drawItems(ctx, countdownLayout(s));
    const hero = calls.find((c) => c[3] === '3');
    expect(hero[1]).toContain(`${TYPE.hero.size}px`);
    expect(hero[2]).toBe(UI_COLOR.paper);
    expect(calls.some((c) => c[3] === 'スタート')).toBe(true);
    expect(ctx.save).toHaveBeenCalledTimes(ctx.restore.mock.calls.length);
  });
});
