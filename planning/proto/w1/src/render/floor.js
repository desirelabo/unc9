// 床・線路・点字ブロック（指揮役が用意する土台。T2 はこれを使う）
import { PLATFORM, SCREEN } from '../core/constants.js';
import { project } from '../core/perspective.js';

export const GRAY = Object.freeze({
  ceil: '#c4c4c4',
  wall: '#b0b0b0',
  floor: '#d6d6d6',
  line: '#bdbdbd',
  edge: '#a6a6a6',
  track: '#7a7a7a',
  crowd: '#8c8c8c',
  crowdLine: '#6a6a6a',
  trail: '#353535',
  sole: '#6e6e6e',
  black: '#111111',
  white: '#ffffff',
});

/**
 * 床の上の帯（X0〜X1、手前1m〜奥40m）を塗る。X は目からの相対位置
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x0 @param {number} x1 @param {string} color
 */
function band(ctx, x0, x1, color) {
  const pts = [project(x0, 1), project(x1, 1), project(x1, 40), project(x0, 40)];
  ctx.beginPath();
  pts.forEach((p, i) => (p && i === 0 ? ctx.moveTo(p.sx, p.sy) : p && ctx.lineTo(p.sx, p.sy)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [camX] 目（プレイヤー）の横位置 [m]。床はこの分だけ逆にずれて見える
 */
export function drawFloor(ctx, camX = 0) {
  ctx.fillStyle = GRAY.wall;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = GRAY.ceil;
  ctx.fillRect(0, 0, SCREEN.width, 215);
  const e = PLATFORM.trackEdgeX - camX;
  band(ctx, -8 - camX, e, GRAY.track);
  band(ctx, e, e + PLATFORM.tactileWidth, GRAY.edge);
  band(ctx, e + PLATFORM.tactileWidth, PLATFORM.rightX - camX, GRAY.floor);
}
