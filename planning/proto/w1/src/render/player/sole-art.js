// 靴底の絵（足跡・踏みつぶした跡・結果画面で共通）。単位は幅 1、長さ約 1.7、原点は中心。ベタの形から溝を線で抜く。
/** 靴底の輪郭の折れ点 */
const OUTLINE = [
  [0.1, -0.84],
  [0.34, -0.78],
  [0.48, -0.58],
  [0.5, -0.25],
  [0.42, 0.08],
  [0.38, 0.32],
  [0.38, 0.62],
  [0.22, 0.84],
  [-0.12, 0.84],
  [-0.32, 0.62],
  [-0.32, 0.32],
  [-0.28, 0.08],
  [-0.42, -0.18],
  [-0.51, -0.48],
  [-0.42, -0.74],
  [-0.2, -0.84],
];
/** 溝：つま先側の山形と、かかと側の横線の位置 */
const CHEVRONS = [-0.64, -0.49, -0.34, -0.19];
const BARS = [0.32, 0.44, 0.56, 0.68];
/** 汚れが落ちるほど増える切れ目の位置 */
const WORN = Object.freeze({ some: [-0.35, 0.42], much: [-0.7, -0.35, 0.05, 0.3, 0.6] });

/**
 * @typedef {object} SoleStyle
 * @property {string} [fill] ベタの色
 * @property {string} [line] 輪郭の色
 * @property {string} [cut] 溝の色（省略なら溝なし）
 * @property {number} [wear] 薄れ 0〜1
 * @property {string} [chip] 欠けの地の色（犯人と自分の靴に共通の、右の縁の丸い欠け）
 */

/** 折れ点の列を、隣の中点を通る曲線で閉じた輪郭にする（パスだけ） @param {CanvasRenderingContext2D} ctx @param {readonly number[][]} pts */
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

/** 溝 @param {CanvasRenderingContext2D} ctx */
function grooves(ctx) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (const y of CHEVRONS) {
    ctx.moveTo(-0.34, y + 0.09);
    ctx.lineTo(0, y);
    ctx.lineTo(0.36, y + 0.09);
  }
  for (const y of BARS) {
    ctx.moveTo(-0.2, y);
    ctx.lineTo(0.26, y);
  }
  ctx.stroke();
}

/** 薄れの切れ目 @param {CanvasRenderingContext2D} ctx @param {number} wear */
function scratches(ctx, wear) {
  if (wear <= 0.3) return;
  ctx.lineWidth = 0.06 + wear * 0.1;
  ctx.beginPath();
  for (const y of wear > 0.6 ? WORN.much : WORN.some) {
    ctx.moveTo(-0.7, y + 0.08);
    ctx.lineTo(0.7, y - 0.12);
  }
  ctx.stroke();
}

/** 右の縁の丸い欠け @param {CanvasRenderingContext2D} ctx @param {string} ground @param {string} edge */
function chipOff(ctx, ground, edge) {
  ctx.beginPath();
  ctx.arc(0.5, -0.28, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

/** 靴底を、幅 1 の単位に変換済みの描画面へ描く @param {CanvasRenderingContext2D} ctx @param {SoleStyle} style */
export function paintSole(ctx, { fill, line, cut, wear = 0, chip }) {
  ctx.save();
  smoothClosed(ctx, OUTLINE);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = 0.08; // 内側の半分だけが残る
    ctx.stroke();
  }
  ctx.clip();
  if (cut) {
    ctx.strokeStyle = cut;
    grooves(ctx);
    scratches(ctx, wear);
  }
  if (chip) chipOff(ctx, chip, line ?? fill ?? chip);
  ctx.restore();
}
