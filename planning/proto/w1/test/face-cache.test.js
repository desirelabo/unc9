// 福笑いの顔の作り置き：完成（progress 1）だけ使い回し、ラウンドの札が変われば捨てる
import { beforeEach, describe, expect, it } from 'vitest';
import { faceOf } from '../src/core/face.js';
import { cachedFaceItems, clearFaceCache, faceCacheSize } from '../src/render/face/face-cache.js';
import { faceItems } from '../src/render/face/face-parts.js';

const area = { x: 10, y: 20, w: 200, h: 240 };
const key = (o = {}) => ({ round: '3:1', seed: 3, id: 2, expression: 'smirk', ...o });
const get = (k, p = 1, a = area) => cachedFaceItems(k, faceOf(k.seed, k.id), a, p);

beforeEach(clearFaceCache);

describe('顔の作り置き', () => {
  it('完成（progress 1）は同じ配列を使い回し、見た目は作り直しと同じ', () => {
    const a = get(key());
    expect(get(key())).toBe(a);
    expect(a).toEqual(faceItems(faceOf(3, 2), 'smirk', area, 1));
  });

  it('途中の顔は作り置きしない', () => {
    expect(get(key(), 0.5)).not.toBe(get(key(), 0.5));
    expect(faceCacheSize()).toBe(0);
  });

  it('キー（人・表情・枠の大きさ）が違えば別の顔', () => {
    const a = get(key());
    expect(get(key({ id: 4 }))).not.toBe(a);
    expect(get(key({ expression: 'sad' }))).not.toBe(a);
    expect(get(key(), 1, { ...area, w: 100 })).not.toBe(a);
    expect(faceCacheSize()).toBe(4);
  });

  it('ラウンドの札が変わったら破棄する', () => {
    const a = get(key());
    get(key({ id: 4 }));
    const b = get(key({ round: '3:2' }));
    expect(b).not.toBe(a);
    expect(faceCacheSize()).toBe(1);
  });

  it('持つ数に上限がある', () => {
    for (let i = 0; i < 30; i++) get(key({ id: i }));
    expect(faceCacheSize()).toBeLessThanOrEqual(8);
  });
});
