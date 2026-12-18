// 足跡の描画：床の透視と同じ縦の縮み・踏んだ直後の強調（drawSplatBurst）
import { describe, expect, it } from 'vitest';
import { CAMERA, DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { drawPrints, drawSplatBurst } from '../src/render/player/player-prints-view.js';
import { projectOnCourse } from '../src/render/people/people.js';
import { silentCtx } from './helpers/fake-ctx.js';

/** scale の引数（縦の縮み）を記録する偽の描画先 */
function spyCtx() {
  const scales = [];
  const alphas = [];
  const ctx = new Proxy(silentCtx(), {
    get(t, k) {
      if (typeof k === 'string' && k.startsWith('create')) return () => ({ addColorStop: () => undefined });
      if (k === 'scale') return (x, y) => scales.push([x, y]);
      if (k === 'globalAlpha') return alphas.at(-1) ?? 1;
      return t[k];
    },
    set(t, k, v) {
      if (k === 'globalAlpha') alphas.push(v);
      else t[k] = v;
      return true;
    },
  });
  return { ctx, scales, alphas };
}

const withMark = (form, bornAt, time) => {
  const s = startRound(1, DEFAULT_TUNABLES);
  const z = s.player.z + 1.25;
  return { ...s, time, prints: [{ x: 0, z, side: 1, bornAt, form, level: 1 }] };
};

describe('足跡の描画', () => {
  it('縦の縮みは、床の透視と同じ（縦の縮尺 ÷ 横の縮尺 ÷ 奥行き）', () => {
    const s = withMark('sole', 0, 0);
    const it = projectOnCourse(s, s.prints[0].z, 0);
    const { ctx, scales } = spyCtx();
    drawPrints(ctx, s);
    expect(scales[0][1]).toBeCloseTo((CAMERA.floorScale / CAMERA.lateralScale) * it.s.scale, 9);
  });

  it('踏んだ直後（0.6 秒未満）の踏みつぶしだけ、靴の手前に重ねて描く。薄れていく', () => {
    const early = spyCtx();
    drawSplatBurst(early.ctx, withMark('splat', 10, 10.1));
    expect(early.scales.length).toBeGreaterThan(0);
    const late = spyCtx();
    drawSplatBurst(late.ctx, withMark('splat', 10, 10.5));
    expect(Math.max(...late.alphas)).toBeLessThan(Math.max(...early.alphas));
    const after = spyCtx();
    drawSplatBurst(after.ctx, withMark('splat', 10, 10.7));
    expect(after.scales).toHaveLength(0);
    const sole = spyCtx();
    drawSplatBurst(sole.ctx, withMark('sole', 10, 10.1));
    expect(sole.scales).toHaveLength(0);
  });
});
