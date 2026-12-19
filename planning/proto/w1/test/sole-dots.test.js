// 靴底の丸の絵：線画は黒い丸、ベタは黒い面に透明な穴（白は塗らない）。穴は重ならない
import { describe, expect, it } from 'vitest';
import { paintSole } from '../src/render/player/sole-art.js';
import { silentCtx } from './helpers/fake-ctx.js';

/** arc の呼び出し（x, y, 半径）と fill の引数・色を記録する偽の描画先 */
function spy() {
  const arcs = [];
  const fills = [];
  const colors = [];
  const ctx = new Proxy(silentCtx(), {
    get(t, k) {
      if (k === 'arc') return (x, y, r) => arcs.push([x, y, r]);
      if (k === 'fill') return (rule) => fills.push(rule ?? 'nonzero');
      return t[k];
    },
    set(t, k, v) {
      if (k === 'fillStyle') colors.push(v);
      t[k] = v;
      return true;
    },
  });
  return { ctx, arcs, fills, colors };
}
const trait = { bias: 1, scratch: 0 };
const paint = (style) => {
  const s = spy();
  paintSole(s.ctx, { trait, ...style });
  return s;
};

describe('靴底の丸', () => {
  it('線画は、色の丸だけを nonzero で塗る', () => {
    const { arcs, fills, colors } = paint({ mode: 'line', color: '#111' });
    expect(arcs.length).toBeGreaterThan(40);
    expect(fills).toEqual(['nonzero']);
    expect(colors).toEqual(['#111']);
  });

  it('ベタは、面を evenodd で塗って穴を開ける。白い色は使わない。穴は重ならない', () => {
    const { arcs, fills, colors } = paint({ mode: 'stamp', color: '#111', lod: 'big' });
    expect(fills).toEqual(['evenodd']);
    expect(colors).toEqual(['#111']);
    for (let i = 0; i < arcs.length; i++)
      for (let j = i + 1; j < arcs.length; j++) {
        const gap = Math.hypot(arcs[i][0] - arcs[j][0], arcs[i][1] - arcs[j][1]);
        expect(gap).toBeGreaterThanOrEqual(arcs[i][2] + arcs[j][2] - 1e-9);
      }
  });

  it('大きい絵のほうが丸が多い。薄れる（ink が小さい）と、線画の丸は小さくなる。数はすべて有限', () => {
    const floor = paint({ mode: 'line', color: '#111', lod: 'floor' }).arcs;
    const big = paint({ mode: 'line', color: '#111', lod: 'big' }).arcs;
    const faint = paint({ mode: 'line', color: '#111', lod: 'big', ink: 0.25 }).arcs;
    expect(big.length).toBeGreaterThan(floor.length);
    const area = (a) => a.reduce((s, [, , r]) => s + r * r, 0);
    expect(area(faint)).toBeLessThan(area(big));
    expect(big.flat().every(Number.isFinite)).toBe(true);
  });

  it('手がかりが違うと丸の並びが変わり、同じなら毎回同じ', () => {
    const a = paint({ mode: 'line', color: '#111', lod: 'big' }).arcs;
    const again = paint({ mode: 'line', color: '#111', lod: 'big' }).arcs;
    const other = spy();
    paintSole(other.ctx, { mode: 'line', color: '#111', lod: 'big', trait: { bias: -1, scratch: 2 } });
    expect(again).toEqual(a);
    expect(other.arcs).not.toEqual(a);
  });
});
