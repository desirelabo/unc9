// 福笑いの顔の DrawItem の作り置き。進み具合が 1（完成）になった顔だけを、1 回作って使い回す（途中の顔は毎回作る）。
// キー：seed・人の番号・表情・枠の大きさと位置。状態を持つので、ラウンドの札（round）が変わったら全部捨てる。
import { faceItems } from './face-parts.js';

/** @typedef {import('../ui/ui-draw.js').DrawItem} DrawItem */

/** 持つ顔の数の上限（指名札 1＋結果 2 のほか、枠が変わった分の余裕） */
const MAX_FACES = 8;
/** @type {{ round: string, faces: Map<string, DrawItem[]> }} */
let cache = { round: '', faces: new Map() };

/** 作り置きを全部捨てる（テスト用・ラウンドの切り替え用） */
export function clearFaceCache() {
  cache = { round: '', faces: new Map() };
}

/** 今持っている顔の数 */
export const faceCacheSize = () => cache.faces.size;

/**
 * 顔の DrawItem。progress が 1 以上なら作り置きを返す（返した配列は書き換えない）。
 * @param {{ round: string, seed: number, id: number, expression: string }} key round はラウンドの札（変われば捨てる）
 * @param {import('../../core/face.js').Face} face
 * @param {{ x: number, y: number, w: number, h: number }} area
 * @param {number} progress
 * @returns {DrawItem[]}
 */
export function cachedFaceItems(key, face, area, progress) {
  const expression = /** @type {Parameters<typeof faceItems>[1]} */ (key.expression);
  if (!(progress >= 1)) return faceItems(face, expression, area, progress);
  if (cache.round !== key.round) cache = { round: key.round, faces: new Map() };
  const k = `${key.seed}|${key.id}|${key.expression}|${area.x},${area.y},${area.w},${area.h}`;
  let items = cache.faces.get(k);
  if (!items) {
    items = faceItems(face, expression, area, 1);
    if (cache.faces.size >= MAX_FACES)
      cache.faces.delete(/** @type {string} */ (cache.faces.keys().next().value));
    cache.faces.set(k, items);
  }
  return items;
}
