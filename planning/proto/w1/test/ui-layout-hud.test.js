// hudLayout（プレイ中の操作域の配置計算）のテスト（AIS-6 / U4）
import { describe, expect, it } from 'vitest';
import { BRAKE, SCREEN } from '../src/core/constants.js';
import { hudLayout } from '../src/render/ui-layout.js';
import { ALPHA, HUD_ZONE, LINE, TYPE, UI_COLOR } from '../src/render/ui-tokens.js';

const BASE = Object.freeze({
  round: 3,
  secondsLeft: 56.2,
  stepsLeft: 3,
  stepLimit: 4,
  points: 120,
  items: 2,
  itemGoal: 3,
  clue: 0.5,
  footOffset: 0,
  speedLevel: 1,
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
  if (it.kind === 'text') {
    const h = TYPE[it.font].size / 2;
    return [it.x, it.x, it.y - h, it.y + h];
  }
  if (it.kind === 'rect') return [it.x, it.x + it.w, it.y, it.y + it.h];
  if (it.kind === 'line')
    return [Math.min(it.x1, it.x2), Math.max(it.x1, it.x2), Math.min(it.y1, it.y2), Math.max(it.y1, it.y2)];
  if (it.kind === 'tri') return [it.x - it.size * 0.8, it.x, it.y - it.size / 2, it.y + it.size / 2];
  return [it.x - it.r, it.x + it.r, it.y - it.r, it.y + it.r];
}

/** 全項目が操作域内に収まり、トークンキーのみであることを確かめる */
function assertHudValid(list) {
  for (const it of list) {
    assertTokens(it);
    const [x1, x2, y1, y2] = boundsOf(it);
    const pad = it.kind === 'text' ? 4 : 0;
    expect(x1).toBeGreaterThanOrEqual(0);
    expect(x2).toBeLessThanOrEqual(SCREEN.width);
    expect(y1).toBeGreaterThanOrEqual(HUD_ZONE.top + pad);
    expect(y2).toBeLessThanOrEqual(SCREEN.height - pad);
  }
}

describe('hudLayout：基本構造と部品', () => {
  it('(a) 全項目が操作域内に収まり、色・字・線・透明度がトークンのキーのみ', () => {
    const items = hudLayout(BASE);
    expect(items[0]).toEqual({
      kind: 'rect',
      x: 0,
      y: HUD_ZONE.top,
      w: SCREEN.width,
      h: HUD_ZONE.height,
      fill: 'plate',
    });
    assertHudValid(items);
    assertHudValid(hudLayout({ ...BASE, secondsLeft: 8.4, footOffset: 1, speedLevel: 1, clue: 1 }));
    assertHudValid(hudLayout({ ...BASE, secondsLeft: 0, footOffset: -1, speedLevel: 0.1, clue: 0 }));
  });

  it('(b) 失敗の丸が stepLimit 個（塗り stepsLeft 個）、拾った数の菱形が itemGoal 個（塗り items 個）', () => {
    const list = hudLayout({ ...BASE, stepLimit: 4, stepsLeft: 2, itemGoal: 5, items: 3 });
    const circles = list.filter((it) => it.kind === 'circle');
    expect(circles).toHaveLength(4);
    expect(circles.filter((c) => c.fill === 'ink')).toHaveLength(2);
    expect(circles.filter((c) => !c.fill && c.stroke === 'mute')).toHaveLength(2);

    const diamonds = list.filter((it) => it.kind === 'diamond');
    expect(diamonds).toHaveLength(5);
    expect(diamonds.filter((d) => d.fill === 'ink')).toHaveLength(3);
    expect(diamonds.filter((d) => !d.fill && d.stroke)).toHaveLength(2);
  });

  it('(c) footOffset の +1・0・-1 で足の位置の四角（14×6）の y が上端・中央・下端', () => {
    const footRect = (footOffset) =>
      hudLayout({ ...BASE, footOffset }).find((it) => it.kind === 'rect' && it.w === 14 && it.h === 6);
    const [top, mid, bot] = [footRect(1), footRect(0), footRect(-1)];
    expect(top && mid && bot).toBeTruthy();
    expect(top.y).toBeLessThan(mid.y);
    expect(mid.y).toBeLessThan(bot.y);
    expect(mid.y).toBeCloseTo((top.y + bot.y) / 2, 5);
  });

  it('(j) 入力を書き換えず、同じ入力で同じ結果を返す', () => {
    const input = { ...BASE };
    const snap = structuredClone(input);
    expect(hudLayout(input)).toEqual(hudLayout(input));
    expect(input).toEqual(snap);
  });
});

describe('hudLayout：ピント・緊急反転・見抜きゲージ', () => {
  it('(d) 速さレバー 100%・BRAKE.min・中点で tri の y が上端・下端・中央（直線）、読み出しは % で出る', () => {
    const triOf = (speedLevel) => hudLayout({ ...BASE, speedLevel }).find((it) => it.kind === 'tri');
    const [top, bottom, mid] = [triOf(1), triOf(BRAKE.min), triOf((1 + BRAKE.min) / 2)];
    expect(top.dir).toBe('right');
    expect(top.y).toBeLessThan(mid.y);
    expect(mid.y).toBeLessThan(bottom.y);
    expect(mid.y).toBeCloseTo((top.y + bottom.y) / 2, 5);
    expect(bottom.y - top.y).toBeCloseTo(BRAKE.fullPx, 5); // 指でなぞる距離とリングの長さが同じ
    const list = hudLayout({ ...BASE, speedLevel: 0.6 });
    expect(list.some((it) => it.kind === 'text' && it.text === '60')).toBe(true);
    expect(list.some((it) => it.kind === 'text' && it.text === '速さ')).toBe(true);
  });

  it('(e) secondsLeft が 10 以下でタイマーが反転（ink 地に paper 字）、11 以上は反転なし', () => {
    const timerInfo = (secondsLeft) => {
      const list = hudLayout({ ...BASE, secondsLeft });
      const secText = list.find((it) => it.kind === 'text' && it.text === String(Math.ceil(secondsLeft)));
      const prefix = list.find((it) => it.kind === 'text' && it.text === '犯人まで あと');
      const invertRect = list.find(
        (it) =>
          it.kind === 'rect' &&
          it.fill === 'ink' &&
          secText.x >= it.x &&
          secText.x <= it.x + it.w &&
          secText.y >= it.y &&
          secText.y <= it.y + it.h,
      );
      return { secText, prefix, invertRect };
    };
    for (const s of [10, 9.2, 0]) {
      const { secText, prefix, invertRect } = timerInfo(s);
      expect(invertRect).toBeTruthy();
      expect(secText.color).toBe('paper');
      expect(prefix.color).toBe('paper');
    }
    for (const s of [11, 57]) {
      const { secText, prefix, invertRect } = timerInfo(s);
      expect(invertRect).toBeUndefined();
      expect(secText.color).toBe('ink');
      expect(prefix.color).toBe('ink2');
    }
  });

  it('(f) clue 0・0.5・1 で見抜きゲージの塗り幅が 0・半分・全部', () => {
    const gaugeOf = (clue) => {
      const list = hudLayout({ ...BASE, clue });
      const frame = list.find((it) => it.kind === 'rect' && it.stroke === 'ink2');
      const fill = list.find(
        (it) => it.kind === 'rect' && it.fill === 'ink' && it.x === frame.x && it.y === frame.y,
      );
      return { frameW: frame.w, fillW: fill.w };
    };
    expect(gaugeOf(0).fillW).toBe(0);
    expect(gaugeOf(0.5).fillW).toBe(gaugeOf(0.5).frameW / 2);
    expect(gaugeOf(1).fillW).toBe(gaugeOf(1).frameW);
  });
});

describe('hudLayout：犯人が後ろにいる札（hint）', () => {
  const texts = (list) => list.filter((it) => it.kind === 'text').map((it) => it.text);

  it('hint なし・前にいるときは札を出さない', () => {
    const none = hudLayout(BASE);
    expect(hudLayout({ ...BASE, hint: { behind: false, dist: 0 } })).toHaveLength(none.length);
  });

  it('後ろにいるときは黒地白字で「後ろ ○m」と下向きの矢印', () => {
    const list = hudLayout({ ...BASE, hint: { behind: true, dist: 2.34 } });
    expect(texts(list)).toContain('後ろ 2.3m');
    expect(list.find((it) => it.kind === 'text' && it.text === '後ろ 2.3m')?.color).toBe('paper');
    expect(list.filter((it) => it.kind === 'tri' && it.dir === 'down')).toHaveLength(1);
    assertHudValid(list);
  });
});
