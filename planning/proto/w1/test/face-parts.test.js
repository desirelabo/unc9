// 顔の描画リスト（render/face/face-parts.js）：全表情が描ける・座標が有限・progress の範囲外が安全・白黒のトークンだけ・点滅しない。
import { describe, expect, it } from 'vitest';
import { EXPRESSIONS, faceOf } from '../src/core/face.js';
import { faceItems } from '../src/render/face/face-parts.js';
import { ALPHA, LINE, UI_COLOR } from '../src/render/ui/ui-tokens.js';

const BOX = { x: 20, y: 30, w: 150, h: 180 };
const NUMS = ['x', 'y', 'w', 'h', 'r', 'x1', 'y1', 'x2', 'y2'];

/** 1 項目の数値がすべて有限か */
const finite = (it) => NUMS.every((k) => it[k] === undefined || Number.isFinite(it[k]));
/** 項目の中身の要約（完成形かどうかの比較用） */
const sig = (items) => JSON.stringify(items);

describe('faceItems', () => {
  it('5 表情すべて、いくつかの顔で描け、項目が出て座標が有限', () => {
    for (const ex of EXPRESSIONS) {
      for (const id of [0, 3, 21, 58, 400]) {
        const items = faceItems(faceOf(1, id), ex, BOX, 1);
        expect(items.length, `${ex} ${id}`).toBeGreaterThan(40);
        expect(items.every(finite), `${ex} ${id}`).toBe(true);
      }
    }
  });

  it('白黒のトークンだけ（色・線・透明度の名前が UI_COLOR・LINE・ALPHA にある）。図形は rect・circle・line だけ', () => {
    const all = EXPRESSIONS.flatMap((ex) => faceItems(faceOf(2, 5), ex, BOX, 0.6));
    for (const it of all) {
      expect(['rect', 'circle', 'line']).toContain(it.kind);
      for (const c of [it.fill, it.stroke, it.color]) if (c) expect(UI_COLOR).toHaveProperty(c);
      if (it.line) expect(LINE).toHaveProperty(it.line);
      if (it.alpha) expect(ALPHA).toHaveProperty(it.alpha);
    }
  });

  it('progress 0 は輪郭だけ（パーツ無し）。1 で完成し、途中は輪郭より項目が多い', () => {
    const f = faceOf(1, 7);
    const counts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => faceItems(f, 'worry', BOX, p).length);
    for (const c of counts.slice(2)) expect(c).toBeGreaterThan(counts[0]);
    expect(counts[0]).toBeLessThan(counts[5] / 2);
    expect(faceItems(f, 'worry', BOX, 0).every((it) => it.kind === 'rect' || it.kind === 'line')).toBe(true);
  });

  it('progress の範囲外・NaN・Infinity は安全（0 か 1 と同じ）', () => {
    const f = faceOf(1, 7);
    const at = (p) => sig(faceItems(f, 'smirk', BOX, p));
    expect(at(-5)).toBe(at(0));
    expect(at(Number.NaN)).toBe(at(0));
    expect(at(-Infinity)).toBe(at(0));
    expect(at(9)).toBe(at(1));
    expect(at(Infinity)).toBe(at(0));
  });

  it('枠が不正（0・負・NaN）でも例外にならず、座標は有限', () => {
    const f = faceOf(1, 7);
    expect(faceItems(f, 'sad', { x: 0, y: 0, w: 0, h: 50 }, 1)).toEqual([]);
    expect(faceItems(f, 'sad', { x: 0, y: 0, w: -4, h: -4 }, 1)).toEqual([]);
    expect(faceItems(f, 'sad', { x: Number.NaN, y: 1, w: 40, h: 40 }, 1).every(finite)).toBe(true);
    expect(faceItems(f, /** @type {any} */ ('nope'), BOX, 1)).toEqual(faceItems(f, 'neutral', BOX, 1));
  });

  it('決定論：同じ入力なら同じ描画リスト。枠を動かすと全体が平行移動するだけ', () => {
    const f = faceOf(3, 12);
    expect(sig(faceItems(f, 'sad', BOX, 0.7))).toBe(sig(faceItems(f, 'sad', BOX, 0.7)));
    const a = faceItems(f, 'sad', BOX, 1);
    const b = faceItems(f, 'sad', { ...BOX, x: BOX.x + 100 }, 1);
    expect(b).toHaveLength(a.length);
  });

  it('表情で見た目が変わる（5 表情の描画リストがすべて違う）', () => {
    const f = faceOf(1, 9);
    expect(new Set(EXPRESSIONS.map((e) => sig(faceItems(f, e, BOX, 1)))).size).toBe(5);
  });

  it('画面が点滅しない：progress を細かく進めても透明度の項目は half だけで、全面を覆う四角は出ない', () => {
    const f = faceOf(1, 9);
    for (let p = 0; p <= 1; p += 0.05) {
      for (const it of faceItems(f, 'surprise', BOX, p)) {
        if (it.alpha) expect(it.alpha).toBe('half');
        if (it.kind === 'rect') expect(it.w * it.h).toBeLessThan(BOX.w * BOX.h);
      }
    }
  });

  it('顔は枠の近くに収まる（完成形の座標が枠から 1 枠ぶん以上はみ出さない）', () => {
    for (let id = 0; id < 60; id++) {
      for (const it of faceItems(faceOf(1, id), 'surprise', BOX, 1)) {
        const x = it.x ?? it.x1;
        const y = it.y ?? it.y1;
        expect(x).toBeGreaterThan(BOX.x - BOX.w);
        expect(x).toBeLessThan(BOX.x + BOX.w * 2);
        expect(y).toBeGreaterThan(BOX.y - BOX.h);
        expect(y).toBeLessThan(BOX.y + BOX.h * 2);
      }
    }
  });
});
