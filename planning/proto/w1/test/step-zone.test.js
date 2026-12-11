// 踏む範囲の楕円（step-zone.js）の性質を確認する：半径は 0.25m（踏む判定と同じ）を画面に写した大きさで、扁平で、つま先の間に置かれ、輪郭を 1 つ描くこと
import { describe, expect, it } from 'vitest';
import { CAMERA } from '../src/core/constants.js';
import { drawStepZone, stepZoneGeometry } from '../src/render/step-zone.js';
import { TOE_LAYOUT } from '../src/render/toes.js';

/** 呼ばれた描画命令（名前と引数）を記録する偽の 2D 文脈 */
function recorder() {
  const calls = [];
  const ctx = new Proxy(
    { filter: 'none' },
    {
      get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, ...args.map(String)])),
      set: (t, k, v) => {
        t[k] = v;
        return true;
      },
    },
  );
  return { calls, ctx };
}

describe('step-zone.js（踏む範囲の楕円）', () => {
  it('横の半径は踏む判定の 0.25m を、つま先の基準の奥行き（1m）で画面に写した大きさ', () => {
    const g = stepZoneGeometry();
    expect(g.rx).toBeCloseTo(0.25 * CAMERA.lateralScale, 6);
  });

  it('楕円は扁平（縦の半径は横より小さい）で、つま先の間の中心に置く', () => {
    const g = stepZoneGeometry();
    expect(g.ry).toBeLessThan(g.rx);
    expect(g.ry).toBeGreaterThan(0);
    expect(g.cx).toBe(TOE_LAYOUT.x);
  });

  it('描くと楕円の輪郭を 1 つだけ描く（塗りはしない）', () => {
    const rec = recorder();
    drawStepZone(rec.ctx);
    const ellipses = rec.calls.filter(([name]) => name === 'ellipse');
    expect(ellipses).toHaveLength(1);
    expect(rec.calls.some(([name]) => name === 'fill')).toBe(false);
    expect(rec.calls.some(([name]) => name === 'stroke')).toBe(true);
  });
});
