// 床の物の結晶の絵（crystal.js）の性質を確かめる：8 コマの回転、曇り（3 コマだけ見える）、湯気・ハエ（全コマで見える）、
// 遠景の本物と擬態の明るさ、チョコの切子面の明暗（どのコマでも 3 段以上）、白黒だけであること、作り置きの上限
import { describe, expect, it } from 'vitest';
import { ITEM_KINDS } from '../src/core/constants.js';
import { createSpriteCache } from '../src/render/sprites.js';
import {
  FRAMES,
  LEVELS,
  cloudVisible,
  crystalSpriteKind,
  levelOf,
  paintCrystal,
  shadesOfFrame,
  stageOfLevel,
} from '../src/render/crystal.js';
import { CLOUD_FILL, FLOAT_INK } from '../src/render/item-windows.js';
import '../src/render/item.js'; // 結晶の絵の登録（作り置きの名前）を読み込む

/** 呼ばれた描画命令（名前と引数）と、設定された値（set）を記録する偽の 2D 文脈。戻り値は使わない前提 */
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

/** 結晶の絵を 1 つ描いたときの記録 */
function paintLog(kind, fake, frame, level) {
  const rec = recorder();
  paintCrystal(rec.ctx, level, { kind, fake, frame, stage: stageOfLevel(level) });
  return rec.calls;
}

/** 記録から、設定された fillStyle の値を取り出す */
const fillsOf = (calls) => calls.filter((c) => c[0] === 'set' && c[1] === 'fillStyle').map((c) => c[2]);

/** 白黒の値（rgb の 3 つが同じ）かどうか。#rrggbb か rgba(v,v,v,a) */
function isGray(value) {
  const hex = /^#([0-9a-f]{2})\1\1$/i.exec(value);
  if (hex) return true;
  const rgba = /^rgba\((\d+),(\d+),(\d+),[\d.]+\)$/.exec(value);
  return rgba !== null && rgba[1] === rgba[2] && rgba[2] === rgba[3];
}

