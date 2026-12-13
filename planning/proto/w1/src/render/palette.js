// 色と明度の一元化（準備タスク P1）。役割ごとの明度の帯と、色の入れ口（テーマ）をここに置く。
// 今は白黒で描くので、THEME.saturation は 0。見た目は変えない（floor.js の GRAY はまだ使う）。
// 設計は planning/organic-materials-w1.md の 2.5（明度の設計図）と 6.2 の P1。

/**
 * 役割ごとの明度の帯（0〜255）。2.5 の表に合わせた値。
 * 注意：ceiling（表に無い。現行 GRAY.ceil=196 を中心に決めた）と sole（表に無い。現行 GRAY.sole=110 を中心に決めた）は、表の行にない値。
 */
export const LUMA_BANDS = Object.freeze({
  floor: Object.freeze({ min: 205, max: 225 }),
  floorEdge: Object.freeze({ min: 160, max: 185 }),
  wall: Object.freeze({ min: 165, max: 185 }),
  ceiling: Object.freeze({ min: 185, max: 205 }),
  light: Object.freeze({ min: 235, max: 250 }),
  crowd: Object.freeze({ min: 120, max: 150 }),
  crowdInk: Object.freeze({ min: 16, max: 48 }), // 濃い墨の人（白い肩のリムで浮かせる）。crowd の帯は変えない
  mimicBright: Object.freeze({ min: 200, max: 245 }),
  mimicDark: Object.freeze({ min: 50, max: 110 }),
  trail: Object.freeze({ min: 40, max: 70 }),
  sole: Object.freeze({ min: 100, max: 120 }),
});

/**
 * 色の入れ口。hue は色相（0〜360 度）、saturation は彩度（0〜1）。
 * 今は saturation 0（白黒）。彩度を上げるのは最後の段階で行う。
 */
export const THEME = Object.freeze({ hue: 0, saturation: 0 });

/**
 * 明度（luma）を役割の帯に切り詰め、CSS の色文字列にして返す。
 * 彩度 0 のときは rgb(l,l,l)。未知の role は Error を投げる。
 * @param {string} role  LUMA_BANDS のキー
 * @param {number} luma  明度（0〜255）。帯の外なら帯の中へ切り詰める
 * @param {{ hue: number, saturation: number }} [theme=THEME]
 * @returns {string}
 */
export function tone(role, luma, theme = THEME) {
  if (!Object.hasOwn(LUMA_BANDS, role)) {
    throw new Error(`palette: 未知の役割です: ${role}`);
  }
  const band = LUMA_BANDS[/** @type {keyof typeof LUMA_BANDS} */ (role)];
  const l = Math.round(Math.min(band.max, Math.max(band.min, luma)));
  if (theme.saturation === 0) {
    return `rgb(${l}, ${l}, ${l})`;
  }
  const lightness = Math.round((l / 255) * 100);
  return `hsl(${theme.hue}, ${Math.round(theme.saturation * 100)}%, ${lightness}%)`;
}
