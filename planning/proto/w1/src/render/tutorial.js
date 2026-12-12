// 最初の 5 秒の操作案内。ゲーム域の下寄りに、半透明の白い角丸の札と、2 つの指示の文と、指の絵を描く。
// 描くだけで、状態は書き換えない。時刻 0〜5 秒のあいだだけ描き、4 秒から 5 秒にかけて薄くなる。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

const TAU = Math.PI * 2;
/** 案内を出している時刻の範囲 [s]：FADE_FROM から薄くなり始め、SHOW_UNTIL で消える */
const FADE_FROM = 4;
const SHOW_UNTIL = 5;
/** 札の形 [px]：幅 260、高さ 150。ゲーム域の下寄り（操作域の直上に 24px の余白） */
const CARD = Object.freeze({ width: 260, height: 150, radius: 12 });
const CARD_X = (SCREEN.width - CARD.width) / 2;
const CARD_Y = THUMB_ZONE_TOP - 24 - CARD.height;
/** 文の行（札の上から）。2 つ目の指示は長いので 2 行に分けて書く */
const TEXT_FONT = '16px sans-serif';
const TEXT_LINES = Object.freeze([
  { text: '画面をなぞる → 足を動かす', dy: 32 },
  { text: '下のリングを上下に →', dy: 64 },
  { text: 'ピントを合わせる', dy: 88 },
]);
/** 指の絵：白い丸（指）と、その中で 1 秒周期で動く小さな丸。左は左右に、右は上下に動く */
const FINGER = Object.freeze({ r: 11, dotR: 4, swing: 12, y: CARD_Y + 128 });
/** @type {ReadonlyArray<{ x: number, axis: 'x' | 'y' }>} */
const FINGERS = Object.freeze([
  { x: CARD_X + 70, axis: 'x' },
  { x: CARD_X + 190, axis: 'y' },
]);

/**
 * 案内の不透明度（0〜1）。0 秒〜4 秒は 1、4 秒から 5 秒へ直線に下がり、5 秒で 0。範囲の外は 0。
 * @param {number} time 経過時間 [s]
 * @returns {number}
 */
function alphaOf(time) {
  if (time < 0 || time >= SHOW_UNTIL) return 0;
  if (time < FADE_FROM) return 1;
  return (SHOW_UNTIL - time) / (SHOW_UNTIL - FADE_FROM);
}

/**
 * 半透明の白い札（黒い細い縁つき）
 * @param {CanvasRenderingContext2D} ctx
 */
function drawCard(ctx) {
  ctx.beginPath();
  ctx.roundRect(CARD_X, CARD_Y, CARD.width, CARD.height, CARD.radius);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * 指示の文（16px・黒）
 * @param {CanvasRenderingContext2D} ctx
 */
function drawLines(ctx) {
  ctx.font = TEXT_FONT;
  ctx.fillStyle = GRAY.black;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const { text, dy } of TEXT_LINES) ctx.fillText(text, SCREEN.width / 2, CARD_Y + dy);
}

/**
 * 指の絵 1 つ。白い丸（黒い縁）の中で、小さな黒い丸が 1 秒周期で動く（axis が x なら左右、y なら上下）
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, axis: 'x' | 'y' }} finger
 * @param {number} time 経過時間 [s]
 */
function drawFinger(ctx, finger, time) {
  const swing = Math.sin(time * TAU) * FINGER.swing;
  const dx = finger.axis === 'x' ? swing : 0;
  const dy = finger.axis === 'y' ? swing : 0;
  ctx.beginPath();
  ctx.arc(finger.x, FINGER.y, FINGER.r, 0, TAU);
  ctx.fillStyle = GRAY.white;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = GRAY.black;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(finger.x + dx, FINGER.y + dy, FINGER.dotR, 0, TAU);
  ctx.fillStyle = GRAY.black;
  ctx.fill();
}

/**
 * 最初の 5 秒の操作案内を描く（プレイ中だけ。時刻 0〜5 秒の外や結果画面では何も描かない）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawTutorial(ctx, state) {
  const alpha = state.phase === 'playing' ? alphaOf(state.time) : 0;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawCard(ctx);
  drawLines(ctx);
  for (const finger of FINGERS) drawFinger(ctx, finger, state.time);
  ctx.restore();
}
