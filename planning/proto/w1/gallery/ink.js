// 本命：版画・ハーフトーン（網点）＋織物柄＋布の折れ。合焦で点と線が結び、ぼけると平均の灰色になる。
import { INK, PAPER, bodyMaps, clamp, toneField } from './common.js';

/** 網点（45°の格子）で描いた人。size は体の高さの目安 [px] */
export function inkFigure(size, cls, person) {
  const m = bodyMaps(size, cls);
  const { grid, field, H } = m;
  const { w, h } = grid;
  const t = toneField(m, person);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const pitch = Math.max(2.2, H / 95);
  const lw = Math.max(1.3, H / 150);
  const s2 = Math.SQRT1_2;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = field[j * w + i];
      const a = clamp(0.5 - d, 0, 1);
      if (a <= 0) continue;
      const u = (i + j) * s2;
      const v = (i - j) * s2;
      const du = u / pitch - Math.round(u / pitch);
      const dv = v / pitch - Math.round(v / pitch);
      const dist = Math.hypot(du, dv) * pitch;
      const cover = 1 - t[j * w + i];
      const rho = Math.min(0.7, Math.sqrt(cover / Math.PI)) * pitch;
      const ink = clamp(rho - dist + 0.6, 0, 1);
      let g = PAPER + (INK - PAPER) * ink;
      const edge = clamp((d + lw) / (lw * 0.6), 0, 1);
      g = Math.min(g, INK + (PAPER - INK) * (1 - edge));
      img.data.set([g, g, g, a * 255], (j * w + i) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    ax: grid.ax,
    ay: grid.ay,
    draw: (c, x, y, blur) => drawBlurred(c, canvas, x - grid.ax, y - grid.ay, blur),
  };
}

/** 絵をガウスぼかしで置く（絵の外にもぼけが出るので、余白を足して描く） */
export function drawBlurred(ctx, canvas, x, y, blur) {
  ctx.save();
  ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
  ctx.drawImage(canvas, x, y);
  ctx.restore();
}
