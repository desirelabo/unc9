// 足元の踏む判定の範囲（半径 0.25m）を、床の上の薄い楕円の輪郭で描く。scene.js で床の後・物の前に描く。
// 判定の中心は足元（目の真下）で、画面の外・近すぎて描けない位置にある。そこで、つま先の絵が立つ床（1m 先）に、
// 同じ半径を画面に写して置く。縦は床の見え方に合わせて潰す（見え方の約束であり、正確な奥行きの投影ではない）。
import { CAMERA } from '../core/constants.js';
import { GRAY } from './floor.js';
import { TOE_LAYOUT } from './toes.js';

/** 踏む判定の半径 [m]。sim.js の STEP_RADIUS と同じ値（sim.js は担当外のため、値をここに写す） */
const STEP_RADIUS_M = 0.25;
/** つま先の絵が立つ床の奥行き [m]（この奥行きでの大きさで描く。画面の大きさ＝ lateralScale × 半径 / 奥行き） */
const REF_DEPTH_M = 1;
/** 床の縦の潰し率（item.js と同じ見え方） */
const FLOOR_SQUASH = 0.6;
/** 輪郭の不透明度（薄く、床の物を隠さない） */
const ALPHA = 0.35;

/**
 * 踏む範囲の楕円の位置と半径 [px]（純粋関数）。cx・cy は楕円の中心、rx・ry は横と縦の半径。
 * @returns {{ cx: number, cy: number, rx: number, ry: number }}
 */
export function stepZoneGeometry() {
  const rx = (STEP_RADIUS_M * CAMERA.lateralScale) / REF_DEPTH_M;
  return { cx: TOE_LAYOUT.x, cy: TOE_LAYOUT.y, rx, ry: rx * FLOOR_SQUASH };
}

/**
 * 踏む範囲の輪郭を 1 つ描く（塗りはしない）。状態は読まない。
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawStepZone(ctx) {
  const g = stepZoneGeometry();
  ctx.save();
  ctx.globalAlpha = ALPHA;
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
