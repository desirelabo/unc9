// 床の端（壁と床の境）の描き方を確認する。曲がりの近くは 0.25m 刻みで点を取るので、線が折れ線に見えない。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, deepFreeze } from '../src/core/state.js';
import { CAMERA } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { drawCourseFloor } from '../src/render/world/course-floor.js';
import { GRAY } from '../src/render/shared/grays.js';
import { NEAR_M } from '../src/render/world/track.js';

/** 描画命令の数を数える偽の文脈（何でも受け取り、呼ばれた命令を記録する） */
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

/** 曲がりのないコース（直線）と、弧長 30〜40m に 90° の曲がりがあるコース */
const STRAIGHT = { segments: [] };
const CURVED = {
  segments: [
    { kind: 'straight', length: 30 },
    { kind: 'arc', length: 10, turn: Math.PI / 2 },
    { kind: 'straight', length: 100 },
  ],
};

/** 描かれる点の総数（lineTo の回数）。目を弧長 28m に置いて床を描く */
function pointCount(course) {
  const { ctx, counts } = countingCtx();
  const state = createInitialState(1, undefined, course);
  drawCourseFloor(ctx, { ...state, player: { ...state.player, z: 28 } }, 0);
  return counts.lineTo ?? 0;
}

describe('床の端（曲がりの近くの点の間隔）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('曲がりの近くは点を細かく取るので、直線より点が多い', () => {
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return countingCtx().ctx;
        }
      },
    );
    expect(pointCount(CURVED)).toBeGreaterThan(pointCount(STRAIGHT));
  });
});

describe('線路側の溝（T83）', () => {
  it('凍結した状態（描画は読むだけ）でも例外が出ず、線路の面も描く', () => {
    const { ctx, counts } = countingCtx();
    const state = deepFreeze(createInitialState(1, undefined, STRAIGHT));
    expect(() => drawCourseFloor(ctx, state, 0)).not.toThrow();
    expect(counts.fill ?? 0).toBeGreaterThan(0);
  });
});

/** 床の塗りの点を集める偽の文脈（塗った色ごとに、そのときの点の列を記録する） */
function fillRecorder() {
  const fills = [];
  let path = [];
  const ctx = new Proxy(
    { filter: 'none', fillStyle: '#000000' },
    {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'beginPath') return () => (path = []);
        if (k === 'moveTo' || k === 'lineTo') return (x, y) => path.push({ sx: x, sy: y });
        if (k === 'fill') return () => fills.push({ color: t.fillStyle, pts: path });
        if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
        return () => undefined;
      },
      set: (t, k, v) => {
        t[k] = v;
        return true;
      },
    },
  );
  return { ctx, fills };
}

describe('床の描き始め（画面の下端の帯をなくす）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('(a) 床の描き始めは 0.85m で、最も手前の床の点は画面の下端 y=633 以上（下の帯が出ない）', () => {
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return fillRecorder().ctx;
        }
      },
    );
    const { ctx, fills } = fillRecorder();
    const state = createInitialState(1, undefined, STRAIGHT);
    drawCourseFloor(ctx, { ...state, player: { ...state.player, z: 0 } }, 0);
    const floorPts = fills
      .filter((f) => f.color === GRAY.floor || f.color === GRAY.edge)
      .flatMap((f) => f.pts);
    const nearestY = Math.max(...floorPts.map((p) => p.sy));
    expect(nearestY).toBeGreaterThanOrEqual(633);
    expect(nearestY).toBeCloseTo(project(0, NEAR_M).sy, 6);
    expect(NEAR_M).toBeGreaterThanOrEqual(CAMERA.near);
  });
});
