// 足元の踏む判定の範囲（半径 0.25m）を、床の上の薄い楕円の輪郭で描く。中心は足の点（靴が立つ床）、大きさは足の奥行きで決まる。
// scene.js で床の後・物の前に描く。縦は床の見え方に合わせて潰す（見え方の約束であり、正確な奥行きの投影ではない）。
import { CAMERA } from '../core/constants.js';
import { GRAY } from './floor.js';
import { footSpot } from './toes.js';

/** 踏む判定の半径 [m]。sim.js の STEP_RADIUS と同じ値（sim.js は担当外のため、値をここに写す） */
const STEP_RADIUS_M = 0.25;
/** 床の縦の潰し率（item.js と同じ見え方） */
const FLOOR_SQUASH = 0.6;
/** 輪郭の不透明度（薄く、床の物を隠さない） */
const ALPHA = 0.35;

/**
 * 踏む範囲の楕円の位置と半径 [px]（純粋関数）。cx・cy は楕円の中心（足の点）、rx・ry は横と縦の半径。
 * @param {{ footOffset?: number }} player
 * @returns {{ cx: number, cy: number, rx: number, ry: number }}
 */
export function stepZoneGeometry(player) {
  const spot = footSpot(player);
  const rx = (STEP_RADIUS_M * CAMERA.lateralScale) / spot.depth;
  return { cx: spot.x, cy: spot.y, rx, ry: rx * FLOOR_SQUASH };
}

/**
 * 踏む範囲の輪郭を 1 つ描く（塗りはしない）。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ footOffset?: number }} player
 */
export function drawStepZone(ctx, player) {
  const g = stepZoneGeometry(player);
  ctx.save();
  ctx.globalAlpha = ALPHA;
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
