// 通路の左右の壁に開く「横道の口」の形を計算する純粋関数。
// 呼び出し側から透視投影 project(x, y, z) を受け取り、奥から手前の順に 3 つの 4 角形を返す。
// 色の値は持たず、濃淡の名前（'dark' | 'mid' | 'lintel'）だけを返す。

/** 口の床側の影帯の高さ [m] */
const FLOOR_SHADOW_HEIGHT = 0.12;
/** 口の上の縁（まぐさ）の厚み [m] */
const LINTEL_THICKNESS = 0.06;

/**
 * @typedef {{ wallX: number, z0: number, z1: number, height: number }} SideOpening
 * @typedef {{ x: number, y: number }} ScreenPoint
 * @typedef {(x: number, y: number, z: number) => ScreenPoint} Project3D
 * @typedef {'dark' | 'mid' | 'lintel'} OpeningShade
 * @typedef {{ points: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint], shade: OpeningShade }} OpeningShape
 */

/**
 * 配列の値がすべて有限数か調べる。
 * @param {readonly number[]} values
 * @returns {boolean}
 */
function allFinite(values) {
  return values.every((v) => Number.isFinite(v));
}

/**
 * 口の寸法が描画可能（有限数かつ z0 < z1 かつ height > 0）か調べる。
 * @param {Readonly<SideOpening>} opening
 * @returns {boolean}
 */
function isValidOpening(opening) {
  if (!opening) return false;
  const { wallX, z0, z1, height } = opening;
  return allFinite([wallX, z0, z1, height]) && z0 < z1 && height > 0;
}

/**
 * 壁面（x = wallX）上の 1 つの矩形を 4 点の画面座標へ投影する。
 * 頂点順は「手前下 → 奥下 → 奥上 → 手前上」（walls.js と同じ順）。
 * @param {number} wallX
 * @param {{ z0: number, z1: number }} zSpan
 * @param {{ y0: number, y1: number }} ySpan
 * @param {Project3D} project
 * @returns {[ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint]}
 */
function wallQuad(wallX, zSpan, ySpan, project) {
  const p0 = project(wallX, ySpan.y0, zSpan.z0);
  const p1 = project(wallX, ySpan.y0, zSpan.z1);
  const p2 = project(wallX, ySpan.y1, zSpan.z1);
  const p3 = project(wallX, ySpan.y1, zSpan.z0);
  return [
    { x: p0.x, y: p0.y },
    { x: p1.x, y: p1.y },
    { x: p2.x, y: p2.y },
    { x: p3.x, y: p3.y },
  ];
}

/**
 * 横道の口を描く 3 つの形を、奥から手前の順（dark → mid → lintel）で返す。
 * 口の高さ（height）より上の壁面は返さない。無効な寸法では空配列を返す。
 * @param {Readonly<SideOpening>} opening
 * @param {Project3D} project
 * @returns {OpeningShape[]}
 */
export function sideOpeningShapes(opening, project) {
  if (!isValidOpening(opening)) return [];
  const zSpan = { z0: opening.z0, z1: opening.z1 };
  const floorTop = Math.min(FLOOR_SHADOW_HEIGHT, opening.height);
  const lintelBottom = Math.max(0, opening.height - LINTEL_THICKNESS);
  return [
    { points: wallQuad(opening.wallX, zSpan, { y0: 0, y1: opening.height }, project), shade: 'dark' },
    { points: wallQuad(opening.wallX, zSpan, { y0: 0, y1: floorTop }, project), shade: 'mid' },
    {
      points: wallQuad(opening.wallX, zSpan, { y0: lintelBottom, y1: opening.height }, project),
      shade: 'lintel',
    },
  ];
}

/**
 * 横道の口が描画してよい奥行き範囲にあるか判定する。
 * z0 が playerZ + nearLimit 以上、かつ playerZ + farLimit 以下なら true。
 * @param {Readonly<SideOpening>} opening
 * @param {number} playerZ   プレイヤーの奥行き [m]
 * @param {number} nearLimit これより手前は描かない距離 [m]
 * @param {number} farLimit  これより奥は描かない距離 [m]
 * @returns {boolean}
 */
export function openingVisible(opening, playerZ, nearLimit, farLimit) {
  if (!opening || !allFinite([opening.z0, playerZ, nearLimit, farLimit])) return false;
  return opening.z0 >= playerZ + nearLimit && opening.z0 <= playerZ + farLimit;
}

/** 横道の口の色（濃淡の名前 → 灰色） */
const OPENING_COLOR = Object.freeze({ dark: '#262626', mid: '#3c3c3c', lintel: '#6a6a6a' });

/**
 * sideOpeningShapes の結果を、奥から手前の順に塗る。
 * @param {CanvasRenderingContext2D} ctx
 * @param {readonly OpeningShape[]} shapes
 */
export function paintOpeningShapes(ctx, shapes) {
  for (const shape of shapes) {
    ctx.fillStyle = OPENING_COLOR[shape.shade];
    ctx.beginPath();
    shape.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();
  }
}
