// 床の物（本物 4 種と擬態）を白黒の結晶として描く絵。登録は item.js が行う。
// 凸の多面体を 8 コマ（45° ずつ）回す。切子面は 4 段の明暗、光に向いた一面だけ白く光らせる（きらめき）。擬態の手がかりは item-windows.js。
// 絵の座標：中心が原点。物の半径 1 単位 ＝ 絵の大きさ size × UNIT px。

import { paintCloud, paintFloaters } from './item-windows.js';

/** @typedef {import('../core/types.js').ItemKind} ItemKind */
/** @typedef {'far' | 'mid' | 'near'} Stage */
/** @typedef {{ pts: number[][], n: number[] }} Face */

/** 回転のコマ数（45° ずつ） */
export const FRAMES = 8;
/** 絵の段 [px]。画面上の大きさをこの段に丸めて作り置く（4 種 × 本物/擬態 2 × 8 コマ × 4 段 ＝ 256 ≦ 上限 300） */
export const LEVELS = Object.freeze([12, 32, 64, 128]);
/** 絵の段を切り替える画面上の大きさの閾値 [px]（MID_PX 未満は far、NEAR_PX 未満は mid、CLOSE_PX 未満は near(64)、以上は near(128)） */
const MID_PX = 10;
/** 奥行き約 2.5m（56 / 2.5 ≈ 22.4px）から near にして、足の位置（奥行き 1.25m・44.8px）より手前で手がかりを見せる */
const NEAR_PX = 22;
const CLOSE_PX = 96;

const TAU = Math.PI * 2;
const UNIT = 0.45; // 物の半径 1 単位の大きさ（絵の大きさに掛ける）
const TILT = 0.22; // 手前ほど画面で下に寄せる
const SQUASH = 0.9; // 床の見え方の縦の潰し
const EDGE = 0.04; // 縁の線の太さ（物の単位）
const CLOUD_COS = 0.6; // 曇りが見えるコマ：正面からの角の余弦がこれより大きいとき（8 コマのうち 3 コマ）

/** 切子面の明暗 4 段（白黒）。本物と擬態で同じ。違いは近距離の手がかりだけ。床（#d6d6d6）に埋もれないよう中間の灰色（明るい面 #c8c8c8・暗い面 #5a5a5a 程度）。白は縁・筋・きらめきに残す */
const SHADE = Object.freeze(['#5a5a5a', '#7e7e7e', '#a6a6a6', '#c8c8c8']);

/** @param {number[]} a @param {number[]} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {number[]} a @param {number[]} b */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** @param {number[]} v */
function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const VIEW = norm([0, -0.3, 1]); // 見る向き（少し上から）
const LIGHT = norm([-0.77, -0.48, 0.48]); // 光の向き（左上・手前）

/**
 * 形：rings は [y, 半径] の列（上から下）、N は周りの面の数、off は向きのずれ。すべて凸。
 * チョコは八角柱（角を切った箱）。四角柱だと、回ったコマで面の明暗が 2 段しか出ないため。
 */
// prettier-ignore
const SHAPE = Object.freeze({
  gem: { N: 6, off: 0, rings: [[-1, 0], [0, 0.72], [1, 0]] },
  choco: { N: 8, off: 0, rings: [[-0.5, 0.8], [0.5, 0.8]] },
  curry: { N: 10, off: 0, rings: [[-0.38, 0.4], [0, 0.92], [0.38, 0.4]] },
  acorn: { N: 8, off: 0, rings: [[-0.7, 0.3], [-0.1, 0.62], [0.5, 0.55], [0.95, 0.2]] },
});

/** コマ番号から回転の角度 θ [rad] @param {number} frame */
const thetaOf = (frame) => (frame * TAU) / FRAMES;

/** 曇りを描くコマかどうか（面に付いて回るので、正面に向くコマだけ見える） @param {number} frame */
export function cloudVisible(frame) {
  return Math.cos(thetaOf(frame)) > CLOUD_COS;
}

/** 角度 θ で回した、リング i の j 番目の頂点（横・上下・奥） @param {typeof SHAPE.gem} S @param {number} i @param {number} j @param {number} theta */
function vertex(S, i, j, theta) {
  const [y, r] = S.rings[i];
  const a = S.off + (TAU * j) / S.N + theta;
  return [r * Math.sin(a), y, r * Math.cos(a)];
}

/** 側面の面（リング i と i+1 のあいだ・j 番目）。法線は断面の傾きから出し、半径の外向きに合わせる @param {typeof SHAPE.gem} S @param {number} i @param {number} j @param {number} theta @returns {Face} */
function sideFace(S, i, j, theta) {
  const [y0, r0] = S.rings[i];
  const [y1, r1] = S.rings[i + 1];
  const am = S.off + (TAU * (j + 0.5)) / S.N + theta;
  const d = [Math.sin(am), 0, Math.cos(am)];
  const u = [Math.cos(am), 0, -Math.sin(am)];
  let n = norm(cross(u, [(r1 - r0) * d[0], y1 - y0, (r1 - r0) * d[2]]));
  if (dot(n, d) < 0) n = n.map((c) => -c);
  const j2 = (j + 1) % S.N;
  const pts = [
    vertex(S, i, j, theta),
    vertex(S, i, j2, theta),
    vertex(S, i + 1, j2, theta),
    vertex(S, i + 1, j, theta),
  ];
  return { pts, n };
}

/** 上または下のふた（半径のあるリング）。up は上が -1、下が +1 @param {typeof SHAPE.gem} S @param {number} ring @param {number} theta @param {number} up @returns {Face} */
function capFace(S, ring, theta, up) {
  const pts = Array.from({ length: S.N }, (_, j) => vertex(S, ring, j, theta));
  return { pts, n: [0, up, 0] };
}

