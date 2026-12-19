// 人の描画項目（src/render/people.js）：群衆と犯人は同じ規則・描画できる・数が合う
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { peopleItems } from '../src/render/people.js';
import { JELLY_BANDS, poseOf } from '../src/render/person-pose.js';

/** 描く命令をすべて受け付けるだけの偽の描画先（getTransform は単位行列） */
function fakeCtx() {
  return new Proxy(
    { filter: 'none', getTransform: () => ({ a: 1 }) },
    {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
        if (k === 'createImageData')
          return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        return () => undefined;
      },
      set: (t, k, v) => ((t[k] = v), true),
    },
  );
}

/** 絵を作るための偽の OffscreenCanvas（命令は捨てる） */
class FakeCanvas {
  constructor(w, h) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    return fakeCtx();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prewarmPersonBitmaps', () => {
  it('全部を作り終えて解決し、作り終えたあとの描画では画像を作り足さない', async () => {
    let made = 0;
    vi.stubGlobal(
      'OffscreenCanvas',
      class extends FakeCanvas {
        constructor(w, h) {
          super(w, h);
          made++;
        }
      },
    );
    const { prewarmPersonBitmaps } = await import('../src/render/person-paint.js');
    await prewarmPersonBitmaps((job) => job());
    expect(made).toBe(144); // 体型 6 ×（かがみ 5 ＋ 歩き 4 ＋ 行動 3）× 段 2
    await prewarmPersonBitmaps((job) => job());
    expect(made).toBe(144); // 2 回目は作らない（保存済み）
  });
});

describe('peopleItems', () => {
  it('人ごとに 1 項目（奥行き dz と描く関数）を返し、描いても例外にならない', () => {
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const state = startRound(1, DEFAULT_TUNABLES);
    const items = peopleItems(state, DEFAULT_TUNABLES);
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(state.people.length);
    for (const it of items) {
      expect(Number.isFinite(it.dz)).toBe(true);
      expect(() => it.draw(fakeCtx())).not.toThrow();
    }
  });

  it('群衆と犯人は同じ姿勢の規則を使う（犯人だけの手がかりにしない）', () => {
    const tunables = { ...DEFAULT_TUNABLES, bodyChaos: 1.5, peopleFps: 12 };
    for (let id = 0; id < 30; id++) {
      const crowd = poseOf({ id, kind: 'crowd' }, 1, 4.2, tunables);
      const culprit = poseOf({ id, kind: 'culprit' }, 1, 4.2, tunables);
      expect(culprit).toEqual(crowd);
    }
  });
});

describe('人の絵を帯に分けて描く（drawImage の回数）', () => {
  /** drawImage の呼び出しを数える偽の描画先（それ以外の命令は受け付けるだけ） */
  function countingCtx() {
    const calls = { drawImage: 0 };
    const base = fakeCtx();
    const ctx = new Proxy(base, {
      get: (t, k) => (k === 'drawImage' ? () => void (calls.drawImage += 1) : Reflect.get(t, k)),
      set: (t, k, v) => Reflect.set(t, k, v),
    });
    return { ctx, calls };
  }

  it('(e) 人を 1 人描くと drawImage は帯の数（JELLY_BANDS）だけ呼ばれる', () => {
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const base = startRound(1, DEFAULT_TUNABLES);
    // 近くに 1 人だけ置いて、その人の項目を描く（小さすぎて帯を省く場合を避ける）
    const state = { ...base, people: [{ id: 1, kind: 'crowd', x: 0, z: base.player.z + 2, speed: 0 }] };
    const [item] = peopleItems(state, DEFAULT_TUNABLES);
    const { ctx, calls } = countingCtx();
    item.draw(ctx);
    expect(calls.drawImage).toBe(JELLY_BANDS);
  });

  it('遠くて小さい人（高さ 60px 未満）は帯に分けず、drawImage は 1 回', () => {
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const base = startRound(1, DEFAULT_TUNABLES);
    const state = { ...base, people: [{ id: 1, kind: 'crowd', x: 0, z: base.player.z + 14, speed: 0 }] };
    const [item] = peopleItems(state, DEFAULT_TUNABLES);
    const { ctx, calls } = countingCtx();
    item.draw(ctx);
    expect(calls.drawImage).toBe(1);
  });
});
