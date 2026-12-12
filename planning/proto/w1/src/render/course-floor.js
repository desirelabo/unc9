// 曲がるコースの床・ホーム端・天井照明を描く（描画だけ）。通路（zone corridor）の床は左右の壁のあいだだけ。
import { CAMERA, CORRIDOR, DEFAULT_TUNABLES, PLATFORM, SCREEN } from '../core/constants.js';
import { toCamera, zoneAt } from '../core/course.js';
import { blurForDepth } from '../core/focus.js';
import { project } from '../core/perspective.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter } from './sprites.js';
import { cutsFrom } from './walls.js';

/** 目の前から描き始める距離 [m]（floor.js の dz = 1）、前方の描く範囲 [m]（dz = 40）。点の間隔は walls.js の cutsFrom（曲がりの近くは細かい） */
const NEAR_S = 1;
const FAR_S = 40;
/** 線路側の床の左端 [m]（floor.js の -8 と同じ。画面の左へ伸ばす） */
const TRACK_FAR_X = -8;
/** 通路の床の色（GRAY.floor より少し暗い） */ const CORRIDOR_FLOOR = '#cfcfcf';

/** 天井の照明（floor.js の LIGHT と同じ形。3m おきに、手前から奥へ並ぶ） */
const LIGHT = Object.freeze({ every: 3, length: 0.6, halfWidth: 0.5, far: 30 });
/** 擦れ跡：長さ [m]、1フレームの上限、形の種類数、不透明度、これより小さい [px] は描かない */
const SCUFF = Object.freeze({ minLen: 0.25, maxLen: 0.6, max: 60, variants: 4, alpha: 0.7, minPx: 1.5 });
/** 歩ける床の横の範囲 [m]（点字ブロックの外側から右端まで） */
const WALK_X = [PLATFORM.trackEdgeX + PLATFORM.tactileWidth, PLATFORM.rightX];
/** 照明の映り込み：照明の真下の楕円の半径 [m]（奥行き・横）と不透明度 */
const REFLECT = Object.freeze({ along: 0.7, across: 0.9, alpha: 0.15 });

/** 横位置 x の線を、区切りの弧長 cuts ごとにたどった画面上の点列（手前すぎる点は null）。 @param {import('../core/types.js').Course} course @param {{ s: number, x: number }} eye @param {number} x @param {number[]} cuts @returns {(ReturnType<typeof project>)[]} */
function edgeLine(course, eye, x, cuts) {
  return cuts.map((s) => {
    const c = toCamera(course, eye, s, x);
    return project(c.x, c.dz);
  });
}

/** 床を区間の種類ごとに塗る（同じ種類の連続した範囲は 1 つの面）。区間の種類は区切りの間の中央で決める（walls.js の帯と同じ）。platform は線路〜床の帯、corridor は左右の壁のあいだだけ。 @param {CanvasRenderingContext2D} ctx @param {import('../core/types.js').Course} course @param {number[]} cuts 区切りの弧長 @param {ReturnType<typeof edgeLine>[]} lines 線路の奥・線路の端・点字の端・右端・通路の左壁・通路の右壁の点列 */
function drawFloorRuns(ctx, course, cuts, [far, trackEdge, tactileEnd, rightEdge, leftWall, rightWall]) {
  /** @type {(i: number) => string} */
  const zoneOf = (i) => zoneAt(course, (cuts[i] + cuts[i + 1]) / 2);
  for (let i = 1, from = 0; i < far.length; i++) {
    if (i < far.length - 1 && zoneOf(i) === zoneOf(from)) continue;
    /** @type {<T>(line: T[]) => T[]} */ const part = (line) => line.slice(from, i + 1);
    if (zoneOf(from) === 'corridor') {
      fillStrip(ctx, part(leftWall), part(rightWall), CORRIDOR_FLOOR);
    } else {
      fillStrip(ctx, part(far), part(trackEdge), GRAY.track);
      fillStrip(ctx, part(trackEdge), part(tactileEnd), GRAY.edge);
      fillStrip(ctx, part(tactileEnd), part(rightEdge), GRAY.floor);
    }
    from = i;
  }
}

