// 天井の照明と、その真下の床の映り込みを描く。照明の位置は素数の差の間隔（純粋関数の lightPositions）。
import { CAMERA, SCREEN } from '../../core/constants.js';
import { toCamera } from '../../core/course.js';
import { project } from '../../core/perspective.js';
import { GRAY } from '../shared/grays.js';

/** 照明の並びの 1 周期 [m]。2〜31 の素数 11 個を 1 周期に収める。周期の継ぎ目（29 → 30）の間隔は 1 になる。周期を 30m にしたのは、天井照明の見える範囲（LIGHT.far）と同じ長さで、画面の中に必ず 1 周期分が入るため */
const PERIOD = 30;
/** 素数 1 つ分の長さ [m]。照明の位置は (p − 2) × UNIT。素数の差 1 が 1m の間隔になる。3m 間隔（旧）と同じ密さになるよう、平均は約 2.7m */
const UNIT = 1.0;
/** 周期の中の素数（2 から 31 まで）。照明はこの番号どおりの位置に置く */
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
/** 周期の中の照明の位置 [m]（0, 1, 3, 5, 9, 11, 15, 17, 21, 27, 29） */
const SLOTS = PRIMES.map((p) => (p - 2) * UNIT);

/** 天井の照明の形（長さ [m]、半幅 [m]）と、見える範囲 [m]（この先の照明は描かない） */
const LIGHT = Object.freeze({ length: 0.6, halfWidth: 0.5, far: 30 });
/** 照明の映り込み：照明の真下の楕円の半径 [m]（奥行き・横）と不透明度。カメラを正しい透視にして照明の楕円が大きくなりすぎたので、半径は前の半分・不透明度は 0.15 → 0.1 */
export const REFLECT = Object.freeze({ along: 0.35, across: 0.45, alpha: 0.1 });

/**
 * 弧長 from〜to [m] にある照明の位置（照明の手前端の s）を、奥へ向かう順に返す。
 * 範囲は from 以上・to 未満（to 上の照明は次の範囲に属する）。同じ範囲なら同じ結果。
 * @param {number} from
 * @param {number} to
 * @returns {number[]}
 */
export function lightPositions(from, to) {
  const out = [];
  for (let base = Math.floor(from / PERIOD) * PERIOD; base < to; base += PERIOD) {
    for (const off of SLOTS) {
      const s = base + off;
      if (s >= from && s < to) out.push(s);
    }
  }
  return out;
}

/** 天井の照明の 1 つ（s0 から length m の細長い光）の四隅を画面に置く。手前 1m より近い隅があれば null。 @param {Readonly<import('../../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye @param {number} s0 @returns {{ sx: number, sy: number }[] | null} */
function lightQuad(state, eye, s0) {
  const h = LIGHT.halfWidth;
  const corners = [
    [s0, -h],
    [s0, h],
    [s0 + LIGHT.length, h],
    [s0 + LIGHT.length, -h],
  ];
  const quad = [];
  for (const [s, x] of corners) {
    const c = toCamera(state.course, eye, s, x);
    if (c.dz < 1) return null;
    quad.push({
      sx: SCREEN.width / 2 + (c.x * CAMERA.lateralScale) / c.dz,
      sy: CAMERA.horizonY - CAMERA.horizonY / c.dz,
    });
  }
  return quad;
}

/** 天井の照明を奥から手前へ描く（天井は床を地平線で折り返した面として投影する）。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye */
export function drawCeilingLights(ctx, state, eye) {
  ctx.fillStyle = GRAY.light;
  for (const s0 of lightPositions(eye.s, eye.s + LIGHT.far)) {
    const quad = lightQuad(state, eye, s0);
    if (!quad) continue;
    ctx.beginPath();
    quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
}

/** 中心線上の弧長 s の床に、照明の楕円（半径 REFLECT）を 16 点で置く。手前すぎる点があれば null。 @param {Readonly<import('../../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye @param {number} s @returns {{ sx: number, sy: number }[] | null} */
function ellipseOnFloor(state, eye, s) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const c = toCamera(state.course, eye, s + REFLECT.along * Math.cos(t), REFLECT.across * Math.sin(t));
    const p = project(c.x, c.dz);
    if (!p) return null;
    pts.push(p);
  }
  return pts;
}

/** 天井照明の真下の床に、照明の柔らかい映り込み（不透明度 0.1 の明るい楕円）を描く。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye */
export function drawReflections(ctx, state, eye) {
  ctx.save();
  ctx.globalAlpha = REFLECT.alpha;
  ctx.fillStyle = GRAY.white;
  for (const s0 of lightPositions(eye.s, eye.s + LIGHT.far)) {
    const pts = ellipseOnFloor(state, eye, s0 + LIGHT.length / 2);
    if (!pts) continue;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
