// 曲がるコースの床・ホーム端・天井照明を描く（描画だけ）。通路（zone corridor）の床は左右の壁のあいだだけ。
// 線路側の溝・段差・レールは track.js（床より先に描き、床が上から覆う）。
import { CAMERA, CORRIDOR, DEFAULT_TUNABLES, PLATFORM, SCREEN } from '../core/constants.js';
import { toCamera, zoneAt } from '../core/course.js';
import { blurForDepth } from '../core/focus.js';
import { project } from '../core/perspective.js';
import { drawCeilingLights, drawReflections } from './ceiling-lights.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter } from './sprites.js';
import { drawTrackBed, drawTrackEdge, edgeLine, fillStrip, NEAR_M } from './track.js';
import { cutsFrom } from './walls.js';

/** 目の前から描き始める距離 [m]（線路と同じ NEAR_M。画面の下端まで床を塗る）、前方の描く範囲 [m]（dz = 40）。点の間隔は walls.js の cutsFrom（曲がりの近くは細かい） */
const NEAR_S = NEAR_M;
const FAR_S = 40;
/** 通路の床の色（GRAY.floor より少し暗い） */ const CORRIDOR_FLOOR = '#cfcfcf';

/** 擦れ跡：長さ [m]、1フレームの上限、形の種類数、不透明度、これより小さい [px] は描かない */
const SCUFF = Object.freeze({ minLen: 0.25, maxLen: 0.6, max: 60, variants: 4, alpha: 0.7, minPx: 1.5 });
/** 歩ける床の横の範囲 [m]（点字ブロックの外側から右端まで） */
const WALK_X = [PLATFORM.trackEdgeX + PLATFORM.tactileWidth, PLATFORM.rightX];

/**
 * 区切りの間ごとの区間の種類を、同じ種類の連続した範囲にまとめる（点の添字 from〜to）。
 * 区間の種類は区切りの間の中央で決める（walls.js の帯と同じ）。
 * @param {import('../core/types.js').Course} course
 * @param {number[]} cuts 区切りの弧長
 * @returns {{ from: number, to: number, zone: 'platform' | 'corridor' }[]}
 */
function zoneRuns(course, cuts) {
  /** @type {(i: number) => 'platform' | 'corridor'} */
  const zoneOf = (i) => zoneAt(course, (cuts[i] + cuts[i + 1]) / 2);
  const runs = [];
  for (let i = 1, from = 0; i < cuts.length; i++) {
    if (i < cuts.length - 1 && zoneOf(i) === zoneOf(from)) continue;
    runs.push({ from, to: i, zone: zoneOf(from) });
    from = i;
  }
  return runs;
}

/**
 * 床を区間ごとに塗る（ホームは縁〜点字〜右端の帯、通路は左右の壁のあいだ）。溝は先に描いてあること。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof zoneRuns>} runs
 * @param {ReturnType<typeof edgeLine>[]} lines 縁・点字の端・右端・通路の左壁・通路の右壁の点列
 */
function drawFloorRuns(ctx, runs, [trackEdge, tactileEnd, rightEdge, leftWall, rightWall]) {
  for (const { from, to, zone } of runs) {
    /** @type {<T>(line: T[]) => T[]} */ const part = (line) => line.slice(from, to + 1);
    if (zone === 'corridor') {
      fillStrip(ctx, part(leftWall), part(rightWall), CORRIDOR_FLOOR);
    } else {
      fillStrip(ctx, part(trackEdge), part(tactileEnd), GRAY.edge);
      fillStrip(ctx, part(tactileEnd), part(rightEdge), GRAY.floor);
      drawTrackEdge(ctx, part(trackEdge));
    }
  }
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

/** 曲がるコースの床・ホーム端・天井照明を描く。線路側の溝は床より先に描く。通路の床は左右の壁のあいだだけ。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../core/types.js').WorldState>} state @param {number} [blurStrength] 擦れ跡のぼかしの強さ（調整値 blurStrength） */
export function drawCourseFloor(ctx, state, blurStrength = DEFAULT_TUNABLES.blurStrength) {
  const eye = { s: state.player.z, x: state.player.x };
  ctx.fillStyle = GRAY.wall;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = GRAY.ceil;
  ctx.fillRect(0, 0, SCREEN.width, CAMERA.horizonY);
  drawCeilingLights(ctx, state, eye);

  const e1 = PLATFORM.trackEdgeX;
  const cuts = cutsFrom(state.course, eye.s, NEAR_S, FAR_S);
  const runs = zoneRuns(state.course, cuts);
  // 溝・側面・枕木・レールを、ホームの床より先に全部描く（床が上から覆う）
  for (const { from, to, zone } of runs) {
    if (zone === 'platform') drawTrackBed(ctx, state.course, eye, cuts.slice(from, to + 1));
  }
  const xs = [e1, e1 + PLATFORM.tactileWidth, PLATFORM.rightX, CORRIDOR.leftX, CORRIDOR.rightX];
  drawFloorRuns(
    ctx,
    runs,
    xs.map((x) => edgeLine(state.course, eye, x, cuts)),
  );
  drawReflections(ctx, state, eye);
  drawScuffs(ctx, state, eye, blurStrength);
}