/** 2 本の線のあいだを塗る。両方の点がそろう区間だけを使う。 @param {CanvasRenderingContext2D} ctx @param {ReturnType<typeof edgeLine>} near @param {ReturnType<typeof edgeLine>} far @param {string} color */
function fillStrip(ctx, near, far, color) {
  const idx = near.map((_, i) => i).filter((i) => near[i] && far[i]);
  if (idx.length < 2) return;
  ctx.beginPath();
  idx.forEach((i, k) => {
    const p = near[i];
    if (!p) return;
    if (k === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  for (let k = idx.length - 1; k >= 0; k--) {
    const p = far[idx[k]];
    if (p) ctx.lineTo(p.sx, p.sy);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** 天井の照明の 1 つ（s0 から length m の細長い光）の四隅を画面に置く。手前 1m より近い隅があれば null。 @param {Readonly<import('../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye @param {number} s0 @returns {{ sx: number, sy: number }[] | null} */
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

/** 天井の照明を奥から手前へ描く（天井は床を地平線で折り返した面として投影する）。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye */
function drawCeilingLights(ctx, state, eye) {
  const first = Math.ceil(eye.s / LIGHT.every) * LIGHT.every;
  ctx.fillStyle = GRAY.light;
  for (let s0 = first; s0 <= first + LIGHT.far; s0 += LIGHT.every) {
    const quad = lightQuad(state, eye, s0);
    if (!quad) continue;
    ctx.beginPath();
    quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
}

/** 中心線上の弧長 s の床に、照明の楕円（半径 REFLECT）を 16 点で置く。手前すぎる点があれば null。 @param {Readonly<import('../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye @param {number} s @returns {{ sx: number, sy: number }[] | null} */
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

/** 天井照明の真下の床に、照明の柔らかい映り込み（不透明度 0.15 の明るい楕円）を描く。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye */
function drawReflections(ctx, state, eye) {
  const first = Math.ceil(eye.s / LIGHT.every) * LIGHT.every;
  ctx.save();
  ctx.globalAlpha = REFLECT.alpha;
  ctx.fillStyle = GRAY.white;
  for (let s0 = first; s0 <= first + LIGHT.far; s0 += LIGHT.every) {
    const pts = ellipseOnFloor(state, eye, s0 + LIGHT.length / 2);
    if (!pts) continue;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** 0 以上 1 未満の値を、整数の組から決まる値として返す（同じ入力なら同じ値）。 @param {number} a @param {number} b @returns {number} */
function hash01(a, b) {
  const f = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return f - Math.floor(f);
}

/** マス cell（弧長 cell〜cell+1）の擦れ跡（0〜2 個）。位置・形・向きは番号とシードから決まる。 @param {number} cell @param {number} seed @returns {{ z: number, x: number, variant: number, len: number, angle: number }[]} */
function scuffsInCell(cell, seed) {
  /** @type {(k: number, i: number) => number} */
  const rnd = (k, i) => hash01(cell * 4 + k, seed * 16 + i);
  const marks = [];
  for (let k = 0; k < Math.floor(rnd(0, 0) * 3); k++) {
    marks.push({
      z: cell + rnd(k, 1),
      x: WALK_X[0] + rnd(k, 2) * (WALK_X[1] - WALK_X[0]),
      variant: Math.floor(rnd(k, 3) * SCUFF.variants),
      len: SCUFF.minLen + rnd(k, 4) * (SCUFF.maxLen - SCUFF.minLen),
      angle: rnd(k, 5) - 0.5,
    });
  }
  return marks;
}

/** 形の種類ごとの楕円 [dx, dy, rx, ry]（長さ s に掛ける）。薄い筋（3・4 番目）を含む */
const SCUFF_BLOBS = [[[0, 0, 0.5, 0.12]], [[0, 0, 0.3, 0.2]], [[0, 0, 0.5, 0.04]], [[0.1, 0.03, 0.4, 0.05]]];

/** 擦れ跡の絵を形の種類ごとに登録する（ぼかしは sprites.js が掛ける）。色は薄い灰色（足跡より薄い） */
for (let v = 0; v < SCUFF.variants; v++) {
  registerPainter(`scuff${v}`, {
    bounds: (size) => ({ l: size / 2 + 1, r: size / 2 + 1, u: size * 0.35 + 1, d: size * 0.35 + 1 }),
    paint: (ctx, size) => {
      ctx.fillStyle = GRAY.line;
      ctx.beginPath();
      for (const [dx, dy, rx, ry] of SCUFF_BLOBS[v]) {
        ctx.ellipse(dx * size, dy * size, rx * size, ry * size, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    },
  });
}

/** 床の擦れ跡を手前から描く（上限まで）。同じ場所は毎フレーム同じ見た目になる。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../core/types.js').WorldState>} state @param {{ s: number, x: number }} eye @param {number} strength ぼかしの強さ */
function drawScuffs(ctx, state, eye, strength) {
  const marks = [];
  for (let cell = Math.floor(eye.s + NEAR_S); cell <= Math.floor(eye.s + FAR_S); cell++) {
    marks.push(...scuffsInCell(cell, state.seed).filter((m) => zoneAt(state.course, m.z) === 'platform'));
  }
  for (const m of marks.slice(0, SCUFF.max)) {
    const c = toCamera(state.course, eye, m.z, m.x);
    const p = project(c.x, c.dz);
    const size = p ? m.len * CAMERA.lateralScale * p.scale : 0;
    if (!p || size < SCUFF.minPx) continue;
    const blur = blurForDepth(c.dz, state.player.focus, strength);
    drawSprite(
      ctx,
      { kind: `scuff${m.variant}`, size, blur },
      { x: p.sx, y: p.sy, alpha: SCUFF.alpha, angle: m.angle },
    );
  }
}

/** 曲がるコースの床・ホーム端・天井照明を描く。通路の床は左右の壁のあいだだけ。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../core/types.js').WorldState>} state @param {number} [blurStrength] 擦れ跡のぼかしの強さ（調整値 blurStrength） */
export function drawCourseFloor(ctx, state, blurStrength = DEFAULT_TUNABLES.blurStrength) {
  const eye = { s: state.player.z, x: state.player.x };
  ctx.fillStyle = GRAY.wall;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = GRAY.ceil;
  ctx.fillRect(0, 0, SCREEN.width, CAMERA.horizonY);
  drawCeilingLights(ctx, state, eye);

  const e1 = PLATFORM.trackEdgeX;
  const xs = [TRACK_FAR_X, e1, e1 + PLATFORM.tactileWidth, PLATFORM.rightX, CORRIDOR.leftX, CORRIDOR.rightX];
  const cuts = cutsFrom(state.course, eye.s, NEAR_S, FAR_S);
  drawFloorRuns(
    ctx,
    state.course,
    cuts,
    xs.map((x) => edgeLine(state.course, eye, x, cuts)),
  );
  drawReflections(ctx, state, eye);
  drawScuffs(ctx, state, eye, blurStrength);
}
