// 自分の靴（足の点に立つ、上から見た 2 足）。幅とつま先は踏む判定の矩形（STEP_ZONE）に合わせる。
// 幅とつま先の位置は床の透視（project）で出す。
// 白い面に黒い線の絵。踏むたびに甲の汚れが増える。ぼかしはかけない（床の物と同じくくっきり）。
// 歩くと左右が交互に前後へ小さく出入りする。カメラ・床・人は揺らさない。
import { CAMERA, STEP_ZONE, SCREEN } from '../../core/constants.js';
import { footDepth } from '../../core/foot.js';
import { project } from '../../core/perspective.js';
import { UI_COLOR } from '../ui/ui-tokens.js';
import { traitOf } from '../../core/sole-trait.js';
import { lodOf, paintSole } from './sole-art.js';

/** 歩きで片足が前後に出入りする最大量 [m]（左右は反対向き） */
const ADV_M = 0.04;
/** 歩行の周期 [m]（この距離で左右が 1 往復する） */
const STRIDE_M = 0.7;
/** 靴の絵の大きさ（絵の座標。幅・長さ）。幅とつま先は判定の矩形に合わせ、かかとは手前へ少し長い（かかと側の余りは踏んだことにしない） */
const ART = Object.freeze({ w: 43, h: 78 });
/** 靴底の単位での長さ・幅（sole-outline.js の輪郭） */
const SOLE_LENGTH = 1.71;
const SOLE_WIDTH = 0.65;
/** この回数踏むと、靴底の濃さが最大になる */
const STAINED = 5;
const SHADE = 'rgba(0, 0, 0, 0.22)';

/**
 * @typedef {{ x: number, y: number }} Pt 画面の点 [px]
 * @typedef {object} ShoePose 靴 1 足の画面上の形
 * @property {number} adv 前後の出入り（-1〜1。+1 は前＝奥へ出ている）
 * @property {Pt} toe つま先の中央（判定の奥の縁の高さ）
 * @property {Pt} heel かかとの中央（判定の手前の縁の高さ）
 * @property {Pt} center 靴の中心
 * @property {number} width 靴の幅 [px]（中ほどの床の透視）
 */

/**
 * 床の点（横 x・目からの奥行き dz）を画面へ写す。dz は 0.5m 以上なので null にはならない。
 * @param {number} x @param {number} dz @returns {Pt}
 */
function toScreen(x, dz) {
  const p = project(x, dz);
  return { x: p?.sx ?? 0, y: p?.sy ?? 0 };
}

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
 * 靴 1 足の画面上の形。判定の矩形と同じ奥行き（足の点 ± depthHalf）・幅（shoeWidth）を、床の透視で写す。
 * 前後の出入り adv は奥行きを ±ADV_M だけずらす（判定は動かさない。見た目の歩きだけ）。純粋関数。
 * @param {number} depth 足の点の奥行き [m]
 * @param {number} adv 前後の動き（-1〜1）
 * @param {-1 | 1} side -1 が左の靴、+1 が右の靴
 * @returns {ShoePose}
 */
function shoePose(depth, adv, side) {
  const shift = adv * ADV_M;
  const far = depth + STEP_ZONE.depthHalf + shift; // つま先＝奥の縁
  const near = depth - STEP_ZONE.depthHalf + shift; // かかと＝手前の縁
  const cx = side * STEP_ZONE.shoeGap;
  const mid = (far + near) / 2;
  return {
    adv,
    toe: toScreen(cx, far),
    heel: toScreen(cx, near),
    center: toScreen(cx, mid),
    width: (STEP_ZONE.shoeWidth * CAMERA.lateralScale) / mid,
  };
}

/**
 * 左右の靴の形（[左, 右]）。歩いていない間は中心線に対して対称。純粋関数。
 * @param {{ footOffset?: number, z: number }} player
 * @returns {ShoePose[]}
 */
export function shoePoses(player) {
  const depth = footDepth(player);
  const swing = stepSwing(player.z);
  return [shoePose(depth, swing.left, -1), shoePose(depth, swing.right, 1)];
}

/** 踏んだ回数に応じた濃さ（きれいなうちは淡く、踏むほど濃い。0.5〜1） @param {number} stepped */
export function inkOf(stepped) {
  return 0.5 + 0.5 * Math.min(1, stepped / STAINED);
}

/** 靴 1 足（前に出た靴は少し浮いて大きく見える）。絵は足跡と同じ靴底（sole-art.js） @param {CanvasRenderingContext2D} ctx @param {ShoePose} pose @param {{ foot: number, ink: number, trait: import('../../core/sole-trait.js').SoleTrait }} o */
function paintShoe(ctx, pose, { foot, ink, trait }) {
  const up = Math.max(0, pose.adv);
  const grow = 1 + up * 0.05;
  const k = pose.width / ART.w;
  const unit = (ART.h * k * grow) / SOLE_LENGTH; // 靴底の単位（長さ 約 1.7）を、絵の長さに合わせる
  ctx.save();
  ctx.translate(pose.center.x, pose.toe.y + (ART.h / 2) * k - up * 5);
  ctx.scale(unit * (foot ? 1 : -1), unit); // 靴底は右足の形。左足は反転
  paintSole(ctx, { mode: 'line', color: UI_COLOR.ink, trait, ink, lod: lodOf(unit * SOLE_WIDTH) });
  ctx.restore();
}

/** 接地の影 @param {CanvasRenderingContext2D} ctx @param {ShoePose} pose */
function paintShadow(ctx, pose) {
  const k = pose.width / ART.w;
  ctx.fillStyle = SHADE;
  ctx.beginPath();
  ctx.ellipse(pose.center.x, pose.toe.y + (ART.h - 5) * k, 24 * k, 7 * k, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 自分の靴を描く（影を先に、靴をそのあとに）。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawToes(ctx, state) {
  const poses = shoePoses(state.player);
  for (const pose of poses) paintShadow(ctx, pose);
  const ink = inkOf(state.player.stepped);
  const trait = traitOf(state.seed);
  poses.forEach((pose, foot) => paintShoe(ctx, pose, { foot, ink, trait }));
}
