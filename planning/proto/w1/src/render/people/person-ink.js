// 墨の人の共通部品（型ごとの絵 person-looks*.js が使う）。色は墨と白・灰だけ。足元が原点、上が負。
import { figureLayout } from './person-pose.js';
import { tone } from '../shared/palette.js';

/** 墨の色（#1a1a1a 前後。palette の crowdInk の帯） */
export const INK = tone('crowdInk', 26);
/** 脚の色（ワンピースの細い脚は少し明るい墨） */
export const INK_LEG = tone('crowdInk', 48);

/**
 * 型の絵を描くための寸法。S は体の高さ、d はかがんで下がる量、y(f) は足元から高さの割合 f の位置（かがむと d だけ下がる）。
 * 脚の関節は figureLayout のもの（かがむと膝が外へ出る）。
 * @param {number} size @param {number} crouch
 */
export function rigOf(size, crouch) {
  const L = figureLayout(size, crouch);
  const d = L.topY + size;
  // hem は裾の高さ。かがんでも床より下へは沈まない（長いコートの裾が足元を越えないように）
  const y = (/** @type {number} */ f) => -size * f + d;
  return {
    S: size,
    k: L.k,
    d,
    legs: L.legs,
    y,
    hem: (/** @type {number} */ f) => Math.min(y(f), -0.03 * size),
  };
}

/** @typedef {ReturnType<typeof rigOf>} Rig */

/**
 * 足元の接地影（黒の楕円、不透明度 0.3）。
 * @param {CanvasRenderingContext2D} ctx @param {number} S
 */
export function paintShadow(ctx, S) {
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, S * 0.17, S * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * 脚 2 本（腰→膝→足の折れ線、丸い端）。
 * @param {CanvasRenderingContext2D} ctx @param {Rig} rig
 * @param {number} w 線の太さ（体の高さの割合） @param {string} [color]
 */
export function paintLegs(ctx, rig, w, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, w * rig.S);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const leg of rig.legs) {
    ctx.beginPath();
    ctx.moveTo(leg.hip.x, leg.hip.y);
    ctx.lineTo(leg.knee.x, leg.knee.y);
    ctx.lineTo(leg.foot.x, leg.foot.y);
    ctx.stroke();
  }
}

/**
 * 点を滑らかにつないだ閉じた形を墨で塗る（辺の中点を通る二次曲線）。
 * @param {CanvasRenderingContext2D} ctx @param {[number, number][]} pts
 */
export function fillSmooth(ctx, pts) {
  const n = pts.length;
  const mid = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];
  const m = mid(pts[n - 1], pts[0]);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) {
    const e = mid(pts[i], pts[(i + 1) % n]);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * 墨の頭（円）。
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r
 */
export function paintHead(ctx, x, y, r) {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 白い肩のリム（両肩を通る細い白い弧）。
 * @param {CanvasRenderingContext2D} ctx @param {Rig} rig @param {[number, number][]} pts 左肩・肩の上・右肩
 */
export function paintRim(ctx, rig, pts) {
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = Math.max(1, rig.S * 0.018);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  ctx.stroke();
}

/**
 * 型の肩のリムの 3 点（肩幅 w の半分、肩の高さ f）。
 * @param {Rig} rig @param {number} w 肩の半幅（体の高さの割合） @param {number} f 肩の高さの割合 @param {number} up 上への張り出し
 * @returns {[number, number][]}
 */
export const rimPts = (rig, w, f, up) => [
  [-w * rig.S * 0.85, rig.y(f) + rig.S * 0.01],
  [0, rig.y(f) - rig.S * up],
  [w * rig.S * 0.85, rig.y(f) + rig.S * 0.01],
];
