// 床の物（item.js）の性質を確認する：4 種×本物／偽物 が描けること、画面上の大きさから 3 段階が決まること、遠景は本物と偽物が同じに描かれること、近距離の偽物だけ窓が増えること
import { describe, expect, it } from 'vitest';
import { ITEM_KINDS } from '../src/core/constants.js';
import { createSpriteCache } from '../src/render/sprites.js';
import { itemSpriteKind, stageOf, STAGES } from '../src/render/item.js';

/** 呼ばれた描画命令（名前と引数）を記録する偽の 2D 文脈。OffscreenCanvas が無い実行環境でも動く */
function recorder() {
  const calls = [];
  const ctx = new Proxy(
    { filter: 'none' },
    {
      get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, ...args.map(String)])),
      set: (t, k, v) => {
        t[k] = v;
        calls.push(['set', k, String(v)]);
        return true;
      },
    },
  );
  return { calls, ctx };
}

/** 1 つの絵を作ったときの描画命令の列を返す（キャッシュは毎回新しく作る） */
function paintLog(name, size = 20, blur = 0) {
  const rec = recorder();
  const cache = createSpriteCache(() => ({ width: 1, height: 1, getContext: () => rec.ctx }));
  cache.get(name, size, blur);
  return rec.calls;
}

describe('item.js の段階（画面上の大きさから遠景・中距離・近距離を決める）', () => {
  it('大きいほど近距離、小さいほど遠景になる（48px 以上は近距離、16〜47px は中距離、15px 以下は遠景）', () => {
    expect([60, 48].map(stageOf)).toEqual(['near', 'near']);
    expect([47, 16].map(stageOf)).toEqual(['mid', 'mid']);
    expect([15, 5].map(stageOf)).toEqual(['far', 'far']);
  });

  it('段階は 3 つだけで、大きさが増えるとき far → mid → near の順に変わる', () => {
    expect(STAGES).toEqual(['far', 'mid', 'near']);
    const order = [4, 15, 16, 30, 47, 48, 80].map((s) => STAGES.indexOf(stageOf(s)));
    expect(order.every((v, i) => i === 0 || v >= order[i - 1])).toBe(true);
  });
});

describe('item.js の絵（4 種×本物／偽物×3 段階）', () => {
  it('4 種×本物／偽物×3 段階のすべての絵が描け、描画命令が出る（エラーにならない）', () => {
    for (const kind of ITEM_KINDS) {
      for (const fake of [false, true]) {
        for (const stage of STAGES) {
          const calls = paintLog(itemSpriteKind(kind, fake, stage), 26, 0);
          expect(calls.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('絵の名前は 4×2×3 = 24 通りすべて違う', () => {
    const names = new Set();
    for (const kind of ITEM_KINDS) {
      for (const fake of [false, true]) {
        for (const stage of STAGES) names.add(itemSpriteKind(kind, fake, stage));
      }
    }
    expect(names.size).toBe(24);
  });

  it('遠景は本物と偽物で描き方が同じ（シルエットと明暗だけ）', () => {
    for (const kind of ITEM_KINDS) {
      const real = paintLog(itemSpriteKind(kind, false, 'far'), 26, 0);
      const fake = paintLog(itemSpriteKind(kind, true, 'far'), 26, 0);
      expect(fake).toEqual(real);
    }
  });

  it('近距離は本物と偽物で描き方が違う（偽物は見分けの窓、本物は欠け）', () => {
    for (const kind of ITEM_KINDS) {
      const real = paintLog(itemSpriteKind(kind, false, 'near'), 26, 0);
      const fake = paintLog(itemSpriteKind(kind, true, 'near'), 26, 0);
      expect(fake).not.toEqual(real);
    }
  });

  it('近距離の偽物は、中距離の偽物より多くの描画命令（窓）を持つ', () => {
    for (const kind of ITEM_KINDS) {
      const mid = paintLog(itemSpriteKind(kind, true, 'mid'), 26, 0);
      const near = paintLog(itemSpriteKind(kind, true, 'near'), 26, 0);
      expect(near.length).toBeGreaterThan(mid.length);
    }
  });
});
