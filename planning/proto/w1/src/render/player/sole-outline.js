// 靴底の輪郭（幅 約 0.65・長さ 約 1.7、原点は中心。男女どちらにも違和感のない、細身でくびれた形）と、その幾何の道具。
/** 靴底の輪郭の折れ点 */
export const OUTLINE = Object.freeze([
  [-0.06, -0.85],
  [0.1, -0.83],
  [0.22, -0.74],
  [0.3, -0.58],
  [0.33, -0.4],
  [0.31, -0.18],
  [0.26, 0.02],
  [0.23, 0.22],
  [0.23, 0.44],
  [0.24, 0.64],
  [0.18, 0.8],
  [0.02, 0.86],
  [-0.14, 0.8],
  [-0.22, 0.64],
  [-0.22, 0.44],
  [-0.2, 0.24],
  [-0.22, 0.06],
  [-0.29, -0.12],
  [-0.32, -0.32],
  [-0.3, -0.54],
  [-0.22, -0.72],
  [-0.14, -0.82],
]);

/** 折れ点の列を、隣の中点を通る曲線で閉じた輪郭にする（パスだけ） @param {CanvasRenderingContext2D} ctx @param {readonly (readonly number[])[]} pts */
export function smoothClosed(ctx, pts) {
  const n = pts.length;
  /** @param {number} i */
  const mid = (i) => {
    const [a, b] = [pts[i % n], pts[(i + 1) % n]];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  ctx.beginPath();
  const start = mid(n - 1);
  ctx.moveTo(start[0], start[1]);
  pts.forEach((p, i) => {
    const e = mid(i);
    ctx.quadraticCurveTo(p[0], p[1], e[0], e[1]);
  });
  ctx.closePath();
}

/** 輪郭を細かい点列にする（smoothClosed と同じ曲線） */
const EDGE = (() => {
  const n = OUTLINE.length;
  /** @param {readonly number[]} a @param {readonly number[]} b */
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  /** @type {number[][]} */
  const out = [];
  for (let i = 0; i < n; i++) {
    const m0 = mid(OUTLINE[(i + n - 1) % n], OUTLINE[i]);
    const c = OUTLINE[i];
    const m1 = mid(OUTLINE[i], OUTLINE[(i + 1) % n]);
    for (let j = 0; j < 6; j++) {
      const t = j / 6;
      const u = 1 - t;
      out.push([
        u * u * m0[0] + 2 * u * t * c[0] + t * t * m1[0],
        u * u * m0[1] + 2 * u * t * c[1] + t * t * m1[1],
      ]);
    }
  }
  return out;
})();

/** 輪郭までの最短の距離 @param {number} x @param {number} y */
export function edgeDist(x, y) {
  let d = Infinity;
  for (const [ex, ey] of EDGE) d = Math.min(d, Math.hypot(x - ex, y - ey));
  return d;
}

/** 点が多角形の中にあるか @param {readonly (readonly number[])[]} pts @param {number} x @param {number} y */
export function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
