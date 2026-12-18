// 通路の右の壁のポスター（わけのわからない内容）の性質を確認する。
// 紙は実際の Canvas ではなく、呼んだ描画命令を記録するだけの代わりの ctx と canvas に描かせる（Node で動かすため）。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, deepFreeze } from '../src/core/state.js';
import { signItems } from '../src/render/world/wall-signs.js';
import { posterItems, posterKindAt } from '../src/render/world/wall-posters.js';
import { wallItems } from '../src/render/world/walls.js';

/** 全体が通路（両側が壁）の直線 */
const CORRIDOR_ONLY = { segments: [{ kind: 'straight', length: 100, zone: 'corridor' }] };
/** ホーム（20m）の後に通路（60m）が続く直線 */
const PLATFORM_THEN_CORRIDOR = {
  segments: [
    { kind: 'straight', length: 20, zone: 'platform' },
    { kind: 'straight', length: 60, zone: 'corridor' },
  ],
};

/** 直線のとき、ポスターの dz と中心の弧長 s の関係（dz = s − 0.95 − 目の位置 + 0.01 から、s = dz + 目の位置 + 0.94） */
const POSTER_S_OFFSET = 0.94;
/** 星の板の dz と中心の弧長の関係（s = dz + 目の位置 + 1.09） */
const SIGN_S_OFFSET = 1.09;
/** 紙の半分の幅 [m] */
const HALF_PAPER = 0.45;

/** 記録だけする描画の代わり。どのメソッドも呼べ、呼ばれた名前と引数を calls に残す */
function fakeContext() {
  const calls = [];
  const target = { measureText: (t) => ({ width: [...t].length * 10 }) };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, args])),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  });
  return { ctx, calls };
}

/** 紙の絵を描く offscreen canvas の代わり（getContext で上の記録用 ctx を返す） */
function fakeCanvas() {
  const { ctx } = fakeContext();
  return { width: 0, height: 0, getContext: () => ctx };
}

/** document.createElement を、fakeCanvas を返す関数に差し替える。呼ばれた回数を見られるよう vi.fn にする */
function stubDocument() {
  const createElement = vi.fn(() => fakeCanvas());
  vi.stubGlobal('document', { createElement });
  return { createElement };
}

/** 目の位置 z（直線）の状態。seed は 1 */
function stateAt(course, z) {
  const base = createInitialState(1, undefined, course);
  return { ...base, player: { ...base.player, z } };
}

/** 直線のとき、項目の dz から板の中心の弧長 s を求める */
function centersOf(items, z, offset) {
  return items.map((it) => it.dz + z + offset).sort((a, b) => a - b);
}

