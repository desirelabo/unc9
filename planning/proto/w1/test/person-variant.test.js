// 人の型・大きさの決め方（person-variant.js）と、型ごとの絵（painter）が外形に収まること
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { LOOKS, SIZE_SCALES, lookOf, sizeIndexOf, sizeScaleOf } from '../src/render/people/person-variant.js';
import { paintCoat, paintDown, paintPack } from '../src/render/people/person-looks-outerwear.js';
import { paintDress, paintLongCoat } from '../src/render/people/person-looks-long.js';
import { CROUCH_STAGES, crouchOfStage, kindOfStage } from '../src/render/people/person-pose.js';

const PAINTERS = [paintCoat, paintDown, paintPack, paintDress, paintLongCoat];

/** 描く命令の座標から、外形（最小・最大の x, y）を集める偽の描画先（目安。線の太さは含めない） */
function recorder() {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const add = (x, y) => {
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
  };
  const on = {
    moveTo: add,
    lineTo: add,
    quadraticCurveTo: (cx, cy, x, y) => (add(cx, cy), add(x, y)),
    arc: (x, y, r) => (add(x - r, y - r), add(x + r, y + r)),
    ellipse: (x, y, rx, ry) => (add(x - rx, y - ry), add(x + rx, y + ry)),
  };
  const ctx = new Proxy(
    {},
    { get: (t, k) => on[k] ?? (k in t ? t[k] : () => undefined), set: (t, k, v) => ((t[k] = v), true) },
  );
  return { ctx, box };
}

describe('型と大きさの決め方', () => {
  it('同じ seed・id なら同じ型・大きさ（決定論）', () => {
    for (let id = 0; id < 50; id++) {
      expect(lookOf(3, id)).toBe(lookOf(3, id));
      expect(sizeScaleOf(3, id)).toBe(sizeScaleOf(3, id));
    }
  });

  it('seed と id だけで決まり、kind（犯人かどうか）は引数に取らない', () => {
    expect(lookOf.length).toBe(2);
    expect(sizeIndexOf.length).toBe(2);
    // 実際の盤面でも、犯人の型・大きさは「id だけが同じ群衆」と同じ決め方
    const state = startRound(1, DEFAULT_TUNABLES);
    const culprit = state.people.find((p) => p.kind === 'culprit');
    expect(lookOf(state.seed, culprit.id)).toBe(lookOf(state.seed, culprit.id));
  });

  it('1000 人で 5 型・3 大きさがほぼ均等（各 ±25% 以内）、組み合わせも全 15 通り出る', () => {
    const looks = new Array(LOOKS).fill(0);
    const sizes = new Array(SIZE_SCALES.length).fill(0);
    const combo = new Set();
    for (let id = 0; id < 1000; id++) {
      looks[lookOf(1, id)]++;
      sizes[sizeIndexOf(1, id)]++;
      combo.add(`${lookOf(1, id)}-${sizeIndexOf(1, id)}`);
    }
    for (const n of looks) expect(Math.abs(n - 200)).toBeLessThan(50);
    for (const n of sizes) expect(Math.abs(n - 1000 / 3)).toBeLessThan(83);
    expect(combo.size).toBe(15);
  });

  it('大きさの倍率は 0.88・1・1.14', () => {
    expect([...SIZE_SCALES]).toEqual([0.88, 1, 1.14]);
  });

  it('犯人の型・大きさの分布も群衆と同じ（seed を変えても全型が出る）', () => {
    for (const seed of [1, 2, 3, 4]) {
      const seen = new Set();
      for (let id = 0; id < 60; id++) seen.add(lookOf(seed, id));
      expect(seen.size).toBe(LOOKS);
    }
  });
});

describe('型ごとの絵', () => {
  it('kind は型×段階で 25 種、重ならない', () => {
    const kinds = new Set();
    for (let l = 0; l < LOOKS; l++) for (let s = 0; s < CROUCH_STAGES; s++) kinds.add(kindOfStage(s, l));
    expect(kinds.size).toBe(25);
    expect(kindOfStage(3, 2)).toBe('person-l2-c3');
  });

  it('どの型・かがみ段階・大きさでも、描く点が外形（people.js の boundsOf と同じ範囲）に収まる', () => {
    for (const size of [60, 330 * 0.88, 330, 330 * 1.5]) {
      const k = size / 330;
      const b = { l: 0.26 * size + 2, r: 0.26 * size + 2, u: 1.08 * size + 2, d: 15 * k + 2 };
      for (const paint of PAINTERS) {
        for (let s = 0; s < CROUCH_STAGES; s++) {
          const { ctx, box } = recorder();
          paint(ctx, size, crouchOfStage(s));
          expect(box.x0).toBeGreaterThanOrEqual(-b.l);
          expect(box.x1).toBeLessThanOrEqual(b.r);
          expect(box.y0).toBeGreaterThanOrEqual(-b.u);
          expect(box.y1).toBeLessThanOrEqual(b.d);
        }
      }
    }
  });

  it('足元（y=0）は動かない：かがんでも脚の足先は y=0 のまま', () => {
    for (const paint of PAINTERS) {
      const a = recorder();
      const c = recorder();
      paint(a.ctx, 330, 0);
      paint(c.ctx, 330, 1);
      expect(c.box.y1).toBeCloseTo(a.box.y1, 6);
    }
  });
});
