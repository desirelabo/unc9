// U-K9・U-K10・U-K11（docs/ui-rules-w1.md）：コックピットのヒント文・指名の時間の表示・上限値での重なり
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { TUNABLE_RANGES } from '../src/core/tunables.js';
import { createInitialState } from '../src/core/state.js';
import { buildHudModel } from '../src/render/hud-model.js';
import { hudLayout } from '../src/render/ui-layout.js';
import { HUD_HINT, HUD_ZONE, TYPE } from '../src/render/ui-tokens.js';

const BASE = buildHudModel(createInitialState(1, DEFAULT_TUNABLES), DEFAULT_TUNABLES);
const texts = (list) => list.filter((it) => it.kind === 'text');
const hintItems = (list) => texts(list).filter((it) => it.y > HUD_ZONE.top + 170);

describe('U-K9 ヒント文', () => {
  const all = HUD_HINT.play.join('');
  it('よけ・足・速さの 3 語と領域（上・下の操作域）を言い、1 行 14 字以内・2 行まで', () => {
    expect(['よけ', '足', '速さ'].filter((w) => all.includes(w)).length).toBe(3);
    expect(all).toContain('上');
    expect(all).toContain('下の操作域');
    expect(HUD_HINT.play.length).toBeLessThanOrEqual(2);
    for (const l of [...HUD_HINT.play, ...HUD_HINT.designate]) expect([...l].length).toBeLessThanOrEqual(14);
  });
  it('話しかけ（〜よ）を含まず、描く字は透明度なし・13px 以上', () => {
    expect(all).not.toMatch(/よ(\s|\u3000|$)/);
    for (const it of hintItems(hudLayout(BASE))) {
      expect(it.alpha).toBeUndefined();
      expect(TYPE[it.font].size).toBeGreaterThanOrEqual(13);
    }
  });
});

describe('U-K10 指名の時間', () => {
  it('指名の時間は、ヒント文が変わり、足とリングは中抜きになる（モデルは designateSeconds で決まる）', () => {
    const t = { ...DEFAULT_TUNABLES, designateSeconds: 15 };
    const st = createInitialState(1, t);
    expect(buildHudModel(st, t).designating).toBe(false);
    const late = { ...st, time: t.roundSeconds - 1 };
    expect(buildHudModel(late, t).designating).toBe(true);
    const a = hudLayout(BASE);
    const b = hudLayout({ ...BASE, designating: true });
    expect(hintItems(b).map((i) => i.text)).toEqual(HUD_HINT.designate);
    expect(hintItems(a).map((i) => i.text)).toEqual(HUD_HINT.play);
    expect(b.filter((i) => i.kind === 'rect' && i.fill === 'ink').length).toBeLessThan(
      a.filter((i) => i.kind === 'rect' && i.fill === 'ink').length,
    );
    for (const it of b) expect(it.alpha).toBeUndefined();
  });
});

/** 外接矩形 [x1, x2, y1, y2]。字は全角 1em・数字 0.65em の見積もり（左揃えのみ使う行） */
function box(it) {
  if (it.kind === 'text') {
    const s = TYPE[it.font].size;
    const w = [...it.text].reduce((a, c) => a + (/[0-9%.]/.test(c) ? s * 0.65 : s), 0);
    const x1 = it.align === 'right' ? it.x - w : it.align === 'center' ? it.x - w / 2 : it.x;
    return [x1, x1 + w, it.y - s / 2, it.y + s / 2];
  }
  return [it.x - it.r, it.x + it.r, it.y - it.r, it.y + it.r];
}

describe('U-K11 上限値でも左の列の部品が重ならない', () => {
  it('stepLimit・itemGoal・点数・残り秒が最大でも、同じ行（y 差 8px 以内）の丸・菱形・字は交わらない', () => {
    const R = TUNABLE_RANGES;
    const m = {
      ...BASE,
      stepLimit: R.stepLimit.max,
      stepsLeft: 4,
      itemGoal: R.itemGoal.max,
      items: 3,
      points: 999999,
      secondsLeft: R.roundSeconds.max,
    };
    const parts = hudLayout(m)
      .filter(
        (it) =>
          (it.kind === 'circle' || it.kind === 'diamond' || (it.kind === 'text' && it.align !== 'center')) &&
          it.x < 200,
      )
      .filter((it) => it.y > HUD_ZONE.top + 64 && it.y < HUD_ZONE.top + 130)
      .map((it) => ({ y: it.y, b: box(it) }));
    let overlaps = 0;
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        const [a, c] = [parts[i], parts[j]];
        if (Math.abs(a.y - c.y) > 8) continue;
        if (a.b[0] < c.b[1] && c.b[0] < a.b[1]) overlaps++;
      }
    expect(parts.length).toBeGreaterThan(20);
    expect(overlaps).toBe(0);
  });
});
