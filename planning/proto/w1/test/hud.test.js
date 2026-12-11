// 見抜きゲージの割合（clueRatio）の性質を確認する
import { describe, expect, it } from 'vitest';
import { clueRatio } from '../src/render/hud.js';

describe('clueRatio（見抜きゲージ）', () => {
  it('見抜きが 0 のときは 0', () => {
    expect(clueRatio(0, 3)).toBe(0);
  });

  it('半分まで見抜けていれば 0.5', () => {
    expect(clueRatio(1.5, 3)).toBe(0.5);
  });

  it('必要な秒数ちょうどで 1', () => {
    expect(clueRatio(3, 3)).toBe(1);
  });

  it('上限を超えても 1 に収まる', () => {
    expect(clueRatio(10, 3)).toBe(1);
  });

  it('負の値は 0 に収まる', () => {
    expect(clueRatio(-1, 3)).toBe(0);
  });

  it('必要な秒数が 0 以下のときは 1（すぐ見抜いた扱い）', () => {
    expect(clueRatio(0, 0)).toBe(1);
  });
});
