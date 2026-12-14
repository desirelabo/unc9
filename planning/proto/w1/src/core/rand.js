// 決定的な乱数の小さな部品。hash01（列を持たない、入力だけで決まる値）と createRng（種から決まる列）。
// 他のモジュールに依存しない。値を変えると配置・見た目が全部変わるので、式は変えない。
export { createRng } from './state.js';

/**
 * id・seed・塩 salt から決まる 0 以上 1 未満の値。乱数の列を使わないので、他の乱数の結果を変えない。
 * 引数の順は (id, seed, salt)。id には 12.9898、seed には 78.233、salt には 37.719 を掛ける。
 * 塩を省くと 0（式から塩の項が消える）。
 * @param {number} id @param {number} seed @param {number} [salt]
 * @returns {number}
 */
export function hash01(id, seed, salt = 0) {
  const h = Math.sin(id * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return h - Math.floor(h);
}
