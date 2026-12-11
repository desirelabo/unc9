// 立った壁の帯（wallItems）の性質を確認する。描画（draw）は呼ばず、数と dz だけを見る。
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/state.js';
import { wallItems } from '../src/render/walls.js';

/** 目の前 0.5m〜40m を 0.5m 刻みに分けた帯の数（walls.js の定義どおり） */
const BANDS = 79;

/** 全区間が通路（両側が壁）の一本道 */
const ALL_CORRIDOR = { segments: [{ kind: 'straight', length: 100, zone: 'corridor' }] };

/** 直線のホーム（区間が空。既定の STRAIGHT_COURSE と同じ） */
const STRAIGHT = { segments: [] };

describe('wallItems（立った壁の帯）', () => {
  it('直線のホームでは右の壁だけが返り、左の壁は返らない（帯ごとに 1 つ）', () => {
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    expect(items.length).toBe(BANDS);
  });

  it('通路では左右の壁が両方返り、帯ごとに 2 つ', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    expect(items.length).toBe(BANDS * 2);
  });

  it('返るのは dz と draw を持つ項目', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    for (const it of items) {
      expect(typeof it.dz).toBe('number');
      expect(typeof it.draw).toBe('function');
    }
  });

  it('dz は奥から手前へ並ぶ（前の項目ほど dz が大きい、同じ帯の左右は同じ dz）', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    for (let i = 1; i < items.length; i++) {
      expect(items[i].dz).toBeLessThanOrEqual(items[i - 1].dz + 1e-9);
    }
  });

  it('dz は帯の手前側の値で、最初が約 39.5m、最後が約 0.5m', () => {
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    expect(items[0].dz).toBeCloseTo(39.5, 6);
    expect(items[items.length - 1].dz).toBeCloseTo(0.5, 6);
  });
});