/** 角度 θ で回したときの、見える面（視線に正対する面）。形は凸なので、奥の面は描かない @param {ItemKind} kind @param {number} theta @returns {Face[]} */
function facesAt(kind, theta) {
  const S = SHAPE[kind];
  const last = S.rings.length - 1;
  const faces = [];
  for (let i = 0; i < last; i++) for (let j = 0; j < S.N; j++) faces.push(sideFace(S, i, j, theta));
  if (S.rings[0][1] > 0) faces.push(capFace(S, 0, theta, -1));
  if (S.rings[last][1] > 0) faces.push(capFace(S, last, theta, 1));
  return faces.filter((f) => dot(f.n, VIEW) > 0);
}

/** 面の明暗の段（0〜3）。光の向きとの内積を 4 段に丸める @param {number[]} n */
function shadeOf(n) {
  const b = (dot(n, LIGHT) + 1) / 2;
  return Math.min(SHADE.length - 1, Math.floor(b * SHADE.length));
}

/** あるコマで見える面の明暗の段の集まり（チョコが白い箱に見えないことの確認に使う） @param {ItemKind} kind @param {number} frame */
export function shadesOfFrame(kind, frame) {
  return new Set(facesAt(kind, thetaOf(frame)).map((f) => shadeOf(f.n)));
}

/** 投影：3 次元の点を、絵の上下の見え方の単位へ @param {number[]} p */
const project = (p) => [p[0], (p[1] + TILT * p[2]) * SQUASH];

/** 光に最も向いた面（きらめく一面） @param {Face[]} faces */
const brightest = (faces) => faces.reduce((best, f) => (dot(f.n, LIGHT) > dot(best.n, LIGHT) ? f : best));

/** 面を 1 つ描く。きらめく一面は白く、そのほかは明暗の段の灰。中距離以上は縁を線で描く（光に向く縁は明るく、影の縁は暗く） @param {CanvasRenderingContext2D} ctx @param {Face} face @param {boolean} glint @param {boolean} outlined */
function paintFace(ctx, face, glint, outlined) {
  const [first, ...rest] = face.pts.map(project);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const p of rest) ctx.lineTo(p[0], p[1]);
  ctx.closePath();
  ctx.fillStyle = glint ? '#ffffff' : SHADE[shadeOf(face.n)];
  ctx.fill();
  if (!outlined) return;
  ctx.lineWidth = EDGE;
  ctx.strokeStyle = dot(face.n, LIGHT) > 0 ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.5)';
  ctx.stroke();
}

/** 内側の光：中心の明るい芯（薄い円を 2 つ重ねる） @param {CanvasRenderingContext2D} ctx */
function paintInner(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  for (const r of [0.42, 0.24]) {
    ctx.beginPath();
    ctx.arc(0, -0.05, r, 0, TAU);
    ctx.fill();
  }
}

/**
 * 近距離の擬態の手がかり。湯気とハエは結晶の上に浮いていて、どのコマも同じ場所（回らない）。
 * 曇りは面に付いて回るので、正面に向くコマだけ、正面の面（半径 0.5）の位置に描く。
 * @param {CanvasRenderingContext2D} ctx @param {number} frame
 */
function paintFake(ctx, frame) {
  paintFloaters(ctx);
  if (!cloudVisible(frame)) return;
  const a = thetaOf(frame);
  const [x, y] = project([0.5 * Math.sin(a), 0, 0.5 * Math.cos(a)]);
  paintCloud(ctx, x, y, Math.cos(a));
}

/** 結晶の絵 1 つ（種類・本物か擬態か・コマ・段階）を描く。size は描く大きさ [実画素]、基準点は中心。 @param {CanvasRenderingContext2D} ctx @param {number} size @param {{ kind: ItemKind, fake: boolean, frame: number, stage: Stage }} spec */
export function paintCrystal(ctx, size, spec) {
  const outlined = spec.stage !== 'far';
  ctx.scale(size * UNIT, size * UNIT);
  const faces = facesAt(spec.kind, thetaOf(spec.frame));
  const glint = brightest(faces);
  for (const f of faces) paintFace(ctx, f, f === glint, outlined);
  if (outlined) paintInner(ctx);
  if (spec.stage === 'near' && spec.fake) paintFake(ctx, spec.frame);
}

/** 画面上の大きさ [px] を、絵の段（LEVELS のどれか）に丸める @param {number} size */
export function levelOf(size) {
  if (size < MID_PX) return 12;
  if (size < NEAR_PX) return 32;
  return size < CLOSE_PX ? 64 : 128;
}

/** 絵の段から段階（遠景・中距離・近距離）を決める @param {number} level @returns {Stage} */
export function stageOfLevel(level) {
  if (level <= 12) return 'far';
  return level <= 32 ? 'mid' : 'near';
}

/** 絵の登録名（種類×本物／擬態×コマ×段） @param {ItemKind} kind @param {boolean} fake @param {number} frame @param {number} level */
export function crystalSpriteKind(kind, fake, frame, level) {
  return `crystal:${kind}:${fake ? 'fake' : 'real'}:${frame}:${level}`;
}

/** 絵の大きさの余白（物の半径の何倍か。上は湯気の分を多めに取る） @param {number} size */
export function crystalBounds(size) {
  return { l: size * 0.7 + 2, r: size * 0.7 + 2, u: size * 0.9 + 2, d: size * 0.7 + 2 };
}
