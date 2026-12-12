// 人の描画項目（src/render/people.js）：群衆と犯人は同じ規則・描画できる・数が合う
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { peopleItems } from '../src/render/people.js';
import { poseOf } from '../src/render/person-pose.js';

/** 描く命令をすべて受け付けるだけの偽の描画先（getTransform は単位行列） */
function fakeCtx() {
  return new Proxy(
    { filter: 'none', getTransform: () => ({ a: 1 }) },
    {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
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
