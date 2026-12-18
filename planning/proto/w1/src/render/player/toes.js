// 自分の靴（足の点に立つ、上から見た 2 足）。寸法は踏む判定の矩形（STEP_ZONE）と同じで、つま先＝奥の縁、かかと＝手前の縁。
// 寸法は床の透視（project）で出し、靴は画面へ直接描く（縦横を別々に実寸で写すため。拡大縮小の絵は使わない）。
// 靴底の縁は暗い線、甲は明るい面。接地の影は靴のすぐ下に濃く置く。ぼかしはかけない（床の物と同じくくっきり）。
// 歩くと左右が交互に前後へ小さく出入りする。カメラ・床・人は揺らさない。
import { CAMERA, STEP_ZONE, SCREEN } from '../../core/constants.js';
import { footDepth } from '../../core/foot.js';
import { project } from '../../core/perspective.js';

/** 歩きで片足が前後に出入りする最大量 [m]（左右は反対向き） */
const ADV_M = 0.04;
/** 歩行の周期 [m]（この距離で左右が 1 往復する） */
const STRIDE_M = 0.7;
/** 前に出た靴を、わずかに薄くして明るく見せる分（最大の割合） */
const ADV_FADE = 0.15;
/** 接地の影：中心の不透明度（外へ向かって 0）。楕円の横の半径（靴の幅に対する比）・縦の半径と位置（靴の長さに対する比） */
const SHADOW_ALPHA = 0.55;
const SHADOW = Object.freeze({ rx: 0.95, ry: 0.2, dy: 0.36 });
/**
 * 靴底の外形（上から見た形。正規化：u は横 −1〜1、v は奥行き 0（つま先）〜1（かかと））。
 * つま先は丸く広め、かかとは少し細い。
 * @type {[number, number][]}
 */
const SOLE = [
  [-0.45, 0],
  [0.45, 0],
  [0.8, 0.05],
  [0.98, 0.2],
  [1, 0.4],
  [0.95, 0.6],
  [0.85, 0.8],
  [0.7, 0.93],
  [0.5, 1],
  [-0.5, 1],
  [-0.7, 0.93],
  [-0.85, 0.8],
  [-0.95, 0.6],
  [-1, 0.4],
  [-0.98, 0.2],
  [-0.8, 0.05],
];
/** 甲の位置（靴底の内側）：横は 0.9 倍（縁の黒が靴底の半分の太さ）、奥行きは縁を薄く残して詰める */
/** @param {number} u @param {number} v @returns {[number, number]} */
const upperAt = (u, v) => [u * 0.9, 0.035 + v * 0.93];
/** 甲（靴底の内側の明るい面） */
const UPPER = SOLE.map(([u, v]) => upperAt(u, v));
/** つま先の丸いゴムの段差：つま先の丸みに沿った浅い曲線（中央がつま先寄り）。点は [u, v] */
const RUBBER = Object.freeze(
  [-0.75, -0.4, 0, 0.4, 0.75].map((u) => /** @type {[number, number]} */ ([u, 0.2 + 0.12 * u * u])),
);
/** 靴ひもの短い線 3 本の位置（v）と、横の長さ（±LACE_U） */
const LACES_V = Object.freeze([0.42, 0.56, 0.7]);
const LACE_U = 0.3;

/**
 * @typedef {{ x: number, y: number }} Pt 画面の点 [px]
 * @typedef {object} ShoePose 靴 1 足の画面上の形
 * @property {number} adv 前後の出入り（-1〜1。+1 は前＝奥へ出ている）
 * @property {number} alpha 不透明度（前に出た靴は薄く）
 * @property {Pt[]} sole 靴底の外形（閉じた順）
 * @property {Pt[]} upper 甲の明るい面（閉じた順）
 * @property {[Pt, Pt][]} laces 靴ひもの短い線（両端）
 * @property {Pt[]} rubber つま先の丸いゴムの段差（奥へ丸く反る線）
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
  const hw = STEP_ZONE.shoeWidth / 2;
  /** @param {number} u @param {number} v 靴の点（u 横、v 奥行き 0＝つま先〜1＝かかと） */
  const at = (u, v) => toScreen(cx + u * hw, far - v * (far - near));
  const mid = (far + near) / 2;
  return {
    adv,
    alpha: 1 - ADV_FADE * Math.max(0, adv),
    sole: SOLE.map(([u, v]) => at(u, v)),
    upper: UPPER.map(([u, v]) => at(u, v)),
    laces: LACES_V.map((v) => /** @type {[Pt, Pt]} */ ([at(-LACE_U, v), at(LACE_U, v)])),
    rubber: RUBBER.map(([u, v]) => at(...upperAt(u, v))),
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

/**
 * 靴の下の接地の影（黒の柔らかい楕円。中心が濃く、外へ向かって 0）。靴の輪郭より少し大きく、靴のすぐ下に置く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ShoePose} pose
 */
function drawShadow(ctx, pose) {
  const len = pose.heel.y - pose.toe.y;
  ctx.save();
  ctx.translate(pose.center.x, pose.center.y + SHADOW.dy * len);
  ctx.scale(SHADOW.rx * pose.width, SHADOW.ry * len);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0, 0, 0, ${SHADOW_ALPHA})`);
  g.addColorStop(0.7, `rgba(0, 0, 0, ${SHADOW_ALPHA * 0.8})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Pt[]} pts
 */
function pathOf(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

/**
 * 靴 1 足を描く。靴底の縁は暗い線（外形を暗く塗る）、甲は明るい面（中央が明るく縁が暗い白黒の濃淡）、つま先のゴムの段差と靴ひもの線。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ShoePose} pose
 */
function paintShoe(ctx, pose) {
  const xs = pose.upper.map((p) => p.x);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  ctx.save();
  ctx.globalAlpha = pose.alpha;
  pathOf(ctx, pose.sole);
  ctx.fillStyle = '#1e1e1e';
  ctx.fill();
  pathOf(ctx, pose.upper);
  const g = ctx.createLinearGradient(left, 0, right, 0);
  g.addColorStop(0, '#7a7a7a');
  g.addColorStop(0.5, '#f2f2f2');
  g.addColorStop(1, '#7a7a7a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  for (const [a, b] of pose.laces) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.strokeStyle = '#5a5a5a';
  ctx.lineWidth = 0.6;
  ctx.stroke();
  ctx.beginPath();
  pose.rubber.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}

/**
 * 自分の靴を描く（影を先に、靴をそのあとに）。ぼかしはかけない。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').Tunables} _tunables 呼び出し側（scene.js）の形を保つため受け取る。ぼかしは使わないので読まない
 */
export function drawToes(ctx, state, _tunables) {
  const poses = shoePoses(state.player);
  for (const pose of poses) drawShadow(ctx, pose);
  for (const pose of poses) paintShoe(ctx, pose);
}
