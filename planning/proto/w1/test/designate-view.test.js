// 指名モードの描画：確定ボタンのラベル・枠の二重線・静の文字色のコントラスト
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, PERSON_BODY } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { paintHalfWidth } from '../src/core/visibility.js';
import { designateLayout } from '../src/render/designate/designate-view.js';
import { projectOnCourse } from '../src/render/people/people.js';
import { sizeScaleOf } from '../src/render/people/person-variant.js';
import { UI_COLOR } from '../src/render/ui/ui-tokens.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 90, designateSeconds: 30, stepLimit: 3, crowdCount: 6 };
const withPick = (pick) => {
  const s = startRound(3, T);
  return { ...s, time: 65, player: { ...s.player, pick } };
};
/** 相対輝度（WCAG） */
const lum = (hex) => {
  const ch = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('指名モードの描画', () => {
  it('確定ボタンのラベルは「この人で確定」', () => {
    const items = designateLayout(withPick(1), T);
    expect(items.some((i) => i.kind === 'text' && i.text === 'この人で確定')).toBe(true);
  });

  it('指名した人の枠は、黒の太線と白の細線の 2 本', () => {
    const frames = designateLayout(withPick(1), T).filter((i) => i.kind === 'rect' && i.stroke && !i.fill);
    const bold = frames.filter((i) => i.stroke === 'ink' && i.line === 'bold' && i.h > 60);
    const thin = frames.filter((i) => i.stroke === 'paper' && i.line === 'thin' && i.h > 60); // ボタンの内側の細線（h 52）は除く
    expect(bold).toHaveLength(1);
    expect(thin).toHaveLength(1);
  });

  it('3 つのボタン（取り消す・指名済みの確定・未指名の確定）は見た目が違い、未指名は disabled の細枠・mute の字', () => {
    const look = (s) => {
      const items = designateLayout(s, T).filter((i) => i.y >= 569 && i.y <= 621);
      const r = items.find((i) => i.kind === 'rect');
      const t = items.find((i) => i.kind === 'text');
      return { fill: r.fill, stroke: r.stroke, line: r.line, color: t.color, h: r.h };
    };
    const base = withPick(1);
    const cancel = look({ ...base, time: 70, player: { ...base.player, locked: true, lockedAt: 70 } });
    const ready = look(base);
    const idle = look(withPick(-1));
    expect(cancel).toMatchObject({ fill: 'paper', stroke: 'ink', line: 'bold', color: 'ink' });
    expect(ready).toMatchObject({ fill: 'ink', color: 'paper' });
    expect(idle).toMatchObject({ fill: 'paper', stroke: 'mute', line: 'thin', color: 'mute' });
    for (const v of [cancel, ready, idle]) expect(v.h).toBeGreaterThanOrEqual(48);
  });

  it('静の文字色は、操作域の地・結果画面の地の上でコントラスト比 4.5 以上', () => {
    expect(contrast(UI_COLOR.mute, UI_COLOR.plate)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(UI_COLOR.mute, UI_COLOR.paper)).toBeGreaterThanOrEqual(4.5);
  });

  it('確定後の猶予の間は「取り消す（あと N 秒）」のボタンが出て、過ぎると消える', () => {
    const base = withPick(1);
    const locked = { ...base, time: 70, player: { ...base.player, locked: true, lockedAt: 70 } };
    const texts = (s) => designateLayout(s, T).flatMap((i) => (i.kind === 'text' ? [i.text] : []));
    expect(texts({ ...locked, time: 72.2 })).toContain('取り消す（あと 3 秒）');
    expect(texts({ ...locked, time: 72.2 })).not.toContain('この人で確定');
    expect(texts({ ...locked, time: 75.1 }).some((t) => t.startsWith('取り消す'))).toBe(false);
  });

  it('指名の枠は人の見た目の大きさ（遠近 × 小・中・大の倍率）に合う', () => {
    const s0 = startRound(3, T);
    const sizes = new Set();
    for (const p of s0.people) {
      const st = { ...s0, time: 65, player: { ...s0.player, pick: p.id } };
      const bold = designateLayout(st, T).find((i) => i.kind === 'rect' && i.stroke === 'ink' && i.h > 60);
      const it = projectOnCourse(st, p.z, p.x);
      if (!bold || !it) continue; // 画面外の人
      const z = sizeScaleOf(st.seed, p.id);
      sizes.add(z);
      expect(bold.h).toBeCloseTo(PERSON_BODY.height * it.s.scale * z + 12, 6);
      expect(bold.w).toBeCloseTo(2 * (paintHalfWidth(it.s.scale, z) + 6), 6); // 絵の外形（矩形＋PAINT_PAD）から引く（U-P6）
    }
    expect(sizes.size).toBeGreaterThan(1); // 複数の大きさで確かめた
  });
});
