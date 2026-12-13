// 犯人の跡の「ウンコを踏んだ足跡」（form 'print'）の描画テスト。ブラウザなし。
// 描画の呼び出しは vi.fn で記録し、ctx と sprites（作り置き）は偽物にする。
import { describe, expect, it, vi } from 'vitest';
import { CAMERA, DEFAULT_TUNABLES } from '../src/core/constants.js';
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

// 読み込み時に登録された絵（種類名 → 描き方）。後の clearAllMocks で消える前に取っておく
const REGISTERED = new Map(sprites.registerPainter.mock.calls);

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

/** 絵の描き方を読むための ctx。呼ばれたメソッドと引数（代入は [名前, 値]）を順に記録する */
function recordingCtx() {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, key) => (key === 'getTransform' ? () => ({ a: 1 }) : (...args) => calls.push([key, ...args])),
      set: (_, key, value) => {
        calls.push([key, value]);
        return true;
      },
    },
  );
  return { ctx, calls };
}

/** 床の物を 1 つ持つ状態（seed=1、直線コース）。form と side は引数で決める */
function stateWith(stamps, time = 0) {
  const base = createInitialState(1);
  return { ...base, time, trail: stamps };
}

/** 跡 1 つ（x・z・生成時刻と、形と左右） */
const stamp = (over) => ({ x: 0, z: 4, bornAt: 0, ...over });

/** 画面上の幅 [px] の足跡を、drawPrint に渡す view にする（幅 = 190 × scale × 0.28） */
const viewOfWidth = (px, side = -1) => ({
  s: { sx: 195, sy: 500, scale: px / (CAMERA.lateralScale * 0.28) },
  side,
  alpha: 1,
});

/** drawPrint に渡した view の、最初の呼び出し */
const lastView = () => print.drawPrint.mock.calls.at(-1)[1];

/** drawPrint を 1 回呼び、描かれた絵の種類名と大きさ（drawSprite の記録）を返す */
function spriteOf(view) {
  vi.clearAllMocks();
  print.drawPrint(fakeCtx(), view);
  const [, sprite, at] = sprites.drawSprite.mock.calls[0];
  return { ...sprite, at };
}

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
  it("(a) 幅 30px 以上は 'print:near:*'（渦）、29px 未満は 'print:far:*'（点）", () => {
    expect(spriteOf(viewOfWidth(29, -1)).kind).toBe('print:far:L');
    expect(spriteOf(viewOfWidth(30, -1)).kind).toBe('print:near:L');
    expect(spriteOf(viewOfWidth(29, 1)).kind).toBe('print:far:R');
    expect(spriteOf(viewOfWidth(30, 1)).kind).toBe('print:near:R');
  });

  it('(b) 作り置きの種類名は 4 つだけ（near・far × L・R）', () => {
    const kinds = [...REGISTERED.keys()].filter((k) => k.startsWith('print:'));
    expect(kinds.sort()).toEqual(['print:far:L', 'print:far:R', 'print:near:L', 'print:near:R']);
  });

  it('(c) side -1 と 1 で、向き（回転）の符号が逆。模様は左右で反転する', () => {
    const angleOf = (side) => spriteOf({ s: { sx: 195, sy: 500, scale: 0.3 }, side, alpha: 1 }).at.angle;
    const left = angleOf(-1);
    const right = angleOf(1);
    expect(Math.abs(left)).toBeGreaterThan(0);
    expect(Math.sign(left)).toBe(-Math.sign(right));
    expect(Math.abs((left * 180) / Math.PI)).toBeCloseTo(8, 5);

    // 模様の反転：左足の絵は scale(1,1)、右足の絵は scale(-1,1)（左右の模様が鏡写しになる）
    for (const band of ['near', 'far']) {
      const flipOf = (tag) => {
        const { ctx, calls } = recordingCtx();
        REGISTERED.get(`print:${band}:${tag}`).paint(ctx, 60);
        return calls.find((c) => c[0] === 'scale');
      };
      expect(flipOf('L')).toEqual(['scale', 1, 1]);
      expect(flipOf('R')).toEqual(['scale', -1, 1]);
    }
  });

  it('(d) 奥ほど小さい（dz 3m の大きさ < dz 1.5m の大きさ）', () => {
    const size = (dz) => spriteOf({ s: { sx: 195, sy: 500, scale: 1 / dz }, side: -1, alpha: 1 }).size;
    expect(size(3)).toBeLessThan(size(1.5));
    expect(size(1.5)).toBeGreaterThan(0);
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
