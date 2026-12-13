// 床の足跡（犯人の跡のうち form 'print'＝ウンコを踏んだ靴の跡）を描く。白黒の絵で、ぼかさず、回転もしない（平らに付いた跡）。
// 画面上の幅が 30px 以上の近い跡は「ウンコの渦に靴型の輪郭」（near）、30px 未満の遠い跡は「靴型の輪郭線＋汚れの点 2 つ」（far）。
// 絵は sprites.js の作り置き（'print:near:L' など 4 種類）。床の上では縦だけ投影の比（304/dz）で縮めて、奥ほど小さく潰れて見せる。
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
const NEAR_MIN_WIDTH = 30; // 近い跡（渦）と遠い跡（点）の境目。画面上の靴底の幅 [px]

// 近い跡の渦（中灰の楕円を縦に 4 つ。[中心の y（半長に対する比）, 半径（半幅に対する比）]。下が大きく上が小さい）
const SWIRL = [
  [0.45, 1.0],
  [0.05, 0.75],
  [-0.3, 0.5],
  [-0.58, 0.26],
];
// 遠い跡の汚れの点（黒。[中心の x, y, 半径]。x は半幅、y は半長、半径は半幅に対する比。踵寄りの大きい点と、爪先寄りの小さい点）
const FAR_DOTS = [
  [0.1, 0.62, 0.32],
  [-0.15, -0.55, 0.26],
];

/**
 * 靴型の輪郭の道（爪先が上・中心が原点。w は半幅、h は半長）。爪先は幅が広く、土踏まずでくびれ、踵が丸い。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w
 * @param {number} h
 */
function shoePath(ctx, w, h) {
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, -h * 0.95);
  ctx.bezierCurveTo(-w * 0.1, -h * 1.08, w * 0.75, -h * 1.0, w * 0.95, -h * 0.45);
  ctx.bezierCurveTo(w * 1.0, -h * 0.1, w * 0.5, h * 0.05, w * 0.45, h * 0.25);
  ctx.lineTo(w * 0.5, h * 0.55);
  ctx.bezierCurveTo(w * 0.55, h * 0.95, -w * 0.45, h * 1.02, -w * 0.55, h * 0.6);
  ctx.bezierCurveTo(-w * 0.6, h * 0.25, -w * 0.2, h * 0.05, -w * 0.7, -h * 0.2);
  ctx.bezierCurveTo(-w * 1.0, -h * 0.5, -w * 0.95, -h * 0.85, -w * 0.55, -h * 0.95);
  ctx.closePath();
}

/**
 * 近い跡の絵（D）：中灰の楕円を縦に 4 つ積んだウンコの渦、頂点の小さな黒い点、その上に黒い靴型の輪郭。原点は中心、size は幅 [px]。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side 左右（模様を反転する）
 */
function paintNear(ctx, size, side) {
  const w = size / 2;
  const h = (size * LENGTH_RATIO) / 2;
  ctx.save();
  ctx.scale(-side, 1); // 左足の模様のまま描き、右足は左右を反転する
  ctx.fillStyle = GRAY.sole;
  for (const [y, r] of SWIRL) {
    ctx.beginPath();
    ctx.ellipse(0, y * h, r * w * 0.95, h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = GRAY.black;
  ctx.beginPath();
  ctx.ellipse(w * 0.05, -0.78 * h, w * 0.1, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1, w * 0.07); // 太さは靴の幅に比例（最小 1px）
  ctx.strokeStyle = GRAY.black;
  shoePath(ctx, w * 0.98, h);
  ctx.stroke();
  ctx.restore();
}

/**
 * 遠い跡の絵（B）：黒い靴型の輪郭線と、黒い汚れの点 2 つ。原点は中心、size は幅 [px]。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side 左右（模様を反転する）
 */
function paintFar(ctx, size, side) {
  const w = size / 2;
  const h = (size * LENGTH_RATIO) / 2;
  ctx.save();
  ctx.scale(-side, 1);
  ctx.lineWidth = Math.max(1.2, w * 0.1); // 太さは靴の幅に比例（最小 1.2px）
  ctx.strokeStyle = GRAY.black;
  shoePath(ctx, w, h);
  ctx.stroke();
  ctx.fillStyle = GRAY.black;
  for (const [x, y, r] of FAR_DOTS) {
    ctx.beginPath();
    ctx.ellipse(x * w, y * h, r * w, r * w * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 足跡の絵の登録内容（bounds は中心から広がる量。線の太さの余白を含む）
 * @param {(ctx: CanvasRenderingContext2D, size: number, side: -1 | 1) => void} paint
 * @param {-1 | 1} side
 * @returns {import('./sprites.js').Painter}
 */
const painterOf = (paint, side) => ({
  bounds: (size) => {
    const margin = size * 0.1 + 2; // 線の太さと、ぼかさないための余白
    return {
      l: size * 0.5 + margin,
      r: size * 0.5 + margin,
      u: (size * LENGTH_RATIO) / 2 + margin,
      d: (size * LENGTH_RATIO) / 2 + margin,
    };
  },
  paint: (ctx, size) => paint(ctx, size, side),
});
registerPainter('print:near:L', painterOf(paintNear, -1));
registerPainter('print:near:R', painterOf(paintNear, 1));
registerPainter('print:far:L', painterOf(paintFar, -1));
registerPainter('print:far:R', painterOf(paintFar, 1));

/**
 * 画面上の幅と左右に応じた作り置きの種類名
 * @param {number} width 画面上の靴底の幅 [px]
 * @param {-1 | 1} side
 */
const printSpriteKind = (width, side) =>
  `print:${width >= NEAR_MIN_WIDTH ? 'near' : 'far'}:${side < 0 ? 'L' : 'R'}`;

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
  drawSprite(ctx, { kind: printSpriteKind(width, view.side), size: width, blur: 0 }, at);
  ctx.restore();
  setSpriteDpr(null);
}
