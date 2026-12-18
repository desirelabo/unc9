// 明度の帯（LUMA_BANDS）と色の入れ口（THEME・tone）の性質を確認する。描画は行わない。
import { describe, expect, it } from 'vitest';
import { LUMA_BANDS, THEME, tone } from '../src/render/shared/palette.js';

/** 指揮役が決めた 10 系統＋墨の人 crowdInkの帯（organic-materials-w1.md の 2.5 の表に合わせた値。ceiling と sole は表に無く、現行 GRAY を中心に決めた） */
const EXPECTED = {
  floor: { min: 205, max: 225 },
  floorEdge: { min: 160, max: 185 },
  wall: { min: 165, max: 185 },
  ceiling: { min: 185, max: 205 },
  light: { min: 235, max: 250 },
  crowd: { min: 120, max: 150 },
  crowdInk: { min: 16, max: 48 },
  mimicBright: { min: 200, max: 245 },
  mimicDark: { min: 50, max: 110 },
  trail: { min: 40, max: 70 },
  sole: { min: 100, max: 120 },
};

describe('LUMA_BANDS（明度の帯）', () => {
  it('11 系統がそろう', () => {
    expect(Object.keys(LUMA_BANDS).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it('どの帯も min <= max で 0〜255 に収まる', () => {
    for (const band of Object.values(LUMA_BANDS)) {
      expect(band.min).toBeLessThanOrEqual(band.max);
      expect(band.min).toBeGreaterThanOrEqual(0);
      expect(band.max).toBeLessThanOrEqual(255);
    }
  });

  it('帯の値が 2.5 の表（指揮役の回答）と一致する', () => {
    for (const [role, band] of Object.entries(EXPECTED)) {
      expect(LUMA_BANDS[role]).toEqual(band);
    }
  });

  it('変更できない（Object.freeze されている）', () => {
    expect(Object.isFrozen(LUMA_BANDS)).toBe(true);
    expect(Object.isFrozen(LUMA_BANDS.floor)).toBe(true);
  });
});

describe('tone（明度と色の入れ口から CSS の色）', () => {
  it('彩度 0 のときは rgb(l,l,l) と同じ灰色を返す', () => {
    expect(THEME.saturation).toBe(0);
    expect(tone('floor', 214)).toBe('rgb(214, 214, 214)');
    expect(tone('trail', 53)).toBe('rgb(53, 53, 53)');
  });

  it('帯の外の明度は帯の中へ切り詰める（clamp）', () => {
    expect(tone('floor', 0)).toBe(`rgb(205, 205, 205)`);
    expect(tone('floor', 255)).toBe(`rgb(225, 225, 225)`);
  });

  it('未知の role は Error を投げる', () => {
    expect(() => tone('nothing', 100)).toThrow(Error);
    expect(() => tone('toString', 100)).toThrow(Error);
  });

  it('theme を渡すと、その彩度を使う（彩度 0 以外は灰色にならない）', () => {
    const colored = tone('wall', 175, { hue: 30, saturation: 0.5 });
    expect(colored).not.toBe('rgb(175, 175, 175)');
    expect(colored.startsWith('hsl(')).toBe(true);
  });
});
