// 顔の特徴（メガネ・ひげなど）と、顔の外の効果（汗・驚きの線）（face-parts.js が使う）。座標は「顔の半径 = 1」の単位。
import { qpath, quad } from './face-geom.js';
import { BRUSH, EXPR, drop } from './face-features.js';

/** @typedef {import('./face-geom.js').Prim} Prim */
/** @typedef {import('./face-features.js').Expr} Expr */

/** 特徴（5 種：なし・メガネ・ひげ・ほくろ・ほほの点） @param {number} kind @returns {Prim[]} */
export function extraPrims(kind) {
  if (kind === 1) {
    return [
      { k: 'dot', x: -0.28, y: 0, r: 0.17, stroke: 'ink' },
      { k: 'dot', x: 0.28, y: 0, r: 0.17, stroke: 'ink' },
      {
        k: 'brush',
        pts: [
          [-0.11, 0],
          [0.11, 0],
        ],
        w: 0.045,
        color: 'ink',
      },
    ];
  }
  if (kind === 2)
    return [
      {
        k: 'poly',
        pts: qpath(-0.25, 0.3, [0, 0.2, 0.25, 0.3, 0, 0.38, -0.25, 0.3]),
        fill: 'ink',
      },
    ];
  if (kind === 3) return [{ k: 'dot', x: 0.4, y: 0.28, r: BRUSH.mole, fill: 'ink' }];
  if (kind === 4)
    return [
      { k: 'dot', x: -0.45, y: 0.22, r: 0.03, fill: 'ink' },
      { k: 'dot', x: -0.38, y: 0.3, r: 0.03, fill: 'ink' },
    ];
  return [];
}

/** 顔の外の効果（汗・驚きの線・ニヤリの頬線）。顔の中心が原点 @param {Expr} expr @returns {Prim[]} */
export function flairPrims(expr) {
  const e = EXPR[expr].extra;
  if (e === 'sweat') return [drop(0.72, -0.5, 1.4)];
  if (e === 'cheek')
    return [{ k: 'brush', pts: quad([0.4, 0.2], [0.5, 0.3], [0.42, 0.42]), w: 0.045, color: 'ink' }];
  if (e !== 'lines') return [];
  return [-0.5, 0, 0.5].map((a) => {
    const [c, s] = [Math.cos(-Math.PI / 2 + a), Math.sin(-Math.PI / 2 + a)];
    return /** @type {Prim} */ ({
      k: 'brush',
      pts: [
        [c * 1.12, s * 1.12 - 0.05],
        [c * 1.34, s * 1.34 - 0.05],
      ],
      w: 0.045,
      color: 'ink',
    });
  });
}
