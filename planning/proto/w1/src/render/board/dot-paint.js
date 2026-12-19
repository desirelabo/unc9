// 点の盤を Canvas に描く部品：点灯した点、小さな板（ボタン・札）、床や顔の上に直接のせる字。色はトークンから引く（色付けはそこだけを変える）。
import { LAMP, UI_COLOR } from '../ui/ui-tokens.js';
import { createGrid, fill, say } from './dot-grid.js';
import { GLYPH_H, dotsOf } from './dot-text.js';

/** @typedef {import('./dot-grid.js').Grid} Grid */
/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

/** 板の中の 1 点の大きさの上限・枠の内側の余白・字の左右の余白 [px] */
const PLATE = Object.freeze({ dot: 1.5, inset: 3, side: 10 });

/** 点灯した点。外のにじみ → 点の順 @param {CanvasRenderingContext2D} ctx @param {Grid} g @param {{ x: number, y: number, d: number }} at 左上と 1 点の大きさ */
export function paintLit(ctx, g, { x, y, d }) {
  const layers = /** @type {const} */ ([
    [LAMP.glow, 0.4],
    [LAMP.lit, -d * 0.07],
  ]);
  for (const [color, grow] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    g.cells.forEach((lit, i) => {
      if (lit)
        ctx.rect(
          x + (i % g.cols) * d - grow,
          y + Math.floor(i / g.cols) * d - grow,
          d + grow * 2,
          d + grow * 2,
        );
    });
    ctx.fill();
  }
}

/** 消えている点の格子 @param {CanvasRenderingContext2D} ctx @param {{ cols: number, rows: number }} size @param {{ x: number, y: number, d: number }} at */
export function paintUnlit(ctx, { cols, rows }, { x, y, d }) {
  const gap = d * 0.14;
  ctx.fillStyle = LAMP.off;
  ctx.beginPath();
  for (let i = 0; i < cols * rows; i++)
    ctx.rect(x + (i % cols) * d + gap, y + Math.floor(i / cols) * d + gap, d - gap * 2, d - gap * 2);
  ctx.fill();
}

/** 小さな板。lit なら地が光って字が抜ける（押せる）、そうでなければ字だけ光る @param {CanvasRenderingContext2D} ctx @param {Box} box @param {string} text @param {boolean} [lit] */
export function drawPlate(ctx, { x, y, w, h }, text, lit = false) {
  const d = Math.min(PLATE.dot, (w - PLATE.side * 2) / dotsOf(text).w);
  const cols = Math.floor((w - PLATE.inset * 2) / d);
  const rows = Math.floor((h - PLATE.inset * 2) / d);
  const g = createGrid(cols, rows);
  if (lit) fill(g, [0, 0, cols, rows]);
  say(g, text, [cols / 2, Math.round((rows - GLYPH_H + 2) / 2)], { align: 'center', lit: lit ? 0 : 1 });
  ctx.fillStyle = LAMP.face;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = LAMP.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  paintLit(ctx, g, { x: x + (w - cols * d) / 2, y: y + (h - rows * d) / 2, d });
}

/**
 * 点の並び（字か絵）を、板なしで描く。halo は背景から浮かせる縁の色
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ w: number, pts: readonly (readonly [number, number])[] }} dots
 * @param {{ x: number, y: number, d: number, align?: 'left' | 'center' | 'right', color?: string, halo?: string }} o y は字の中央
 */
export function paintDots(ctx, { w, pts }, { x, y, d, align = 'center', color = UI_COLOR.ink, halo }) {
  const left = align === 'left' ? x : align === 'right' ? x - w * d : x - (w * d) / 2;
  const top = y - 8 * d;
  if (halo) {
    const e = 1.6;
    ctx.fillStyle = halo;
    ctx.beginPath();
    for (const [a, b] of pts) ctx.rect(left + a * d - e, top + b * d - e, d + e * 2, d + e * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [a, b] of pts) ctx.rect(left + a * d, top + b * d, d * 0.9, d * 0.9);
  ctx.fill();
}

/** 字を板なしで描く @param {CanvasRenderingContext2D} ctx @param {string} text @param {Parameters<typeof paintDots>[2]} o */
export const drawDotText = (ctx, text, o) => paintDots(ctx, dotsOf(text), o);

/** ドット絵を、板なしで描くための点の並びにする @param {readonly string[]} art */
export const artDots = (art) => ({
  w: art[0].length,
  pts: art.flatMap((line, y) =>
    [...line].flatMap((ch, x) => (ch === '#' ? [/** @type {const} */ ([x, y])] : [])),
  ),
});
