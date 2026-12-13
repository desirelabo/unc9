// 結果画面（白地に黒文字）。状態を読むだけで、描くだけの層。
// 見抜けて追いついたときだけ、跡の主が前の周回の自分だったという真相を靴底の絵で見せる。
// どの結果でも、このラウンドの偽物を大きく描き、見分けの窓を白い丸で囲んで、見分けの要点を 1 行添える（振り返り）。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { canRestart } from '../core/rules.js';
import { mimicKindOf } from '../core/state.js';
import { GRAY } from './floor.js';
import { drawFake } from './result-fake.js';
import './trail.js'; // 靴底の絵 'sole' を登録するため読み込む
import { drawSprite } from './sprites.js';

const CX = SCREEN.width / 2;
const HEAD = 'bold 34px sans-serif';
const BODY = '22px sans-serif';
const SMALL = '16px sans-serif';
const TAP = '20px sans-serif';
const POINTS_Y = 150; // 点数の行の高さ [px]。見出しの上に置く
const HEAD_Y = 200; // 見出しの高さ [px]（結果によらず同じ）
const BODY_Y = 252; // 説明の 1 行目の高さ [px]
const TAP_Y = 610; // 「タップでもう一度」の高さ [px]
const SOLE_SIZE = 110; // 靴底の絵の長さ [px]
const SOLE_DX = 72; // 2つの靴底の中心の、画面中央からの横のずれ [px]
const SOLE_Y = 350; // 靴底の中心の高さ [px]
const LABEL_Y = 400; // 靴底の下の小さな説明の高さ [px]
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
  drawFake(ctx, mimicKindOf(state.seed));
  ctx.restore();
}

/**
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {boolean}
 */
function isSpotted(state) {
  return state.score.reason === 'spotted';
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
 * 結果の見出しと説明（見抜いた／本物で救済して次へ／取り逃がし／踏みすぎ）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {Line[]}
 */
function resultLines(state) {
  switch (state.score.reason) {
    case 'spotted':
      return spottedLines();
    case 'items':
      return rescuedLines(state);
    case 'escaped':
      return escapedLines(state);
    default:
      return lostLines(state);
  }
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
    { text: '踏みすぎた', font: HEAD, y: HEAD_Y },
    { text: `踏んだ回数 ${state.player.stepped} 回`, font: BODY, y: BODY_Y },
    { text: 'タップでもう一度', font: TAP, y: TAP_Y, tap: true },
  ];
}

/** 見抜けなかったが、本物を拾った数で次へ進む @param {Readonly<import('../core/types.js').WorldState>} state @returns {Line[]} */
function rescuedLines(state) {
  return [
    { text: '顔は見えなかった', font: HEAD, y: HEAD_Y },
    { text: `でも、${state.score.items} 個拾ったので先へ進める`, font: BODY, y: BODY_Y },
    { text: 'ヒント：落とし物の先にいる人に、ピントを合わせ続けると…', font: SMALL, y: BODY_Y + 44 },
    { text: 'タップで次のラウンドへ', font: TAP, y: TAP_Y, tap: true },
  ];
}

/** 取り逃がした（見抜けず、本物も足りない） @param {Readonly<import('../core/types.js').WorldState>} state @returns {Line[]} */
function escapedLines(state) {
  return [
    { text: '取り逃がした', font: HEAD, y: HEAD_Y },
    { text: `拾った物 ${state.score.items} 個（あと少し足りない）`, font: BODY, y: BODY_Y },
    { text: 'ヒント：足を前へ出すと速く、遠くまでピントが合う', font: SMALL, y: BODY_Y + 44 },
    { text: 'タップでもう一度', font: TAP, y: TAP_Y, tap: true },
  ];
}

/** 追いついて、見抜いた（真相） @returns {Line[]} */
function spottedLines() {
  return [
    { text: '見抜いた', font: HEAD, y: HEAD_Y },
    { text: 'その靴底の欠けは', font: BODY, y: BODY_Y },
    { text: '自分の靴と同じだった', font: BODY, y: BODY_Y + 34 },
    { text: 'タップで次のラウンドへ', font: TAP, y: TAP_Y, tap: true },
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
