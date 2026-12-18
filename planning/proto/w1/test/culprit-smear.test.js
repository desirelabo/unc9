// 犯人の跡の「踏まれて潰れたウンコ」（form 'smear'）の描画テスト。ブラウザなし。
// 描画の呼び出しは vi.fn で記録し、ctx と sprites（作り置き）は偽物にする。
import { describe, expect, it, vi } from 'vitest';
import { CAMERA, DEFAULT_TUNABLES } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';
import { GRAY } from '../src/render/shared/grays.js';
import * as item from '../src/render/items/item.js';
import * as smear from '../src/render/items/culprit-smear.js';
import * as sprites from '../src/render/sprites/sprites.js';
import { drawTrail } from '../src/render/items/culprit-trail-view.js';

vi.mock('../src/render/items/item.js', async (orig) => {
  const actual = await orig();
  return { ...actual, drawItem: vi.fn() }; // 結晶の絵は呼ばれたことだけを見る（ctx は使わない）
});
vi.mock('../src/render/items/culprit-smear.js', async (orig) => {
  const actual = await orig();
  return { ...actual, drawSmear: vi.fn(actual.drawSmear) };
});
vi.mock('../src/render/sprites/sprites.js', async (orig) => {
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

/** 床の跡を持つ状態（seed=1、直線コース）。跡の配列を入れる */
function stateWith(stamps, time = 0) {
  const base = createInitialState(1);
  return { ...base, time, trail: stamps };
}

/** 跡 1 つ（x・z・生成時刻と、形と左右） */
const stamp = (over) => ({ x: 0, z: 4, bornAt: 0, ...over });

/** 画面上の幅 [px] の潰れたウンコを、drawSmear に渡す view にする（幅 = 190 × scale × 0.4） */
const viewOfWidth = (px, side = -1) => ({
  s: { sx: 195, sy: 500, scale: px / (CAMERA.lateralScale * 0.4) },
  side,
  alpha: 1,
});

/** drawSmear を 1 回呼び、描かれた絵の種類名と大きさ・置き方（drawSprite の記録）を返す */
function spriteOf(view) {
  vi.clearAllMocks();
  smear.drawSmear(fakeCtx(), view);
  const [, sprite, at] = sprites.drawSprite.mock.calls[0];
  return { ...sprite, at };
}

/** 作り置きの描き方を 1 回実行し、記録された呼び出しを返す（near / far と L / R を選ぶ） */
function paintRecord(kind, size = 60) {
  const { ctx, calls } = recordingCtx();
  REGISTERED.get(kind).paint(ctx, size);
  return calls;
}

describe('形による描き分け（culprit-trail-view.js）', () => {
  it("(a) form 'smear' は drawSmear だけ、'poop'・省略は drawItem だけを呼ぶ", () => {
    for (const form of ['smear', 'poop', undefined]) {
      vi.clearAllMocks();
      drawTrail(fakeCtx(), stateWith([stamp({ form, side: -1 })]), DEFAULT_TUNABLES);
      if (form === 'smear') {
        expect(smear.drawSmear).toHaveBeenCalledTimes(1);
        expect(item.drawItem).not.toHaveBeenCalled();
      } else {
        expect(item.drawItem).toHaveBeenCalledTimes(1);
        expect(smear.drawSmear).not.toHaveBeenCalled();
      }
    }
  });
});

describe('潰れたウンコの絵（culprit-smear.js）', () => {
  it('(b) 画面上の幅 30px 以上は near（飛び散り・渦の名残つき）、29px 未満は far', () => {
    expect(spriteOf(viewOfWidth(29, -1)).kind).toBe('smear:far:L');
    expect(spriteOf(viewOfWidth(30, -1)).kind).toBe('smear:near:L');
    expect(spriteOf(viewOfWidth(29, 1)).kind).toBe('smear:far:R');
    expect(spriteOf(viewOfWidth(30, 1)).kind).toBe('smear:near:R');
  });

  it('(c) 奥ほど小さい（大きさも縦の縮みも、dz 3m のほうが小さい）', () => {
    const at = (dz) => ({ s: { sx: 195, sy: 500, scale: 1 / dz }, side: -1, alpha: 1 });
    const near = spriteOf(at(1.5));
    const far = spriteOf(at(3));
    expect(far.size).toBeLessThan(near.size);
    expect(near.size).toBeGreaterThan(0);

    // 縦の縮み（ctx.scale(1, squash) の第 2 引数）も奥のほうが小さい
    const squashOf = (dz) => {
      const ctx = fakeCtx();
      smear.drawSmear(ctx, at(dz));
      return ctx.scale.mock.calls.find((c) => c[0] === 1)[1];
    };
    expect(squashOf(3)).toBeLessThan(squashOf(1.5));
  });

  it('(d) side -1 と 1 で左右が鏡写し（模様を反転）。回転はしない', () => {
    for (const band of ['near', 'far']) {
      const flipOf = (tag) => paintRecord(`smear:${band}:${tag}`).find((c) => c[0] === 'scale');
      expect(flipOf('L')).toEqual(['scale', 1, 1]);
      expect(flipOf('R')).toEqual(['scale', -1, 1]);
    }
    for (const side of [-1, 1]) {
      const at = spriteOf({ s: { sx: 195, sy: 500, scale: 0.3 }, side, alpha: 1 }).at;
      expect(at.angle ?? 0).toBe(0);
    }
  });

  it('(e) 作り置きの種類名は 4 つだけ（near・far × L・R）', () => {
    const kinds = [...REGISTERED.keys()].filter((k) => k.startsWith('smear:'));
    expect(kinds.sort()).toEqual(['smear:far:L', 'smear:far:R', 'smear:near:L', 'smear:near:R']);
  });

  it('(f) 描く色はすべて白黒（r＝g＝b の灰色）', () => {
    const grey = /^#([0-9a-f]{2})\1\1$/i;
    for (const kind of ['smear:near:L', 'smear:near:R', 'smear:far:L', 'smear:far:R']) {
      const colors = paintRecord(kind).filter((c) => c[0] === 'fillStyle' || c[0] === 'strokeStyle');
      expect(colors.length).toBeGreaterThan(0);
      for (const [, value] of colors) expect(value).toMatch(grey);
    }
  });

  // 注：T94 の (g) は bezierCurveTo も禁じていたが、塊の輪郭に使うため（(i)）ここでは外した
  it('(g) 靴の形の描き方（roundRect・靴底の溝 fillRect）を使わない', () => {
    for (const kind of ['smear:near:L', 'smear:near:R', 'smear:far:L', 'smear:far:R']) {
      const names = paintRecord(kind).map((c) => c[0]);
      expect(names).not.toContain('roundRect');
      expect(names).not.toContain('fillRect');
    }
  });

  it('(h) とげ（細い三角形の筋）を描かない。moveTo のすぐ後に lineTo が続く組は 3 未満', () => {
    for (const kind of ['smear:near:L', 'smear:near:R', 'smear:far:L', 'smear:far:R']) {
      const names = paintRecord(kind).map((c) => c[0]);
      const spikes = names.filter((n, i) => n === 'moveTo' && names[i + 1] === 'lineTo');
      expect(spikes.length).toBeLessThan(3);
    }
  });

  it('(i) near では塊の輪郭に bezierCurveTo を使う（ぽってりした丸い輪郭）', () => {
    for (const kind of ['smear:near:L', 'smear:near:R']) {
      expect(paintRecord(kind).map((c) => c[0])).toContain('bezierCurveTo');
    }
  });

  it('(j) 描く色はどれも GRAY.black（#111111）より明るい（真っ黒に塗らない）', () => {
    const darkest = Number.parseInt(GRAY.black.slice(1, 3), 16);
    for (const kind of ['smear:near:L', 'smear:near:R', 'smear:far:L', 'smear:far:R']) {
      const colors = paintRecord(kind).filter((c) => c[0] === 'fillStyle' || c[0] === 'strokeStyle');
      for (const [, value] of colors) {
        expect(Number.parseInt(value.slice(1, 3), 16)).toBeGreaterThan(darkest);
      }
    }
  });
});
