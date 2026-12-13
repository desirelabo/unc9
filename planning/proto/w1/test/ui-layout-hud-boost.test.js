// 速くなった印（hudLayout の「速い ×1.5」）のテスト：有無・操作域内・トークンのキーのみ
import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/core/constants.js';
import { hudLayout } from '../src/render/ui-layout.js';
import { ALPHA, GRID, HUD_ZONE, LINE, TYPE, UI_COLOR } from '../src/render/ui-tokens.js';

const BASE = Object.freeze({
  round: 3,
  secondsLeft: 56.2,
  stepsLeft: 3,
  stepLimit: 4,
  points: 120,
  items: 3,
  itemGoal: 3,
  boosted: true,
  clue: 0.5,
  footOffset: 0,
  focus: 5.0,
});

const markText = (list) => list.find((it) => it.kind === 'text' && it.text.includes('×1.5'));

describe('hudLayout：速くなった印', () => {
  it('boosted が false なら印が無い（描画項目は true より少ない）', () => {
    const off = hudLayout({ ...BASE, boosted: false, items: 2 });
    const on = hudLayout(BASE);
    expect(markText(off)).toBeUndefined();
    expect(markText(on)).toBeDefined();
    expect(on.length - off.length).toBe(2);
  });

  it('印は反転（ink 地の矩形に paper 字）で、矩形が字を囲む', () => {
    const list = hudLayout(BASE);
    const t = markText(list);
    expect(t).toMatchObject({ color: 'paper', font: 'labelBold', align: 'center' });
    const r = list.find((it) => it.kind === 'rect' && it.fill === 'ink' && it.h === GRID * 4 && it.y < t.y);
    expect(r).toBeDefined();
    expect(t.x).toBe(r.x + r.w / 2);
    expect(t.y).toBeGreaterThan(r.y);
    expect(t.y).toBeLessThan(r.y + r.h);
    expect(r.x % GRID).toBe(0);
    expect(r.w % GRID).toBe(0);
  });

  it('印の矩形は操作域内に収まり、点数・見抜きの字や右の列と重ならない', () => {
    const list = hudLayout(BASE);
    const t = markText(list);
    const r = list.find((it) => it.kind === 'rect' && it.fill === 'ink' && it.h === GRID * 4 && it.y < t.y);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(SCREEN.width);
    expect(r.y).toBeGreaterThanOrEqual(HUD_ZONE.top);
    expect(r.y + r.h).toBeLessThanOrEqual(SCREEN.height);
    const clueLabel = list.find((it) => it.text === '見抜き');
    const cluePct = list.find((it) => it.text === '50%');
    expect(r.x).toBeGreaterThan(clueLabel.x + TYPE.label.size * 3);
    expect(r.x + r.w).toBeLessThan(cluePct.x - TYPE.label.size * 2);
    // 上の行（点数・菱形）と下のゲージに触れない
    const gauge = list.find((it) => it.kind === 'rect' && it.stroke === 'ink2' && it.h === 12);
    expect(r.y + r.h).toBeLessThanOrEqual(gauge.y);
    const maxDiamondY = Math.max(...list.filter((it) => it.kind === 'diamond').map((it) => it.y + it.r));
    expect(r.y).toBeGreaterThan(maxDiamondY);
  });

  it('印の項目の色・字・線・透明度はトークンのキーのみ', () => {
    const base = hudLayout({ ...BASE, boosted: false });
    const added = hudLayout(BASE).filter((it) => !base.some((b) => JSON.stringify(b) === JSON.stringify(it)));
    expect(added).toHaveLength(2);
    for (const it of added) {
      for (const k of ['color', 'fill', 'stroke'])
        if (it[k] !== undefined) expect(Object.keys(UI_COLOR)).toContain(it[k]);
      if (it.alpha !== undefined) expect(Object.keys(ALPHA)).toContain(it.alpha);
      if (it.line !== undefined) expect(Object.keys(LINE)).toContain(it.line);
      if (it.kind === 'text') expect(Object.keys(TYPE)).toContain(it.font);
    }
  });

  it('boosted が真偽以外（未定義）でも印は出さず、落ちない', () => {
    const rest = { ...BASE };
    delete rest.boosted;
    expect(markText(hudLayout(rest))).toBeUndefined();
  });
});
