// 線路（溝の底・段差の側面・枕木・レール）の描き方を確かめる。描画の結果は偽の文脈に記録して調べる。
import { describe, expect, it } from 'vitest';
import { CAMERA, PLATFORM } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { deepFreeze } from '../src/core/state.js';
import { drawTrackBed, lowered, NEAR_M, RAIL_X, sleeperZs, TRACK_DEPTH } from '../src/render/world/track.js';

/** 描画命令を受け取って数える偽の文脈（何でも受け取り、呼ばれた命令を記録する） */
function countingCtx() {
  const counts = {};
  const ctx = new Proxy(
    { filter: 'none' },
    {
      get: (t, k) =>
        k in t ? t[k] : (...args) => ((counts[k] = (counts[k] ?? 0) + 1), args.length && undefined),
      set: (t, k, v) => {
        t[k] = v;
        return true;
      },
    },
  );
  return { ctx, counts };
}

/** 直線のホーム（弧長 0〜60m）と、同じ長さの連絡通路（corridor） */
const PLATFORM_COURSE = { segments: [{ kind: 'straight', length: 60, zone: 'platform' }] };
const CORRIDOR_COURSE = { segments: [{ kind: 'straight', length: 60, zone: 'corridor' }] };

/** 目の位置（弧長 0、横 0）から 1m 刻みの弧長の列を作る（床の区切りの代わり） */
const CUTS = Array.from({ length: 41 }, (_, i) => i);

describe('低い面の投影 lowered', () => {
  it('h = 0 のときは元の点と同じ', () => {
    const p = project(0.5, 3);
    expect(lowered(p, 0)).toEqual(p);
  });

  it('h > 0 のときは地平線から遠ざかる（画面では下へ）', () => {
    const p = project(-3, 4);
    const low = lowered(p, TRACK_DEPTH);
    expect(low.sy).toBeGreaterThan(p.sy);
    expect(low.sy - CAMERA.horizonY).toBeCloseTo((p.sy - CAMERA.horizonY) * (1 + TRACK_DEPTH / 1.6), 6);
    expect(low.sx).toBe(p.sx);
    expect(low.scale).toBe(p.scale);
  });

  it('手前すぎる点（null）はそのまま null', () => {
    expect(lowered(null, TRACK_DEPTH)).toBeNull();
  });
});

describe('線路の描き方（track.js）', () => {
  it('(b) 枕木は 0.6m おきに、目の前 25m まで', () => {
    const zs = sleeperZs(0, 0, 40);
    expect(zs.length).toBeGreaterThan(30);
    expect(zs[zs.length - 1]).toBeLessThanOrEqual(25 + 1e-9);
    expect(zs[zs.length - 1]).toBeGreaterThanOrEqual(24.4 - 1e-9);
    for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeCloseTo(0.6, 9);
  });

  it('(c) レールの 2 本の x の差は 1.067m（軌間）', () => {
    expect(RAIL_X[0] - RAIL_X[1]).toBeCloseTo(1.067, 9);
    expect(RAIL_X[0]).toBeCloseTo(PLATFORM.trackEdgeX - 1.2, 9);
  });

  it('(d) corridor の区間では何も描かない', () => {
    const { ctx, counts } = countingCtx();
    drawTrackBed(ctx, CORRIDOR_COURSE, { s: 0, x: 0 }, CUTS);
    expect(counts).toEqual({});
  });

  it('platform の区間では溝・枕木・レールを描く', () => {
    const { ctx, counts } = countingCtx();
    drawTrackBed(ctx, PLATFORM_COURSE, { s: 0, x: 0 }, CUTS);
    expect(counts.fill ?? 0).toBeGreaterThan(0);
  });

  it('(e) 状態（コースと目）を凍結しても例外が出ない', () => {
    const { ctx } = countingCtx();
    const course = deepFreeze(structuredClone(PLATFORM_COURSE));
    const eye = deepFreeze({ s: 2, x: 0.5 });
    expect(() => drawTrackBed(ctx, course, eye, CUTS)).not.toThrow();
  });
});

describe('線路の描き始め（床と同じ 0.85m）', () => {
  it('(f) 描き始めは 0.85m（床の描き始めと同じ。0.5m の近さの限り以内）', () => {
    expect(NEAR_M).toBe(0.85);
    expect(NEAR_M).toBeGreaterThanOrEqual(CAMERA.near);
    expect(sleeperZs(0, NEAR_M, 40).every((z) => z >= NEAR_M)).toBe(true);
  });
});
