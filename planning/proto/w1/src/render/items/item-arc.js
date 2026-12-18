// 落とした瞬間のアイテムの短い弧（足元へ上から小さく落ちる）。状態は増やさず、bornAt からの経過だけで決める。揺れ・点滅なし。

/** 落ちる時間 [s] */
export const DROP_SECONDS = 0.3;
/** 落ち始めの高さ・横のずれ（物の画面上の大きさに対する比） */
const DROP_LIFT = 0.9;
const DROP_SIDE = 0.25;

/**
 * 経過 age [s] の落下の画面上のずれ。age 0 で一番高く、DROP_SECONDS 以降は (0, 0)。
 * @param {number} age @param {number} size 物の画面上の大きさ [px]
 * @returns {{ dx: number, dy: number }}
 */
export function dropOffset(age, size) {
  const u = Math.min(Math.max(age / DROP_SECONDS, 0), 1);
  const left = 1 - u;
  return { dx: DROP_SIDE * size * left, dy: -DROP_LIFT * size * left * left };
}
