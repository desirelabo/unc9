// 床の足跡（犯人の跡のうち form 'print'＝ウンコを踏んだ靴の跡）を描く。白黒の絵で、ぼかさず、回転もしない（平らに付いた跡）。
// 絵は sprites.js の作り置き（'print:L'・'print:R'）。床の上では縦だけ投影の比（304/dz と 190/dz）で縮めて、奥ほど小さく潰れて見せる。
// 古さ（alpha）は呼び出し側（trail.js）が決めて渡す。
import { CAMERA } from '../core/constants.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter, setSpriteDpr } from './sprites.js';

/**
 * @typedef {object} PrintView  足跡 1 つの描画用の値
 * @property {{ sx: number, sy: number, scale: number }} s  画面上の位置と縮尺（projectOnCourse の戻り値の s）
 * @property {-1 | 1} side  左足（-1）か右足（1）
 * @property {number} alpha  薄さ（1＝はっきり、古いほど小さい）
 */

const SOLE_WIDTH = 0.28; // 靴底の幅 [m]（横）
const SOLE_LENGTH = 0.45; // 靴底の長さ [m]（奥行き。爪先から踵まで）
const LENGTH_RATIO = SOLE_LENGTH / SOLE_WIDTH; // 絵の縦 ÷ 横
const TOE_ANGLE = (8 * Math.PI) / 180; // 爪先が外へ開く角度（左は左へ、右は右へ）

// ウンコが踏まれて広がった濃い塊（左足の模様。[中心の x, y, 半径の x, y]。x は靴底の幅の半分、y は靴底の長さの半分を 1 とする）
const BLOB_SCALE = 0.6; // 塊の大きさ（靴底の模様が読めるように小さめ）
const BLOBS = [
  [-1.05, -0.3, 0.35, 0.25],
  [0.95, 0.2, 0.4, 0.3],
  [0.1, 1.0, 0.45, 0.22],
  [-0.2, -0.95, 0.3, 0.16],
  [0.5, -0.9, 0.22, 0.14],
];

/**
 * 靴底の絵（爪先が上、中心が原点、size は幅 [px]）。左右で模様を反転する（side -1 が左足の模様）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side
 */
function paintPrint(ctx, size, side) {
  const w = size / 2;
  const h = (size * LENGTH_RATIO) / 2;
  ctx.save();
  ctx.scale(-side, 1); // 左足の模様のまま描き、右足は左右を反転する
  // 靴底の輪郭（爪先は狭く、かかとは丸い）。中間の灰色で、濃い塊と区別する
  ctx.fillStyle = GRAY.sole;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.bezierCurveTo(w * 0.85, -h, w, -h * 0.35, w * 0.8, h * 0.25);
  ctx.bezierCurveTo(w * 0.7, h * 0.95, -w * 0.7, h * 0.95, -w * 0.8, h * 0.25);
  ctx.bezierCurveTo(-w, -h * 0.35, -w * 0.85, -h, 0, -h);
  ctx.closePath();
  ctx.fill();
  // 踏まれて潰れた濃い塊（靴底の外へもはみ出す）
  ctx.fillStyle = GRAY.black;
  for (const [cx, cy, rx, ry] of BLOBS) {
    ctx.beginPath();
    ctx.ellipse(cx * w, cy * h, rx * w * BLOB_SCALE, ry * h * BLOB_SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 溝（靴底の模様。明るい線）
  ctx.fillStyle = GRAY.floor;
  for (const y of [-0.5, -0.1, 0.3]) ctx.fillRect(-w * 0.6, y * h, w * 1.2, Math.max(1, size * 0.04));
  // 土踏まずの切れ込み（体の内側＝ +x 側）
  ctx.beginPath();
  ctx.ellipse(w * 0.55, h * 0.1, w * 0.14, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 足跡の絵の登録内容（bounds は中心から広がる量。濃い塊のはみ出しを含む）
 * @param {-1 | 1} side
 * @returns {import('./sprites.js').Painter}
 */
const painterOf = (side) => ({
  bounds: (size) => ({
    l: size * 0.75,
    r: size * 0.75,
    u: size * LENGTH_RATIO * 0.625,
    d: size * LENGTH_RATIO * 0.625,
  }),
  paint: (ctx, size) => paintPrint(ctx, size, side),
});
registerPainter('print:L', painterOf(-1));
registerPainter('print:R', painterOf(1));

/**
 * 左右に応じた作り置きの種類名
 * @param {-1 | 1} side
 */
const printSpriteKind = (side) => (side < 0 ? 'print:L' : 'print:R');

/**
 * 足跡 1 つを床に描く。横は投影どおり（190/dz）、縦は床の縦の比（304/dz）で縮める。爪先は side の向きへ ±8° 開く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {PrintView} view
 */
export function drawPrint(ctx, view) {
  const { sx, sy, scale } = view.s;
  const width = CAMERA.lateralScale * scale * SOLE_WIDTH; // 靴底の横の大きさ [px]
  const squash = (CAMERA.floorScale / CAMERA.lateralScale) * scale; // 床の縦の縮み（奥行きの投影の比）
  setSpriteDpr(ctx.getTransform().a); // 絵の DPR は縮める前の値で決める
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(1, squash);
  const at = { x: 0, y: 0, alpha: view.alpha, angle: view.side * TOE_ANGLE };
  drawSprite(ctx, { kind: printSpriteKind(view.side), size: width, blur: 0 }, at);
  ctx.restore();
  setSpriteDpr(null);
}
