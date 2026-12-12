// 自分の靴（足の位置に立つ、見下ろした靴）。足の点は目の前 footDepth(player) の床にあり、歩くと左右が交互に前後へ動く。
// 靴の絵は sprites.js のキャッシュに焼き、毎フレームは位置・大きさ・濃さだけ変えて置く（絵は作り直さない）。カメラ・床・人は揺らさない。
import { FOOT, SCREEN } from '../core/constants.js';
import { blurForDepth } from '../core/focus.js';
import { footDepth } from '../core/foot.js';
import { project } from '../core/perspective.js';
import { drawSprite, registerPainter } from './sprites.js';

/** 基準の奥行き（FOOT.ahead）での靴の長さ [px]（つま先から踵まで。絵の座標の基準） */
const SHOE_LENGTH = 70;
/** 基準の奥行きでの左右の靴の中心の間隔 [px]（奥行きに反比例して変わる） */
const SHOE_GAP = 44;
/** 基準の奥行きで、つま先が足の点より奥へ上がる量 [px] */
const TIP_LIFT = 6;
/** 歩きで片足が前後に動く最大量 [px]。左右は反対向きなので、左右のずれは最大その 2 倍（12px） */
const SWING_PX = 6;
/** 歩行の周期 [m]（この距離で左右が 1 往復する） */
const STRIDE_M = 0.7;
/** 前に出た靴のわずかな縮み（最大の割合）と、薄くして明るく見せる分（最大の割合） */
const ADV_SHRINK = 0.03;
const ADV_FADE = 0.15;
/** 接地の影：中心の不透明度（外へ向かって 0 になる。柔らかい影） */
const SHADOW_ALPHA = 0.25;
/** 接地の影の大きさ（靴の長さに対する比）：横の半径・縦の半径・つま先からの下へのずれ */
const SHADOW = Object.freeze({ rx: 0.42, ry: 0.14, dy: 0.3 });

/**
 * @typedef {object} ShoePose 靴 1 足の置き方（画面の座標 [px]）
 * @property {'shoe-L' | 'shoe-R'} kind 絵の種類（左右で鏡像）
 * @property {number} x 靴の基準（つま先）の横位置
 * @property {number} y 靴の基準（つま先）の縦位置
 * @property {number} size 靴の長さ [px]（整数に丸める）
 * @property {number} alpha 不透明度（前に出た靴は薄く＝明るく見える）
 */

/**
 * 足の点（踏む判定の点・靴が立つ床）の画面位置と、目からの奥行き。純粋関数。
 * @param {{ footOffset?: number }} player
 * @returns {{ x: number, y: number, depth: number }}  x は画面中央、y は足の床の画面 y
 */
export function footSpot(player) {
  const depth = footDepth(player);
  const p = project(0, depth);
  return { x: SCREEN.width / 2, y: p?.sy ?? 0, depth };
}

/**
 * 歩いた距離から左右の足の前後の動き（-1〜1）を出す。+1 は前（世界の進む向き＝奥）に出ている。左右は反対の位相。純粋関数。
 * @param {number} z 歩いた距離 [m]
 * @returns {{ left: number, right: number }}
 */
export function stepSwing(z) {
  const s = Math.sin((2 * Math.PI * z) / STRIDE_M);
  return { left: s, right: -s };
}

/**
 * 靴 1 足の置き方。前に出た（adv > 0）靴は奥へ上がり、わずかに小さく、薄く（明るく）なる。
 * @param {'shoe-L' | 'shoe-R'} kind
 * @param {{ x: number, y: number, depth: number }} spot
 * @param {number} adv 前後の動き（-1〜1）
 * @param {number} dx 画面中央からの横位置（基準の奥行きでの値 [px]）
 * @returns {ShoePose}
 */
function shoePose(kind, spot, adv, dx) {
  const k = FOOT.ahead / spot.depth; // 基準の奥行きに対する比（奥行きに反比例）
  const ahead = Math.max(0, adv);
  return {
    kind,
    x: spot.x + dx * k,
    y: spot.y - TIP_LIFT * k - SWING_PX * adv,
    size: Math.round(SHOE_LENGTH * k * (1 - ADV_SHRINK * ahead)),
    alpha: 1 - ADV_FADE * ahead,
  };
}

