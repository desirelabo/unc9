// 床の跡のうち形 'smear'（だれかに踏まれて床に潰れたウンコ）を描く。白黒の絵で、ぼかさず、回転もしない（平らに潰れた跡）。
// 靴の形は描かない。ぽってりした黒っぽい塊（ベジェの輪郭）と、向きへ細く伸びて薄れる引きずり跡 1 本。近い跡（幅 30px 以上）は渦の名残・飛び散り・テカりを足す。
// 絵は sprites.js の作り置き（'smear:near:L' など 4 種類）。床の上では縦だけ縮めて奥ほど小さく潰す。古さ（alpha）は呼び出し側（culprit-trail-view.js）が決める。
import { CAMERA } from '../../core/constants.js';
import { GRAY } from '../shared/grays.js';
import { drawSprite, registerPainter, setSpriteDpr } from '../sprites/sprites.js';

/**
 * @typedef {object} SmearView  潰れたウンコ 1 つの描画用の値
 * @property {{ sx: number, sy: number, scale: number }} s  画面上の位置と縮尺（projectOnCourse の戻り値の s）
 * @property {-1 | 1} side  引きずった向き（-1 は左へ、1 は右へ）
 * @property {number} alpha  薄さ（1＝はっきり、古いほど小さい）
 */

const SMEAR_WIDTH = 0.4; // 塊の横の大きさ [m]
const DEPTH_RATIO = 0.75; // 塊の奥行き ÷ 横（0.3 ÷ 0.4）
const NEAR_MIN_WIDTH = 30; // 近い跡と遠い跡の境目。画面上の幅 [px]

// 塊の輪郭の折れ点を [x（半幅に対する比）, y（半奥行きに対する比）] の組で、時計回りに平らに並べたもの（0.3,0.88 など出っ張りを含む）
const OUTLINE = [
  0.98, 0, 0.78, 0.6, 0.3, 0.88, -0.15, 0.66, -0.6, 0.82, -0.98, 0.3, -0.92, -0.25, -0.55, -0.68, -0.05, -0.8,
  0.5, -0.9, 0.9, -0.5,
];
// 近い跡の飛び散り（[中心の x（半幅）, 中心の y（半奥行き）, 半径（半幅）] の組を平らに並べたもの。塊の近くに 4 つだけ）
const SPLATS = [-1.22, -0.62, 0.05, 1.22, 0.42, 0.045, -1.4, 0.45, 0.035, 0.95, 0.95, 0.04];
const REACH_X = 1.2; // 絵の外へはみ出す量（幅に対する比）。作り置きの余白を決める
const REACH_Y = 0.6;

/**
 * 閉じた滑らかな輪郭（折れ点を Catmull-Rom 風の制御点でつなぐベジェ曲線。角を作らない。原点は中心）。パスは作るだけで、fill / stroke は呼び出し側が行う
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} hw
 * @param {number} hd
 */
function outlinePath(ctx, hw, hd) {
  const n = OUTLINE.length / 2;
  /** @type {(i: number) => number[]} 折れ点の番号（循環）から [x, y] を返す */
  const at = (i) => [OUTLINE[2 * ((i + n) % n)], OUTLINE[2 * ((i + n) % n) + 1]];
  ctx.beginPath();
  ctx.moveTo(OUTLINE[0] * hw, OUTLINE[1] * hd);
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    ctx.bezierCurveTo(
      (p1[0] + (p2[0] - p0[0]) / 6) * hw,
      (p1[1] + (p2[1] - p0[1]) / 6) * hd,
      (p2[0] - (p3[0] - p1[0]) / 6) * hw,
      (p2[1] - (p3[1] - p1[1]) / 6) * hd,
      p2[0] * hw,
      p2[1] * hd,
    );
  }
  ctx.closePath();
}

/**
 * 塊から左へ細く伸びて薄れる引きずり跡（塊の幅の半分ほどの長さ。先は丸い）。とげのように尖らせない
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} hw
 * @param {number} hd
 */
function tailPath(ctx, hw, hd) {
  ctx.beginPath();
  ctx.moveTo(-0.7 * hw, -0.22 * hd);
  ctx.bezierCurveTo(-1.3 * hw, -0.2 * hd, -1.9 * hw, -0.12 * hd, -1.98 * hw, -0.04 * hd);
  ctx.bezierCurveTo(-2.06 * hw, 0.04 * hd, -2.06 * hw, 0.12 * hd, -1.9 * hw, 0.14 * hd); // 丸い先
  ctx.bezierCurveTo(-1.5 * hw, 0.2 * hd, -1.2 * hw, 0.28 * hd, -0.7 * hw, 0.3 * hd);
  ctx.closePath();
}

/**
 * 塊と引きずり跡（原点は中心、size は塊の横の幅 [px]。左へ引きずった形で描く）。跡は薄い色、塊は濃い色、縁は薄い線で、境目をぼかさない
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintBody(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.fillStyle = GRAY.sole;
  tailPath(ctx, hw, hd);
  ctx.fill();
  ctx.fillStyle = GRAY.trail;
  outlinePath(ctx, hw, hd);
  ctx.fill();
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = Math.max(1, hw * 0.04);
  ctx.stroke();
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
 * 近い跡の飛び散った小さな点（塊に近い所に 4 つ）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintSplats(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.fillStyle = GRAY.trail;
  for (let k = 0; k < SPLATS.length; k += 3) {
    const [x, y, r] = SPLATS.slice(k, k + 3);
    ctx.beginPath();
    ctx.ellipse(x * hw, y * hd, r * hw, r * hw, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * 近い跡の渦の名残（塊の中に、細い明るい線で 1 巻き）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 */
function paintSwirl(ctx, size) {
  const hw = size / 2;
  const hd = hw * DEPTH_RATIO;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = GRAY.light;
  ctx.lineWidth = Math.max(1, hw * 0.06);
  ctx.beginPath();
  ctx.arc(0.1 * hw, 0.05 * hd, 0.42 * hw, -0.3, -0.3 + Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
}

/**
 * 近い跡の絵（飛び散り・渦の名残・テカりつき）。左右は引きずった向きで決める（-side で反転）。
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
 * 遠い跡の絵（塊と引きずり跡だけ。渦・点・テカりは省く）。左右は引きずった向きで決める。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {-1 | 1} side
 */
function paintFar(ctx, size, side) {
  ctx.save();
  ctx.scale(-side, 1);
  paintBody(ctx, size);
  ctx.restore();
}

/**
 * 絵の登録内容（bounds は中心から広がる量。飛び散りと線の太さの余白を含む）
 * @param {(ctx: CanvasRenderingContext2D, size: number, side: -1 | 1) => void} paint
 * @param {-1 | 1} side
 * @returns {import('../sprites/sprites.js').Painter}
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
