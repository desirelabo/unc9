// 墨の人の型 1〜3（コート・ダウン・リュック）。足元が原点、体の高さ size。かがむと肩から上が下がる。
// 見本は docs/graphics-mock-w1/people-prints-preview.html の TYPES。どの型にも白い肩のリムがある。
import { INK, paintHead, paintLegs, paintRim, paintShadow, fillSmooth, rimPts, rigOf } from './person-ink.js';

/**
 * 1 コート（原型）
 * @param {CanvasRenderingContext2D} ctx @param {number} size @param {number} crouch
 */
export function paintCoat(ctx, size, crouch) {
  const rig = rigOf(size, crouch);
  const { S, y } = rig;
  paintShadow(ctx, S);
  paintLegs(ctx, rig, 0.07);
  fillSmooth(ctx, [
    [-0.14 * S, y(0.74)],
    [0, y(0.74) - 0.075 * S],
    [0.14 * S, y(0.74)],
    [0.15 * S, rig.hem(0.3)],
    [-0.15 * S, rig.hem(0.3)],
  ]);
  paintHead(ctx, 0, y(0.91), 0.085 * S);
  paintRim(ctx, rig, rimPts(rig, 0.14, 0.74, 0.1));
}

/**
 * ダウンの縫い目（淡い灰の半円 3 本）
 * @param {CanvasRenderingContext2D} ctx @param {import('./person-ink.js').Rig} rig
 */
function paintSeams(ctx, rig) {
  const { S, y } = rig;
  ctx.strokeStyle = 'rgba(200,200,200,0.55)';
  ctx.lineWidth = Math.max(1, S * 0.008);
  for (const k of [0.16, 0.3, 0.44]) {
    ctx.beginPath();
    ctx.ellipse(0, y(0.4 + k), 0.15 * S * (1 - k * 0.3), 0.03 * S, 0, 0, Math.PI);
    ctx.stroke();
  }
}

/**
 * 2 ダウン（丸く厚い・縫い目・ニット帽）
 * @param {CanvasRenderingContext2D} ctx @param {number} size @param {number} crouch
 */
export function paintDown(ctx, size, crouch) {
  const rig = rigOf(size, crouch);
  const { S, y } = rig;
  paintShadow(ctx, S);
  paintLegs(ctx, rig, 0.085);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0, y(0.56), 0.15 * S, 0.22 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 0.145 * S, y(0.6), 0.045 * S, 0.14 * S, sd * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  paintHead(ctx, 0, y(0.9), 0.085 * S);
  ctx.beginPath();
  ctx.ellipse(0, y(0.945), 0.095 * S, 0.05 * S, 0, Math.PI, 0);
  ctx.fill();
  paintHead(ctx, 0, y(0.995), 0.022 * S);
  paintSeams(ctx, rig);
  paintRim(ctx, rig, rimPts(rig, 0.14, 0.76, 0.08));
}

/**
 * リュックのストラップと胸の高さの帯（淡い灰）
 * @param {CanvasRenderingContext2D} ctx @param {import('./person-ink.js').Rig} rig
 * @param {{ bw: number, top: number, bh: number }} pack
 */
function paintStraps(ctx, rig, pack) {
  const { S, y } = rig;
  const { bw, top, bh } = pack;
  ctx.strokeStyle = 'rgba(225,225,225,0.8)';
  ctx.lineWidth = Math.max(1, S * 0.012);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const sd of [-1, 1]) {
    ctx.moveTo(sd * bw * 0.55, y(top) + bh * 0.02);
    ctx.lineTo(sd * bw * 0.7, y(top) + bh * 0.9);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,160,160,0.7)';
  ctx.beginPath();
  ctx.moveTo(-bw * 0.85, y(top) + bh * 0.4);
  ctx.lineTo(bw * 0.85, y(top) + bh * 0.4);
  ctx.stroke();
}

/**
 * 3 リュック（背中の四角い荷物とストラップ）。荷物は肩の下から下へ伸びる。
 * @param {CanvasRenderingContext2D} ctx @param {number} size @param {number} crouch
 */
export function paintPack(ctx, size, crouch) {
  const rig = rigOf(size, crouch);
  const { S, y } = rig;
  paintShadow(ctx, S);
  paintLegs(ctx, rig, 0.07);
  fillSmooth(ctx, [
    [-0.12 * S, y(0.74)],
    [0, y(0.74) - 0.07 * S],
    [0.12 * S, y(0.74)],
    [0.12 * S, rig.hem(0.31)],
    [-0.12 * S, rig.hem(0.31)],
  ]);
  const pack = { bw: 0.15 * S, top: 0.7, bh: 0.27 * S };
  const by = y(pack.top);
  ctx.beginPath();
  ctx.moveTo(-pack.bw, by + pack.bh * 0.1);
  ctx.quadraticCurveTo(-pack.bw, by - pack.bh * 0.05, -pack.bw * 0.6, by - pack.bh * 0.02);
  ctx.lineTo(pack.bw * 0.6, by - pack.bh * 0.02);
  ctx.quadraticCurveTo(pack.bw, by - pack.bh * 0.05, pack.bw, by + pack.bh * 0.1);
  ctx.lineTo(pack.bw * 0.9, by + pack.bh);
  ctx.lineTo(-pack.bw * 0.9, by + pack.bh);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  paintHead(ctx, 0, y(0.9), 0.088 * S);
  paintStraps(ctx, rig, pack);
  paintRim(ctx, rig, rimPts(rig, 0.12, 0.74, 0.09));
}
