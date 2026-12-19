// 基準：現行の粘土（SDF ＋ ドームの陰影）。ゲームの絵と同じ作りで、並べて比べるために置く。
import { shadePerson } from '../src/render/person-shade.js';
import { TOTAL, toneOf } from '../src/render/person-form.js';
import { bodyMaps } from './common.js';
import { drawBlurred } from './ink.js';

export function baseFigure(size, cls) {
  const m = bodyMaps(size, cls);
  const { grid, parts } = m;
  const px = shadePerson(parts, grid, {
    H: TOTAL * size,
    lw: Math.max(1, (3 * size) / 330),
    hairLow: cls % 2 ? 0.4 : 0.95,
    tone: toneOf(cls),
  });
  const canvas = document.createElement('canvas');
  canvas.width = grid.w;
  canvas.height = grid.h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(grid.w, grid.h);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
  return {
    ax: grid.ax,
    ay: grid.ay,
    draw: (c, x, y, blur) => drawBlurred(c, canvas, x - grid.ax, y - grid.ay, blur),
  };
}