/** 弧長の上での、中心どうしの距離（15m の周期で考える） */
function cyclicGap(a, b) {
  const d = Math.abs(a - b) % 15;
  return Math.min(d, 15 - d);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('posterKindAt（ポスターの種類）', () => {
  it('seed と番号で決まり、同じ入力なら同じ種類を返す', () => {
    for (let n = 0; n < 40; n++) {
      expect(posterKindAt(1, n)).toBe(posterKindAt(1, n));
      expect(['A', 'C']).toContain(posterKindAt(1, n));
    }
  });

  it('40 枚のうち C（読めそうで読めない文字）が A（標語）より多い', () => {
    const kinds = Array.from({ length: 40 }, (_, n) => posterKindAt(1, n));
    const c = kinds.filter((k) => k === 'C').length;
    const a = kinds.filter((k) => k === 'A').length;
    expect(c).toBeGreaterThan(a);
  });

  it('隣の seed では並びが変わる', () => {
    const one = Array.from({ length: 40 }, (_, n) => posterKindAt(1, n));
    const two = Array.from({ length: 40 }, (_, n) => posterKindAt(2, n));
    expect(one).not.toEqual(two);
  });
});

describe('posterItems の位置（右の壁・ホームと通路・目の前 2〜30m）', () => {
  it('中心は s ≡ 3・11（mod 15）の位置で、目の前 2〜30m に入るものだけ出る', () => {
    const z = 0.5;
    const items = posterItems(stateAt(CORRIDOR_ONLY, z));
    const centers = centersOf(items, z, POSTER_S_OFFSET);
    // 目の前 2〜30m（中心の dz）に入るのは 3・11・18・26（33 は 32.5m で遠すぎる）
    expect(centers.length).toBe(4);
    [3, 11, 18, 26].forEach((s, i) => expect(centers[i]).toBeCloseTo(s, 6));
    for (const it of items) {
      const s = it.dz + z + POSTER_S_OFFSET;
      const phase = ((s % 15) + 15) % 15;
      expect(Math.min(Math.abs(phase - 3), Math.abs(phase - 11))).toBeLessThan(1e-6);
    }
  });

  it('ホーム（platform）と通路（corridor）の両方に出る（紙の両端が同じ区間にあるものだけ）', () => {
    const z = 0.5;
    const centers = centersOf(posterItems(stateAt(PLATFORM_THEN_CORRIDOR, z)), z, POSTER_S_OFFSET);
    // 3・11・18 はホーム（18 は紙の端まで 17.55〜18.45m でホーム内）、26 は通路（25.55〜26.45m）。33 は 32.5m で遠すぎる
    expect(centers.length).toBe(4);
    [3, 11, 18, 26].forEach((s, i) => expect(centers[i]).toBeCloseTo(s, 6));
  });
});

describe('紙の作り置き（同じ種類・字形は一度だけ描く）', () => {
  it('同じ種類と字形の紙は、呼ぶたびに作り直さない（canvas は 300×450 で 1 回だけ作る）', async () => {
    vi.resetModules();
    const fresh = await import('../src/render/world/wall-posters.js');
    const make = vi.fn(() => fakeCanvas());
    const first = fresh.paperFor('C', 1, make);
    const again = fresh.paperFor('C', 1, make);
    expect(again).toBe(first);
    expect(make).toHaveBeenCalledTimes(1);
    expect(first.width).toBe(300);
    expect(first.height).toBe(450);
  });

  it('同じ状態でポスターを 2 回描いても、紙の canvas は増えない', async () => {
    vi.resetModules();
    const fresh = await import('../src/render/world/wall-posters.js');
    const { createElement } = stubDocument();
    const state = stateAt(CORRIDOR_ONLY, 0.5);
    const drawAll = () => fresh.posterItems(state).forEach((it) => it.draw(fakeContext().ctx));
    drawAll();
    const afterFirst = createElement.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);
    drawAll();
    expect(createElement.mock.calls.length).toBe(afterFirst);
  });
});

describe('描く順番と板（wall-signs）との位置', () => {
  it('星の板（s ≡ 7）とは位置が重ならない（紙の半分と板の半分の和より離れている）', () => {
    const z = 0.5;
    const state = stateAt(CORRIDOR_ONLY, z);
    const posters = centersOf(posterItems(state), z, POSTER_S_OFFSET);
    const signs = centersOf(signItems(state), z, SIGN_S_OFFSET);
    expect(posters.length).toBeGreaterThan(0);
    expect(signs.length).toBeGreaterThan(0);
    for (const p of posters) {
      for (const b of signs) expect(cyclicGap(p, b)).toBeGreaterThanOrEqual(HALF_PAPER + 0.6);
    }
  });

  it('紙の dz は、紙と重なる壁の帯より小さい（帯の後に描かれる）', () => {
    const z = 0.5;
    const state = stateAt(CORRIDOR_ONLY, z);
    const bands = wallItems(state);
    let checked = 0;
    for (const poster of posterItems(state)) {
      const sL = poster.dz + z + POSTER_S_OFFSET - HALF_PAPER;
      const sR = sL + 2 * HALF_PAPER;
      for (const band of bands) {
        const s0 = band.dz + z;
        if (s0 < sR && s0 + 0.5 > sL) {
          expect(poster.dz).toBeLessThan(band.dz);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('凍結された状態', () => {
  it('状態を凍結しても、項目の作成と描画で例外が出ない', () => {
    stubDocument();
    const state = deepFreeze(stateAt(CORRIDOR_ONLY, 0.5));
    const items = posterItems(state);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      const { ctx, calls } = fakeContext();
      expect(() => it.draw(ctx)).not.toThrow();
      expect(calls.some(([name]) => name === 'drawImage')).toBe(true);
    }
  });
});
