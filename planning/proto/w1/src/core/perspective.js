// 世界座標 → 画面座標の変換（純粋関数）。描画・当たり判定の両方がこれを使う。
import { CAMERA } from './constants.js';

/**
 * 床の上の点を画面に投影する。
 * @param {number} x   横位置 [m]
 * @param {number} dz  目からの奥行き [m]（> 0）
 * @returns {{ sx: number, sy: number, scale: number } | null}  手前すぎる点は null
 */
export function project(x, dz) {
  if (dz < CAMERA.near) return null;
  const scale = 1 / dz;
  return {
    sx: 195 + x * CAMERA.lateralScale * scale,
    sy: CAMERA.horizonY + CAMERA.floorScale * scale,
    scale,
  };
}

/**
 * 画面の y から床の奥行きを逆算する（入力の当たり判定用）。
 * @param {number} sy
 * @returns {number | null}
 */
export function depthAtScreenY(sy) {
  const d = sy - CAMERA.horizonY;
  return d > 0 ? CAMERA.floorScale / d : null;
}
