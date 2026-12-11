// 結果画面（白地に黒文字）。状態を読むだけで、描くだけの層。
// 見抜けて追いついたときだけ、跡の主が前の周回の自分だったという真相を靴底の絵で見せる。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { canRestart } from '../core/rules.js';
import { GRAY } from './floor.js';
import './trail.js'; // 靴底の絵 'sole' を登録するため読み込む
import { drawSprite } from './sprites.js';

const CX = SCREEN.width / 2;
const HEAD = 'bold 34px sans-serif';
const BODY = '22px sans-serif';
const SMALL = '16px sans-serif';
const TAP = '20px sans-serif';
const SOLE_SIZE = 110; // 靴底の絵の長さ [px]
const SOLE_DX = 72; // 2つの靴底の中心の、画面中央からの横のずれ [px]
const SOLE_Y = 430; // 靴底の中心の高さ [px]
const LABEL_Y = 500; // 靴底の下の小さな説明の高さ [px]
const POINTS_Y = 170; // 点数の行の高さ [px]。見出しの上に置く
/** 左が跡、右が自分の靴 */
const SOLES = [
  { dx: -SOLE_DX, label: 'あの跡' },
  { dx: SOLE_DX, label: '自分の靴' },
];

/** @typedef {{ text: string, font: string, y: number, tap?: boolean }} Line  tap＝「タップでもう一度」（やり直しを受け付けてから出す） */

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawResult(ctx, state) {
  ctx.save();
  ctx.filter = 'none';
  ctx.fillStyle = GRAY.white;
  ctx.fillRect(0, 0, SCREEN.width, THUMB_ZONE_TOP);
  ctx.fillStyle = GRAY.black;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawLines(ctx, linesOf(state), canRestart(state));
  if (isSpotted(state)) drawSoles(ctx);
  ctx.restore();
}

/**
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {boolean}
 */
function isSpotted(state) {
  return state.score.caught === true && state.score.spotted === true;
}

/**
 * 結果ごとの文字。見出しは大きく、説明は小さく。点数は結果によらず一番上に出す
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {Line[]}
 */
function linesOf(state) {
  return [pointsLine(state), ...resultLines(state)];
}

/**
 * 点数の行（白地に黒の数字）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {Line}
 */
function pointsLine(state) {
  return { text: `点数 ${state.score.points}`, font: BODY, y: POINTS_Y };
}

/**
 * 結果の見出しと説明（追いつけなかった／追いついたが見抜けなかった／見抜いた）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {Line[]}
 */
function resultLines(state) {
  if (!state.score.caught) return lostLines(state);
  if (!state.score.spotted) return missedLines();
  return spottedLines();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Line[]} lines
 * @param {boolean} restartReady やり直しを受け付けている間だけ、tap の行を出す
 */
function drawLines(ctx, lines, restartReady) {
  for (const { text, font, y, tap } of lines) {
    if (tap && !restartReady) continue;
    ctx.font = font;
    ctx.fillText(text, CX, y);
  }
}

/** @param {Readonly<import('../core/types.js').WorldState>} state @returns {Line[]} */
function lostLines(state) {
  return [
    { text: '踏みすぎた', font: HEAD, y: 260 },
    { text: `踏んだ回数 ${state.player.stepped} 回`, font: BODY, y: 340 },
    { text: 'タップでもう一度', font: TAP, y: 500, tap: true },
  ];
}

/** 追いついたが、見抜けなかった @returns {Line[]} */
function missedLines() {
  return [
    { text: '追いついた', font: HEAD, y: 260 },
    { text: 'でも、顔は見えなかった', font: BODY, y: 320 },
    { text: 'ヒント：足跡の先にピントを合わせ続けると…', font: SMALL, y: 380 },
    { text: 'タップでもう一度', font: TAP, y: 500, tap: true },
  ];
}

/** 追いついて、見抜いた（真相） @returns {Line[]} */
function spottedLines() {
  return [
    { text: '追いついた', font: HEAD, y: 220 },
    { text: 'その靴底の欠けは', font: BODY, y: 290 },
    { text: '自分の靴と同じだった', font: BODY, y: 326 },
    { text: 'タップでもう一度', font: TAP, y: 580, tap: true },
  ];
}

/**
 * 靴底の絵を2つ並べ、それぞれに小さな説明を添える（左が跡、右が自分の靴）。ぼかさない
 * @param {CanvasRenderingContext2D} ctx
 */
function drawSoles(ctx) {
  for (const { dx, label } of SOLES) {
    drawSprite(ctx, { kind: 'sole', size: SOLE_SIZE, blur: 0 }, { x: CX + dx, y: SOLE_Y });
    ctx.font = SMALL;
    ctx.fillText(label, CX + dx, LABEL_Y);
  }
}
