// 顔のパーツの形：表情・眉・目・鼻・口（face-parts.js が使う）。座標は「顔の半径 = 1」の単位。原点は各パーツの中心。
import { cubic, ellipse, moved, qpath, quad } from './face-geom.js';

/** @typedef {import('./face-geom.js').Pt} Pt */
/** @typedef {import('./face-geom.js').Prim} Prim */

/** 表情ごとの形の決まり。browTilt＝眉の傾き、browY＝眉の上下、lift＝眉の左右の持ち上げ、open＝目の開き */
export const EXPR = Object.freeze({
  neutral: { browTilt: 0, browY: 0, lift: [0, 0], open: 1, eye: 'dot', mouth: 'flat', extra: '' },
  worry: {
    browTilt: -0.42,
    browY: -0.02,
    lift: [0, 0],
    open: 0.9,
    eye: 'dot',
    mouth: 'wavy',
    extra: 'sweat',
  },
  sad: { browTilt: -0.62, browY: 0.02, lift: [0, 0], open: 0.7, eye: 'droop', mouth: 'frown', extra: 'tear' },
  surprise: { browTilt: 0.05, browY: -0.17, lift: [0, 0], open: 1, eye: 'wide', mouth: 'o', extra: 'lines' },
  smirk: {
    browTilt: 0.18,
    browY: -0.02,
    lift: [-0.08, 0.1],
    open: 0.45,
    eye: 'lid',
    mouth: 'smirk',
    extra: 'cheek',
  },
});
/** @typedef {keyof typeof EXPR} Expr */

/** 筆の太さ（顔の半径に対する割合） */
export const BRUSH = Object.freeze({ brow: [0.1, 0.06, 0.15], nose: 0.06, mouth: 0.06, mole: 0.035 });
/** 目の大きさの倍率（目の種類ごと） */
const EYE_BIG = Object.freeze([1, 1.15, 0.85, 1]);

/** 眉（side：左 -1・右 1）。表情で傾き・高さが変わる @param {number} kind @param {Expr} expr @param {number} side @returns {Prim[]} */
export function browPrims(kind, expr, side) {
  const e = EXPR[expr];
  const w = BRUSH.brow[kind];
  const lift = side < 0 ? e.lift[0] : e.lift[1];
  const rot = e.browTilt * -side;
  const dy = e.browY + (side < 0 ? lift : 0);
  const main = quad([-0.2, 0.02], [0, kind === 2 ? -0.1 : -0.06], [0.2, 0.02]);
  /** @type {Prim[]} */
  const out = [{ k: 'brush', pts: moved(main, rot, 0, dy), w, color: 'ink' }];
  if (kind === 2)
    out.push({
      k: 'brush',
      pts: moved(
        [
          [-0.17, 0.07],
          [0.17, 0.07],
        ],
        rot,
        0,
        dy,
      ),
      w: w * 0.5,
      color: 'ink',
    });
  return out;
}

/** 涙のしずく @param {number} x @param {number} y @param {number} s 大きさ @returns {Prim} */
export function drop(x, y, s) {
  return {
    k: 'poly',
    pts: qpath(x, y, [x + 0.08 * s, y + 0.14 * s, x, y + 0.2 * s, x - 0.08 * s, y + 0.14 * s, x, y]),
    fill: 'paper',
    stroke: 'ink',
  };
}

/** 目（表情で形が変わる）。side：左 -1・右 1 @param {number} kind @param {Expr} expr @param {number} side @returns {Prim[]} */
export function eyePrims(kind, expr, side) {
  const e = EXPR[expr];
  const big = EYE_BIG[kind];
  /** @type {Prim[]} */
  let out;
  if (e.eye === 'wide') {
    out = [
      { k: 'dot', x: 0, y: 0, r: 0.17 * big, fill: 'paper', stroke: 'ink' },
      { k: 'dot', x: 0, y: 0, r: 0.055, fill: 'ink' },
    ];
  } else if (e.eye === 'lid') {
    out = [
      { k: 'poly', pts: ellipse(0, 0, 0.14 * big, 0.066 * big), fill: 'ink' },
      {
        k: 'brush',
        pts: [
          [-0.17 * big, -0.02],
          [0.17 * big, -0.02],
        ],
        w: 0.055,
        color: 'ink',
      },
    ];
  } else if (e.eye === 'droop') {
    out = [
      { k: 'poly', pts: ellipse(0, 0.02, 0.1 * big, 0.1 * big * e.open), fill: 'ink' },
      {
        k: 'brush',
        pts: [
          [-0.15 * big, 0.08 * side],
          [0.15 * big, 0.03 * side],
        ],
        w: 0.045,
        color: 'ink',
      },
    ];
  } else {
    out = [
      { k: 'poly', pts: ellipse(0, 0, 0.09 * big, 0.12 * big * e.open), fill: 'ink' },
      { k: 'dot', x: 0.03, y: -0.035, r: 0.026, fill: 'paper' },
    ];
  }
  if (e.extra === 'tear' && side > 0) out.push(drop(0.04, 0.16, 1));
  return out;
}

/** 鼻（4 種） @param {number} kind @returns {Prim[]} */
export function nosePrims(kind) {
  const w = BRUSH.nose;
  if (kind === 0)
    return [
      {
        k: 'brush',
        pts: [
          [0.02, -0.12],
          [-0.02, 0.1],
          [0.1, 0.1],
        ],
        w,
        color: 'ink',
      },
    ];
  if (kind === 1) return [{ k: 'dot', x: 0, y: 0.05, r: 0.05, fill: 'ink' }];
  if (kind === 2)
    return [
      {
        k: 'brush',
        pts: [
          [0, -0.12],
          [-0.1, 0.1],
          [0.1, 0.1],
          [0, -0.12],
        ],
        w,
        color: 'ink',
      },
    ];
  return [
    { k: 'brush', pts: [...ellipse(0, 0.04, 0.12, 0.1), [0.12, 0.04]], w, color: 'ink' },
    { k: 'dot', x: -0.04, y: 0.06, r: 0.018, fill: 'ink' },
    { k: 'dot', x: 0.04, y: 0.06, r: 0.018, fill: 'ink' },
  ];
}

/** 口（表情で形が変わる） @param {Expr} expr @returns {Prim[]} */
export function mouthPrims(expr) {
  const m = EXPR[expr].mouth;
  const w = BRUSH.mouth;
  /** @type {(pts: Pt[]) => Prim[]} */
  const line = (pts) => [{ k: 'brush', pts, w, color: 'ink' }];
  if (m === 'flat')
    return line([
      [-0.2, 0],
      [0.2, 0],
    ]);
  if (m === 'wavy')
    return line([
      ...cubic([-0.22, 0.02], [-0.12, -0.07], [-0.05, 0.08], [0.03, 0]),
      ...cubic([0.03, 0], [0.1, -0.06], [0.16, 0.05], [0.22, -0.02]),
    ]);
  if (m === 'frown') return line(quad([-0.24, 0.07], [0, -0.14], [0.24, 0.07]));
  if (m === 'o') return [{ k: 'poly', pts: ellipse(0, 0.04, 0.1, 0.15), fill: 'ink' }];
  return [
    ...line(quad([-0.26, -0.02], [-0.02, 0.2], [0.28, -0.12])),
    {
      k: 'brush',
      pts: [
        [0.28, -0.12],
        [0.34, -0.2],
      ],
      w: 0.04,
      color: 'ink',
    },
  ];
}
