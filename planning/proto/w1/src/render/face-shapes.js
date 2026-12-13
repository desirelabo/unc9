// 輪郭と髪の形（face-parts.js が使う）。座標は「顔の半径 = 1」の単位。
import { ellipse, qpath, quad } from './face-geom.js';

/** @typedef {import('./face-geom.js').Pt} Pt */
/** @typedef {import('./face-geom.js').Prim} Prim */

const SHAPES = [
  () => ellipse(0, 0, 0.78, 0.98),
  () => ellipse(0, 0, 0.9, 0.9),
  () => ellipse(0, 0.02, 0.7, 1.06),
  () =>
    qpath(
      -0.78,
      -0.55,
      [-0.8, 0.9, 0, 1.0, 0.8, 0.9, 0.78, -0.55, 0.7, -0.95, 0, -0.97, -0.7, -0.95, -0.78, -0.55],
    ),
  () =>
    qpath(
      0,
      -0.98,
      [0.95, -0.8, 0.75, 0.15, 0.45, 0.98, 0, 1.0, -0.45, 0.98, -0.75, 0.15, -0.95, -0.8, 0, -0.98],
    ),
];

/** 輪郭（5 種）。中心は顔の中心 @param {number} kind @returns {Pt[]} */
export const shapeOf = (kind) => SHAPES[kind]();

/** 短髪の形（髪 1 と 5 が使う） @returns {Pt[]} */
const shortHair = () =>
  qpath(
    -0.84,
    -0.1,
    [-0.95, -1.05, 0, -1.08, 0.95, -1.05, 0.84, -0.1, 0.5, -0.62, 0, -0.62, -0.5, -0.62, -0.84, -0.1],
  );

/** つんつん頭の形 @returns {Pt[]} */
function spikyHair() {
  const pts = /** @type {Pt[]} */ ([[-0.84, -0.15]]);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1 + i / 6);
    pts.push([Math.cos(a) * (i % 2 ? 1.12 : 0.9), Math.sin(a) * (i % 2 ? 1.28 : 1.0) - 0.1]);
  }
  pts.push(
    [0.84, -0.15],
    ...quad([0.84, -0.15], [0.4, -0.55], [0, -0.55]).slice(1),
    ...quad([0, -0.55], [-0.4, -0.55], [-0.84, -0.15]).slice(1),
  );
  return pts;
}

/** 髪の形の作り方（6 種：坊主・短髪・ボブ・七三・つんつん・おだんご）。すべて塗り（ink） @type {Array<() => Prim[]>} */
const HAIRS = [
  () => [],
  () => [{ k: 'poly', pts: shortHair(), fill: 'ink' }],
  () => [
    {
      k: 'poly',
      pts: [
        ...qpath(-0.9, 0.5, [-1.05, -1.1, 0, -1.1, 1.05, -1.1, 0.9, 0.5]),
        ...qpath(0.62, 0.5, [0.7, -0.5, 0, -0.6, -0.7, -0.5, -0.62, 0.5]),
      ],
      fill: 'ink',
    },
  ],
  () => [
    {
      k: 'poly',
      pts: qpath(
        -0.86,
        -0.05,
        [-0.9, -1.1, 0.1, -1.08, 0.95, -1.0, 0.86, -0.05, 0.55, -0.7, -0.05, -0.55, -0.5, -0.5, -0.86, -0.05],
      ),
      fill: 'ink',
    },
  ],
  () => [{ k: 'poly', pts: spikyHair(), fill: 'ink' }],
  () => [
    { k: 'poly', pts: shortHair(), fill: 'ink' },
    { k: 'dot', x: 0, y: -1.18, r: 0.26, fill: 'ink' },
  ],
];

/** 髪（6 種）の図形 @param {number} kind @returns {Prim[]} */
export const hairPrims = (kind) => HAIRS[kind]();
