// ワイルドカード：点の雲。人を数千の点の分布で表す。合焦で点が人の形に収束し、ぼけると点が円盤（ボケ玉）に広がって混ざる。
import { INK, bodyMaps, clamp, rng, toneField } from './common.js';

/** 点の雲の人。同じ明るさの地図（toneField）から、暗いところほど密に点を撒く */
export function cloudFigure(size, cls, person) {
  const m = bodyMaps(size, cls);
  const { grid, field, H } = m;
  const { w, h, ax, ay } = grid;
  const t = toneField(m, person);
  const rand = rng(person.seed * 101 + 5);
  const r0 = Math.max(0.8, H / 210);
  const pts = [];
  const density = 9 / (r0 * r0 * 4); // 1px² あたりの基準の点数（暗さで増える）
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = field[j * w + i];
      if (d > 0.5) continue;
      const cover = 1 - t[j * w + i];
      const edge = d > -1.2 ? 0.55 : 0;
      const p = Math.min(1, (0.05 + 0.5 * cover * cover) * density + edge);
      if (rand() < p) pts.push([i + rand() - ax, j + rand() - ay]);
    }
  }
  return {
    ax,
    ay,
    count: pts.length,
    draw(ctx, x, y, blur) {
      const R = r0 + blur * 1.1;
      const a = Math.min(0.9, 0.5 * (r0 / R) ** 2 + 0.004);
      ctx.save();
      ctx.fillStyle = `rgb(${INK},${INK},${INK})`;
      ctx.globalAlpha = a;
      ctx.beginPath();
      for (const [px, py] of pts) {
        ctx.moveTo(x + px + R, y + py);
        ctx.arc(x + px, y + py, R, 0, 6.2832);
      }
      ctx.fill();
      if (blur > 1.5 && false) {
        // ボケ玉の縁（絞りの縁が少し濃い）
        ctx.globalAlpha = a * 0.5;
        ctx.strokeStyle = `rgb(${INK},${INK},${INK})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (const [px, py] of pts) {
          ctx.moveTo(x + px + R, y + py);
          ctx.arc(x + px, y + py, R, 0, 6.2832);
        }
        ctx.stroke();
      }
      ctx.restore();
    },
  };
}
