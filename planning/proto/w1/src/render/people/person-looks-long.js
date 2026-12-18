// 墨の人の型 4〜5（ワンピース・帽子とロングコートと傘）。型 1〜3 は person-looks-outerwear.js。
import {
  INK,
  INK_LEG,
  paintHead,
  paintLegs,
  paintRim,
  paintShadow,
  fillSmooth,
  rimPts,
  rigOf,
} from './person-ink.js';

/**
 * 4 ワンピース（細い脚・A ライン・長い髪）。髪の上にも白いリムを引く。
 * @param {CanvasRenderingContext2D} ctx @param {number} size @param {number} crouch
 */
export function paintDress(ctx, size, crouch) {
  const rig = rigOf(size, crouch);
  const { S, y } = rig;
  paintShadow(ctx, S);
  paintLegs(ctx, rig, 0.04, INK_LEG);
  fillSmooth(ctx, [
    [-0.105 * S, y(0.75)],
    [0, y(0.75) - 0.07 * S],
    [0.105 * S, y(0.75)],
    [0.17 * S, rig.hem(0.27)],
    [0, rig.hem(0.255)],
    [-0.17 * S, rig.hem(0.27)],
  ]);
  paintHead(ctx, 0, y(0.9), 0.085 * S);
  ctx.beginPath();
  ctx.ellipse(0, y(0.9) + 0.05 * S, 0.12 * S, 0.11 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  paintRim(ctx, rig, rimPts(rig, 0.105, 0.75, 0.08));
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1, S * 0.012);
  ctx.beginPath();
  ctx.arc(0, y(0.9) - 0.02 * S, 0.1 * S, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

/**
 * 傘（柄の曲がりと、肩の横から地面へ斜めに下りる軸）
 * @param {CanvasRenderingContext2D} ctx @param {import('./person-ink.js').Rig} rig @param {number} shW 肩の半幅（高さの割合）
 */
function paintUmbrella(ctx, rig, shW) {
  const { S, y } = rig;
  const ux = shW * 1.05 * S;
  const uy = y(0.54);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, S * 0.014);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux + S * 0.06, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ux - S * 0.018, uy, S * 0.018, 0, Math.PI, true);
  ctx.stroke();
}

/**
 * 5 帽子・ロングコート・傘（縦長の形・ツバ・斜めの傘）
 * @param {CanvasRenderingContext2D} ctx @param {number} size @param {number} crouch
 */
export function paintLongCoat(ctx, size, crouch) {
  const rig = rigOf(size, crouch);
  const { S, y } = rig;
  const shW = 0.14;
  paintShadow(ctx, S);
  paintLegs(ctx, rig, 0.055);
  fillSmooth(ctx, [
    [-shW * S, y(0.745)],
    [0, y(0.745) - 0.07 * S],
    [shW * S, y(0.745)],
    [0.13 * S, rig.hem(0.12)],
    [-0.13 * S, rig.hem(0.12)],
  ]);
  const hy = y(0.9);
  paintHead(ctx, 0, hy, 0.08 * S);
  ctx.beginPath();
  ctx.ellipse(0, hy - 0.045 * S, 0.11 * S, 0.027 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.07 * S, hy - 0.05 * S);
  ctx.quadraticCurveTo(0, hy - 0.13 * S, 0.07 * S, hy - 0.05 * S);
  ctx.fill();
  paintUmbrella(ctx, rig, shW);
  paintRim(ctx, rig, rimPts(rig, shW, 0.745, 0.09));
}
