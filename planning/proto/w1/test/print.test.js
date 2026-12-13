// 犯人の跡の「ウンコを踏んだ足跡」（form 'print'）の描画テスト。ブラウザなし。
// 描画の呼び出しは vi.fn で記録し、ctx と sprites（作り置き）は偽物にする。
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';
import * as item from '../src/render/item.js';
import * as print from '../src/render/print.js';
import * as sprites from '../src/render/sprites.js';
import { drawTrail } from '../src/render/trail.js';

vi.mock('../src/render/item.js', async (orig) => {
  const actual = await orig();
  return { ...actual, drawItem: vi.fn() }; // 結晶の絵は呼ばれたことだけを見る（ctx は使わない）
});
vi.mock('../src/render/print.js', async (orig) => {
  const actual = await orig();
  return { ...actual, drawPrint: vi.fn(actual.drawPrint) };
});
vi.mock('../src/render/sprites.js', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    registerPainter: vi.fn(actual.registerPainter),
    drawSprite: vi.fn(),
    setSpriteDpr: vi.fn(),
  };
});

// 読み込み時に登録された絵の種類（後の clearAllMocks で消える前に取っておく）
const REGISTERED_KINDS = sprites.registerPainter.mock.calls.map((c) => c[0]);

/** 記録用の偽の ctx（使うメソッドだけ持つ） */
function fakeCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    getTransform: () => ({ a: 1 }),
  };
}

/** 床の物を 1 つ持つ状態（seed=1、直線コース）。form と side は引数で決める */
function stateWith(stamps, time = 0) {
  const base = createInitialState(1);
  return { ...base, time, trail: stamps };
}

/** 跡 1 つ（x・z・生成時刻と、形と左右） */
const stamp = (over) => ({ x: 0, z: 4, bornAt: 0, ...over });

/** drawPrint に渡した view の、最初の呼び出し */
const lastView = () => print.drawPrint.mock.calls.at(-1)[1];

describe('形による描き分け（trail.js）', () => {
  it("(a) form 'print' は drawPrint だけ、'poop'・省略は drawItem だけを呼ぶ", () => {
    for (const form of ['print', 'poop', undefined]) {
      vi.clearAllMocks();
      drawTrail(fakeCtx(), stateWith([stamp({ form, side: -1 })]), DEFAULT_TUNABLES);
      if (form === 'print') {
        expect(print.drawPrint).toHaveBeenCalledTimes(1);
        expect(item.drawItem).not.toHaveBeenCalled();
      } else {
        expect(item.drawItem).toHaveBeenCalledTimes(1);
        expect(print.drawPrint).not.toHaveBeenCalled();
      }
    }
  });
});

describe('足跡の絵（print.js）', () => {
  it('(b) 奥ほど小さい（dz 3m の大きさ < dz 1.5m の大きさ）', () => {
    const size = (dz) => {
      vi.clearAllMocks();
      print.drawPrint(fakeCtx(), { s: { sx: 195, sy: 500, scale: 1 / dz }, side: -1, alpha: 1 });
      return sprites.drawSprite.mock.calls[0][1].size;
    };
    expect(size(3)).toBeLessThan(size(1.5));
    expect(size(1.5)).toBeGreaterThan(0);
  });

  it('(c) side -1 と 1 で、向き（回転）の符号が逆', () => {
    const angleOf = (side) => {
      vi.clearAllMocks();
      print.drawPrint(fakeCtx(), { s: { sx: 195, sy: 500, scale: 0.3 }, side, alpha: 1 });
      return sprites.drawSprite.mock.calls[0][2].angle;
    };
    const left = angleOf(-1);
    const right = angleOf(1);
    expect(Math.abs(left)).toBeGreaterThan(0);
    expect(Math.sign(left)).toBe(-Math.sign(right));
    expect(Math.abs((left * 180) / Math.PI)).toBeCloseTo(8, 5);
  });

  it("(d) 作り置きの種類名は 'print:L'・'print:R' の 2 つだけ", () => {
    const kinds = new Set(REGISTERED_KINDS.filter((k) => k.startsWith('print')));
    expect([...kinds].sort()).toEqual(['print:L', 'print:R']);
    vi.clearAllMocks();
    print.drawPrint(fakeCtx(), { s: { sx: 195, sy: 500, scale: 0.3 }, side: 1, alpha: 1 });
    expect(sprites.drawSprite.mock.calls[0][1].kind).toBe('print:R');
    expect(sprites.drawSprite.mock.calls[0][1].blur).toBe(0);
  });

  it('(e) alpha は古い跡ほど下がる（生成から時間がたつほど薄い）', () => {
    const alphaAt = (time) => {
      vi.clearAllMocks();
      drawTrail(fakeCtx(), stateWith([stamp({ form: 'print', side: 1, bornAt: 0 })], time), DEFAULT_TUNABLES);
      return lastView().alpha;
    };
    const young = alphaAt(0.5);
    const old = alphaAt(10);
    expect(young).toBeGreaterThan(old);
    expect(old).toBeGreaterThan(0);
  });
});