/**
 * 左右の靴の置き方（[左, 右]）。歩いていない間は中心線に対して対称。純粋関数。
 * @param {{ footOffset?: number, z: number }} player
 * @returns {ShoePose[]}
 */
export function shoePoses(player) {
  const spot = footSpot(player);
  const swing = stepSwing(player.z);
  return [
    shoePose('shoe-L', spot, swing.left, -SHOE_GAP / 2),
    shoePose('shoe-R', spot, swing.right, SHOE_GAP / 2),
  ];
}

/**
 * 靴の絵の本体（つま先が原点、長さ SHOE_LENGTH の座標）。左の靴の外側は左へ膨らむ。
 * @param {CanvasRenderingContext2D} ctx
 */
function shoePath(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-22, -2, -25, 18, -22, 36); // 外側：膨らむ
  ctx.bezierCurveTo(-20, 58, -10, 70, 0, 70); // 踵の丸み（下端）
  ctx.bezierCurveTo(10, 70, 16, 58, 16, 36); // 内側の踵
  ctx.lineTo(16, 12); // 内側：ほぼ直線
  ctx.quadraticCurveTo(15, 0, 0, 0); // つま先の丸み
  ctx.closePath();
}

/**
 * 靴 1 足を描く。甲は中央が明るく縁が暗い（白黒の濃淡だけ）。外周に明るい細い縁（靴底の厚み）、紐の横線を数本。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size 靴の長さ [px]
 * @param {boolean} mirror 右の靴（左の鏡像）なら true
 */
function paintShoe(ctx, size, mirror) {
  const k = size / SHOE_LENGTH;
  ctx.scale(mirror ? -k : k, k);
  shoePath(ctx);
  const g = ctx.createRadialGradient(-2, 30, 3, -2, 30, 44);
  g.addColorStop(0, '#f2f2f2');
  g.addColorStop(0.55, '#8c8c8c');
  g.addColorStop(1, '#2e2e2e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  for (const y of [22, 32, 42]) {
    ctx.moveTo(-9, y);
    ctx.lineTo(7, y);
  }
  ctx.strokeStyle = '#2a2a2a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** 靴の絵が基準点からはみ出す量 [px]（縁の線と影の分まで含む） */
/** @param {number} size */
const shoeBounds = (size) => {
  const k = size / SHOE_LENGTH;
  return { l: 28 * k, r: 28 * k, u: 3 * k, d: 73 * k };
};

registerPainter('shoe-L', { bounds: shoeBounds, paint: (ctx, s) => paintShoe(ctx, s, false) });
registerPainter('shoe-R', { bounds: shoeBounds, paint: (ctx, s) => paintShoe(ctx, s, true) });

/**
 * 靴の下の接地の影（黒の柔らかい楕円。放射状の濃淡で外へ薄くする）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ShoePose} pose
 */
function drawShadow(ctx, pose) {
  ctx.save();
  ctx.translate(pose.x, pose.y + SHADOW.dy * pose.size);
  ctx.scale(SHADOW.rx * pose.size, SHADOW.ry * pose.size);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0, 0, 0, ${SHADOW_ALPHA})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 自分の靴のぼかしの上限 [px]。目の前の足は遠くにピントが合っていても形が読める程度に留める */
const SHOE_MAX_BLUR = 3;

/**
 * 自分の靴を描く（影を先に、靴をそのあとに）。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawToes(ctx, state, tunables) {
  const depthBlur = blurForDepth(footDepth(state.player), state.player.focus, tunables.blurStrength);
  const blur = Math.round(Math.min(SHOE_MAX_BLUR, depthBlur));
  const poses = shoePoses(state.player);
  for (const pose of poses) drawShadow(ctx, pose);
  for (const pose of poses) {
    drawSprite(ctx, { kind: pose.kind, size: pose.size, blur }, { x: pose.x, y: pose.y, alpha: pose.alpha });
  }
}
