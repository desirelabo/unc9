// 床・線路・点字ブロック（指揮役が用意する土台。T2 はこれを使う）
import { CAMERA, PLATFORM, SCREEN } from '../core/constants.js';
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
  light: '#e8e8e8',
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

/** 天井の照明：3m おきの細長い光。歩くと手前へ流れ、前に進んでいる感覚を出す */
const LIGHT = Object.freeze({
  every: 3,
  length: 0.6,
  halfWidth: 0.5,
  ceilingScale: CAMERA.horizonY,
  far: 30,
});

/**
 * 天井の照明を奥から手前へ描く。天井は床を地平線で折り返した面として投影する。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} camX
 * @param {number} camZ
 */
function drawCeilingLights(ctx, camX, camZ) {
  const first = Math.ceil(camZ / LIGHT.every) * LIGHT.every;
  const up = (/** @type {number} */ dz) => CAMERA.horizonY - LIGHT.ceilingScale / dz;
  const side = (/** @type {number} */ x, /** @type {number} */ dz) =>
    SCREEN.width / 2 + ((x - camX) * CAMERA.lateralScale) / dz;
  ctx.fillStyle = GRAY.light;
  for (let z = first + LIGHT.far; z >= first; z -= LIGHT.every) {
    const d0 = z - camZ;
    const d1 = d0 + LIGHT.length;
    if (d0 < 1) continue;
    ctx.beginPath();
    ctx.moveTo(side(-LIGHT.halfWidth, d0), up(d0));
    ctx.lineTo(side(LIGHT.halfWidth, d0), up(d0));
    ctx.lineTo(side(LIGHT.halfWidth, d1), up(d1));
    ctx.lineTo(side(-LIGHT.halfWidth, d1), up(d1));
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [camX] 目（プレイヤー）の横位置 [m]。床はこの分だけ逆にずれて見える
 * @param {number} [camZ] 目の奥行き位置 [m]。天井の照明がこの分だけ手前へ流れる
 */
export function drawFloor(ctx, camX = 0, camZ = 0) {
  ctx.fillStyle = GRAY.wall;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = GRAY.ceil;
  ctx.fillRect(0, 0, SCREEN.width, CAMERA.horizonY);
  drawCeilingLights(ctx, camX, camZ);
  const e = PLATFORM.trackEdgeX - camX;
  band(ctx, -8 - camX, e, GRAY.track);
  band(ctx, e, e + PLATFORM.tactileWidth, GRAY.edge);
  band(ctx, e + PLATFORM.tactileWidth, PLATFORM.rightX - camX, GRAY.floor);
}
