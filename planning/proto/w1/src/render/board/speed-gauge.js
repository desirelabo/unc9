// 右端の速さの目盛り：縦の電光板。光っている高さが速さ、明るい帯が今の位置。長さは指の移動距離（BRAKE.fullPx）と同じ。
import { BRAKE, THUMB_ZONE_TOP } from '../../core/constants.js';
import { clamp } from '../../core/math.js';
import { LAMP } from '../ui/ui-tokens.js';
import { copy } from './board-copy.js';
import { createGrid, fill } from './dot-grid.js';
import { drawPlate, paintLit, paintUnlit } from './dot-paint.js';

const [D, COLS] = [3.8, 6];
const ROWS = Math.round(BRAKE.fullPx / D);
const AT = Object.freeze({ x: 356, y: THUMB_ZONE_TOP + 19, d: D });
const RIM = 5;
const LABEL = Object.freeze({ w: 48, h: 27, gap: 10 });

/** 目盛りの盤（上端が速さ 1、下端が 0） @param {number} level 0〜1 */
export function gaugeGrid(level) {
  const g = createGrid(COLS, ROWS);
  const knob = Math.round((1 - clamp(level, 0, 1)) * (ROWS - 1));
  for (let y = knob + 2; y < ROWS; y++) if (y % 2) fill(g, [1, y, COLS - 2, 1]);
  fill(g, [0, knob - 1, COLS, 3]);
  return { grid: g, knob };
}

/** @param {number} level */
export const speedLabel = (level) => (level < 0.02 ? copy('gauge.stopped') : String(Math.round(level * 100)));

/** @param {CanvasRenderingContext2D} ctx @param {number} level 速さレバー 0〜1 */
export function drawSpeedGauge(ctx, level) {
  const { grid, knob } = gaugeGrid(level);
  const bottom = AT.y + ROWS * D;
  ctx.fillStyle = LAMP.face;
  ctx.fillRect(AT.x - RIM, AT.y - RIM, COLS * D + RIM * 2, ROWS * D + RIM * 2);
  paintUnlit(ctx, grid, AT);
  paintLit(ctx, grid, AT);
  const y = clamp(AT.y + knob * D - LABEL.h / 2, AT.y - RIM, bottom - LABEL.h + RIM);
  drawPlate(ctx, { x: AT.x - LABEL.gap - LABEL.w, y, w: LABEL.w, h: LABEL.h }, speedLabel(level));
}
