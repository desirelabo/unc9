// 床の跡のうち形 'smear'（だれかに踏まれて床に潰れたウンコ）を描く。白黒の絵で、ぼかさず、回転もしない（平らに潰れた跡）。
// 靴の形は描かない。黒っぽい塊（丸を 3 つ重ねた不規則な輪郭）と、引きずった筋、画面上の幅 30px 以上の近い跡は飛び散りと渦の名残、30px 未満の遠い跡は塊と筋だけ。
// 絵は sprites.js の作り置き（'smear:near:L' など 4 種類）。床の上では縦だけ縮めて、奥ほど小さく潰れて見せる（縮みの計算は前の足跡の絵から移した）。
// 古さ（alpha）は呼び出し側（trail.js）が決めて渡す。
import { CAMERA } from '../core/constants.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter, setSpriteDpr } from './sprites.js';

/**
 * @typedef {object} SmearView  潰れたウンコ 1 つの描画用の値
 * @property {{ sx: number, sy: number, scale: number }} s  画面上の位置と縮尺（projectOnCourse の戻り値の s）
 * @property {-1 | 1} side  引きずった向き（-1 は左へ、1 は右へ）
 * @property {number} alpha  薄さ（1＝はっきり、古いほど小さい）
 */

const SMEAR_WIDTH = 0.4; // 塊の横の大きさ [m]
const DEPTH_RATIO = 0.75; // 塊の奥行き ÷ 横（0.3 ÷ 0.4）
const NEAR_MIN_WIDTH = 30; // 近い跡と遠い跡の境目。画面上の幅 [px]

// 塊を作る丸（[中心の x, 中心の y, 半径]。x と半径は半幅に対する比、y は半奥行きに対する比）
const BLOBS = [
  [-0.25, 0.1, 0.62],
  [0.3, -0.15, 0.5],
  [0.05, 0.4, 0.42],
];
// 引きずった筋（[中心の y（半奥行きに対する比）, 先の x（半幅に対する比。負は左）, 根元の太さ（半奥行きに対する比）]。先は細く尖る）
const STREAKS = [
  [-0.35, -1.45, 0.1],
  [0.3, -1.25, 0.08],
  [0.02, -1.6, 0.05],
];
// 近い跡の飛び散り（[中心の x（半幅）, 中心の y（半奥行き）, 半径（半幅）]。大きさはばらばら）
const SPLATS = [
  [-1.15, -0.9, 0.055],
  [1.25, 0.2, 0.045],
  [0.9, -1.1, 0.035],
  [-1.4, 0.8, 0.04],
  [1.0, 1.0, 0.03],
];
// 絵の外へはみ出す量（幅に対する比）。作り置きの余白を決める
const REACH_X = 1.2;
const REACH_Y = 0.6;

/**
 * 塊と引きずった筋（原点は中心、size は塊の横の幅 [px]。左へ引きずった形で描く）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintBody(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.fillStyle = GRAY.trail;
  for (const [x, y, r] of BLOBS) {
    ctx.beginPath();
    ctx.ellipse(x * hw, y * hd, r * hw, r * hd, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = GRAY.black;
  for (const [y, tip, thick] of STREAKS) {
    ctx.beginPath();
    ctx.moveTo(-0.4 * hw, (y - thick) * hd);
    ctx.lineTo(tip * hw, y * hd);
    ctx.lineTo(-0.4 * hw, (y + thick) * hd);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * 塊の上のテカり（白い小さな弧が 1 つ）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintGloss(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.strokeStyle = GRAY.light;
  ctx.lineWidth = Math.max(1, hw * 0.05);
  ctx.beginPath();
  ctx.arc(-0.35 * hw, -0.35 * hd, 0.14 * hw, Math.PI * 1.1, Math.PI * 1.45);
  ctx.stroke();
}

/**
 * 近い跡の飛び散った小さな点（黒）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintSplats(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.fillStyle = GRAY.black;
  for (const [x, y, r] of SPLATS) {
    ctx.beginPath();
    ctx.ellipse(x * hw, y * hd, r * hw, r * hw, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * 近い跡の渦の名残（塊の中に薄く、細い線で 1 回巻く）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintSwirl(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = Math.max(1, hw * 0.04);
  ctx.beginPath();
  ctx.arc(0.05 * hw, 0.02 * hd, 0.4 * hw, -0.5, Math.PI * 2 - 0.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * 近い跡の絵（飛び散り・渦の名残つき）。左右は引きずった向きで決める（-side で反転）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side
 */
function paintNear(ctx, size, side) {
  ctx.save();
  ctx.scale(-side, 1); // 左へ引きずる絵のまま描き、右は左右を反転する
  paintBody(ctx, size);
  paintSplats(ctx, size);
  paintSwirl(ctx, size);
  paintGloss(ctx, size);
  ctx.restore();
}

/**
 * 遠い跡の絵（塊と引きずった筋だけ）。左右は引きずった向きで決める。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side
 */
function paintFar(ctx, size, side) {
  ctx.save();
  ctx.scale(-side, 1);
  paintBody(ctx, size);
  paintGloss(ctx, size);
  ctx.restore();
}

/**
 * 絵の登録内容（bounds は中心から広がる量。飛び散りと線の太さの余白を含む）
 * @param {(ctx: CanvasRenderingContext2D, size: number, side: -1 | 1) => void} paint
 * @param {-1 | 1} side
 * @returns {import('./sprites.js').Painter}
 */
const painterOf = (paint, side) => ({
  bounds: (size) => {
    const margin = size * 0.1 + 2; // 線の太さと、ぼかさないための余白
    return {
      l: size * REACH_X + margin,
      r: size * REACH_X + margin,
      u: size * REACH_Y + margin,
      d: size * REACH_Y + margin,
    };
  },
  paint: (ctx, size) => paint(ctx, size, side),
});
registerPainter('smear:near:L', painterOf(paintNear, -1));
registerPainter('smear:near:R', painterOf(paintNear, 1));
registerPainter('smear:far:L', painterOf(paintFar, -1));
registerPainter('smear:far:R', painterOf(paintFar, 1));

/**
 * 画面上の幅と左右に応じた作り置きの種類名
 * @param {number} width 画面上の塊の幅 [px]
 * @param {-1 | 1} side
 */
const smearSpriteKind = (width, side) =>
  `smear:${width >= NEAR_MIN_WIDTH ? 'near' : 'far'}:${side < 0 ? 'L' : 'R'}`;

/**
 * 潰れたウンコ 1 つを床に描く。横は投影どおり（190/dz）、縦は床の縮み（304/dz の比に縮尺を掛けたもの）で縮める。回転はしない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {SmearView} view
 */
export function drawSmear(ctx, view) {
  const { sx, sy, scale } = view.s;
  const width = CAMERA.lateralScale * scale * SMEAR_WIDTH; // 塊の横の大きさ [px]
  const squash = (CAMERA.floorScale / CAMERA.lateralScale) * scale; // 床の縦の縮み（奥行きの投影の比）
  setSpriteDpr(ctx.getTransform().a); // 絵の DPR は縮める前の値で決める
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(1, squash);
  drawSprite(
    ctx,
    { kind: smearSpriteKind(width, view.side), size: width, blur: 0 },
    { x: 0, y: 0, alpha: view.alpha },
  );
  ctx.restore();
  setSpriteDpr(null);
}
