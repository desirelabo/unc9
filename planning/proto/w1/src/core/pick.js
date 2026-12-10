// 画面上の点から、指名された人を探す（core 層の純粋関数）。
// 人の胴体の大きさは planning/mocks/src/build3.mjs の person() と同じ（幅 120/dz px、高さ 330/dz px、足元が床の点）。
import { project } from './perspective.js';

/** 胴体の大きさ（dz = 1m のときの px。実際の大きさは scale 倍する） */
const BODY = Object.freeze({ halfWidth: 60, height: 330 });

/**
 * 画面の点（論理座標）にある人のうち、いちばん手前の人の id を返す。
 * @param {import('./types.js').WorldState} state
 * @param {number} sx 画面座標
 * @param {number} sy
 * @returns {number | null} 人の id（当たりがなければ null）
 */
export function pickPerson(state, sx, sy) {
  const byNearness = state.people.map((p) => ({ p, dz: p.z - state.player.z })).sort((a, b) => a.dz - b.dz);
  for (const { p, dz } of byNearness) {
    const f = project(p.x - state.player.x, dz);
    if (f && inBody(f, sx, sy)) return p.id;
  }
  return null;
}

/**
 * 点が胴体の長方形の中にあるか。足元（sy = f.sy）から上へ胴体の高さ分。
 * @param {{ sx: number, sy: number, scale: number }} f 投影した足元
 * @param {number} sx
 * @param {number} sy
 */
function inBody(f, sx, sy) {
  const hw = BODY.halfWidth * f.scale;
  const h = BODY.height * f.scale;
  return Math.abs(sx - f.sx) <= hw && sy <= f.sy && sy >= f.sy - h;
}
