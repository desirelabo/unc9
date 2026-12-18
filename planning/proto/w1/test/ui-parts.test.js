// 共通部品（ui-parts.js）：ボタンの 3 つの tone・高さ・帯の幅・暗幕・字のコントラスト
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { LOCK_BUTTON } from '../src/core/designate.js';
import { banner, button, ln, rc, scrim, tx } from '../src/render/ui/ui-parts.js';
import { ALPHA, BANNER, BUTTON, MARGIN, UI_COLOR } from '../src/render/ui/ui-tokens.js';

/** 相対輝度（WCAG） */
const lum = (hex) => {
  const ch = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
};
const contrast = (a, b) => {
  const [x, y] = [lum(UI_COLOR[a]), lum(UI_COLOR[b])].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const B = { x: 85, y: 500, w: 220, h: 52, text: '確定' };
const parts = (tone, over = {}) => {
  const list = button({ ...B, ...over, tone });
  return { list, base: list[0], text: list.find((i) => i.kind === 'text') };
};

describe('button', () => {
  it('primary は黒地・白字・内側に白の細線', () => {
    const { list, base, text } = parts('primary');
    expect(base).toMatchObject({ fill: 'ink' });
    expect(text).toMatchObject({ color: 'paper', text: '確定' });
    expect(list.some((i) => i.kind === 'rect' && i.stroke === 'paper' && i.line === 'thin')).toBe(true);
  });

  it('secondary は白地・黒の太枠・黒字', () => {
    const { base, text } = parts('secondary');
    expect(base).toMatchObject({ fill: 'paper', stroke: 'ink', line: 'bold' });
    expect(text.color).toBe('ink');
  });

  it('disabled は白地・mute の細枠・mute の字で、字は 4.5:1 以上', () => {
    const { base, text } = parts('disabled');
    expect(base).toMatchObject({ fill: 'paper', stroke: 'mute', line: 'thin' });
    expect(text.color).toBe('mute');
    expect(text.alpha).toBeUndefined();
    expect(contrast(text.color, base.fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('3 つの tone は見た目（地・枠・字の色）が全部違う', () => {
    const sig = (t) => {
      const { base, text } = parts(t);
      return [base.fill, base.stroke, base.line, text.color].join('/');
    };
    expect(new Set(['primary', 'secondary', 'disabled'].map(sig)).size).toBe(3);
  });

  it('高さは 48 以上（低く頼んでも持ち上がる）。確定ボタンの座標は元のまま', () => {
    for (const tone of ['primary', 'secondary', 'disabled']) {
      expect(parts(tone, { h: 20 }).base.h).toBeGreaterThanOrEqual(BUTTON.minH);
      expect(parts(tone, { h: 20, w: 10 }).base.w).toBeGreaterThanOrEqual(BUTTON.minW);
      expect(parts(tone, LOCK_BUTTON).base).toMatchObject({
        x: LOCK_BUTTON.x,
        y: LOCK_BUTTON.y,
        h: LOCK_BUTTON.h,
      });
    }
  });
});

describe('banner・scrim・部品の基本形', () => {
  it('帯は黒い帯で、幅 358（左右の余白を除いた幅）・高さ 40', () => {
    const [bar, text] = banner('案内');
    expect(bar).toMatchObject({ fill: 'ink', x: MARGIN, y: BANNER.y, w: 358, h: 40 });
    expect(bar.w).toBe(SCREEN.width - MARGIN * 2);
    expect(text).toMatchObject({ text: '案内', color: 'paper', align: 'center' });
    expect(text.x).toBe(bar.x + bar.w / 2);
    expect(contrast(text.color, bar.fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('暗幕は全面。dark は黒、light は白。透明度の既定は most', () => {
    const [d] = scrim('dark');
    const [l] = scrim('light', 'half');
    expect(d).toMatchObject({ x: 0, y: 0, w: SCREEN.width, h: SCREEN.height, fill: 'ink', alpha: 'most' });
    expect(l).toMatchObject({ fill: 'paper', alpha: 'half' });
    expect(ALPHA.half).toBeLessThan(ALPHA.mid);
    expect(ALPHA.mid).toBeLessThan(ALPHA.most);
  });

  it('tx・rc・ln は DrawItem の形を返す', () => {
    expect(tx(1, 2, 'a', { font: 'label', color: 'ink' })).toMatchObject({
      kind: 'text',
      baseline: 'middle',
    });
    expect(rc([1, 2], [3, 4], { fill: 'ink' })).toEqual({
      kind: 'rect',
      x: 1,
      y: 2,
      w: 3,
      h: 4,
      fill: 'ink',
    });
    expect(ln([1, 2], [3, 4], 'ink', { line: 'thin' })).toMatchObject({ kind: 'line', x2: 3, y2: 4 });
  });
});
