// 踏む範囲の楕円（step-zone.js）の性質を確認する：中心は足の点（画面中央・足の奥行きの床）、半径は踏む判定の 0.25m を足の奥行きで画面に写した大きさ、扁平、輪郭を 1 つ描くこと
import { describe, expect, it } from 'vitest';
import { CAMERA, SCREEN } from '../src/core/constants.js';
import { project } from '../src/core/perspective.js';
import { drawStepZone, stepZoneGeometry } from '../src/render/step-zone.js';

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
  it('中心は足の点（画面中央・足の奥行きの床）に置く', () => {
    const g = stepZoneGeometry({ footOffset: 0 });
    expect(g.cx).toBe(SCREEN.width / 2);
    expect(g.cy).toBeCloseTo(project(0, 1.25).sy, 6);
  });

  it('半径は踏む判定の 0.25m を足の奥行きで画面に写した大きさ（奥行きに反比例して変わる）', () => {
    const near = stepZoneGeometry({ footOffset: 0 });
    const far = stepZoneGeometry({ footOffset: 0.25 });
    expect(near.rx).toBeCloseTo((0.25 * CAMERA.lateralScale) / 1.25, 6);
    expect(far.rx).toBeCloseTo((0.25 * CAMERA.lateralScale) / 1.5, 6);
    expect(far.cy).toBeCloseTo(project(0, 1.5).sy, 6);
  });

  it('楕円は扁平（縦の半径は横より小さい）', () => {
    const g = stepZoneGeometry({ footOffset: 0 });
    expect(g.ry).toBeLessThan(g.rx);
    expect(g.ry).toBeGreaterThan(0);
  });

  it('描くと楕円の輪郭を 1 つだけ描く（塗りはしない）', () => {
    const rec = recorder();
    drawStepZone(rec.ctx, { footOffset: 0 });
    const ellipses = rec.calls.filter(([name]) => name === 'ellipse');
    expect(ellipses).toHaveLength(1);
    expect(rec.calls.some(([name]) => name === 'fill')).toBe(false);
    expect(rec.calls.some(([name]) => name === 'stroke')).toBe(true);
  });
});