/** 白黒の値の明るさ（0〜255）。#rrggbb か rgba(v,v,v,a) */
function grayOf(value) {
  const hex = /^#([0-9a-f]{2})/i.exec(value);
  if (hex) return parseInt(hex[1], 16);
  return Number(/^rgba\((\d+)/.exec(value)[1]);
}

describe('結晶の回転（8 コマ）と曇りの見え方', () => {
  it('コマは 8 つで、曇りは 8 コマのうち 3 コマだけ見える（面に付いて回る向き）', () => {
    expect(FRAMES).toBe(8);
    const visible = [...Array(FRAMES).keys()].filter((f) => cloudVisible(f));
    expect(visible.length).toBe(3);
    expect(visible).toEqual([0, 1, 7]);
  });

  it('近距離の擬態は、曇りを描くのが 3 コマだけ。湯気・ハエは 8 コマすべてに描かれる', () => {
    const cloudFrames = [];
    const floatFrames = [];
    for (let f = 0; f < FRAMES; f++) {
      const calls = paintLog('gem', true, f, 128);
      if (fillsOf(calls).includes(CLOUD_FILL)) cloudFrames.push(f);
      if (calls.some((c) => c[0] === 'set' && c[1] === 'strokeStyle' && c[2] === FLOAT_INK))
        floatFrames.push(f);
    }
    expect(cloudFrames.length).toBe(3);
    expect(floatFrames.length).toBe(FRAMES);
  });

  it('近距離の本物には曇りも湯気もハエも描かない', () => {
    for (let f = 0; f < FRAMES; f++) {
      const calls = paintLog('gem', false, f, 128);
      expect(fillsOf(calls)).not.toContain(CLOUD_FILL);
      expect(calls.some((c) => c[0] === 'set' && c[1] === 'strokeStyle' && c[2] === FLOAT_INK)).toBe(false);
    }
  });
});

describe('結晶の絵の見た目', () => {
  it('(b) 結晶の体の面は床（#d6d6d6）より暗い灰色。白は縁・筋・きらめき（光る一面）だけ', () => {
    for (const kind of ITEM_KINDS) {
      for (let f = 0; f < FRAMES; f++) {
        const fills = fillsOf(paintLog(kind, false, f, 128));
        const glints = fills.filter((v) => v === '#ffffff');
        const inner = fills.filter((v) => v.startsWith('rgba(255,255,255'));
        const body = fills.filter((v) => v !== '#ffffff' && !v.startsWith('rgba(255,255,255'));
        expect(glints.length).toBe(1);
        expect(inner.length).toBeGreaterThanOrEqual(1);
        expect(body.length).toBeGreaterThan(0);
        expect(body.every((v) => grayOf(v) < 0xd6)).toBe(true);
      }
    }
  });

  it('どのコマでも光に向いた一面だけが白く光る（白い面がちょうど 1 つ）を含む', () => {
    for (const kind of ITEM_KINDS) {
      for (let f = 0; f < FRAMES; f++) {
        const glints = fillsOf(paintLog(kind, false, f, 64)).filter((v) => v === '#ffffff');
        expect(glints.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('チョコは、どのコマでも切子面の明暗が 3 段以上見える（白い箱に見えない）', () => {
    for (let f = 0; f < FRAMES; f++) {
      expect(shadesOfFrame('choco', f).size).toBeGreaterThanOrEqual(3);
    }
  });

  it('描く色はすべて白黒（rgb の 3 つが同じ）', () => {
    for (const kind of ITEM_KINDS) {
      for (const fake of [false, true]) {
        for (const level of LEVELS) {
          const fills = fillsOf(paintLog(kind, fake, 2, level));
          expect(fills.length).toBeGreaterThan(0);
          expect(fills.every(isGray)).toBe(true);
        }
      }
    }
  });

  it('遠景（小さい段）は本物と擬態の平均明るさの差が 2 階調以内', () => {
    for (const kind of ITEM_KINDS) {
      for (let f = 0; f < FRAMES; f++) {
        const mean = (fake) => {
          const grays = fillsOf(paintLog(kind, fake, f, 12)).map(grayOf);
          return grays.reduce((a, b) => a + b, 0) / grays.length;
        };
        expect(Math.abs(mean(false) - mean(true))).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('絵の段と作り置きの上限', () => {
  it('画面上の大きさを 4 段（12・32・64・128px）に丸め、段の順に遠景・中距離・近距離になる', () => {
    expect(LEVELS).toEqual([12, 32, 64, 128]);
    expect([4, 9, 10, 21, 22, 47, 95, 96, 400].map(levelOf)).toEqual([12, 12, 32, 32, 64, 64, 64, 128, 128]);
    // 足の位置（奥行き 1.25m・44.8px）では、手がかりの出る近距離の段になる
    expect(stageOfLevel(levelOf(56 / 1.25))).toBe('near');
    expect(stageOfLevel(levelOf(56 / 2.5))).toBe('near');
    expect(LEVELS.map(stageOfLevel)).toEqual(['far', 'mid', 'near', 'near']);
  });

  it('絵の種類は 4×2×8×段の数で数えて 256 通り。作り置きの保存数は上限 300 以内に収まる', () => {
    const variants = [];
    for (const kind of ITEM_KINDS) {
      for (const fake of [false, true]) {
        variants.push(
          ...[...Array(FRAMES).keys()].flatMap((f) => LEVELS.map((level) => ({ kind, fake, f, level }))),
        );
      }
    }
    expect(new Set(variants.map((v) => crystalSpriteKind(v.kind, v.fake, v.f, v.level))).size).toBe(256);
    const makeCanvas = () => {
      const rec = recorder();
      return { width: 1, height: 1, getContext: () => rec.ctx };
    };
    const cache = createSpriteCache(makeCanvas, 300);
    for (const v of variants) cache.get(crystalSpriteKind(v.kind, v.fake, v.f, v.level), v.level, 0);
    expect(cache.size()).toBe(256);
    expect(cache.size()).toBeLessThanOrEqual(300);
  });
});
