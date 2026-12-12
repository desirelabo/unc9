// 結果画面（白地に黒文字）。状態を読むだけで、描くだけの層。
// 見抜けて追いついたときだけ、跡の主が前の周回の自分だったという真相を靴底の絵で見せる。
// どの結果でも、このラウンドの偽物を大きく描き、見分けの窓を白い丸で囲んで、見分けの要点を 1 行添える（振り返り）。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { canRestart } from '../core/rules.js';
import { mimicKindOf } from '../core/state.js';
import { GRAY } from './floor.js';
import { itemSpriteKind } from './item.js';
import './trail.js'; // 靴底の絵 'sole' を登録するため読み込む
import { drawSprite } from './sprites.js';

const CX = SCREEN.width / 2;
const TAU = Math.PI * 2;
const HEAD = 'bold 34px sans-serif';
const BODY = '22px sans-serif';
const SMALL = '16px sans-serif';
const CAPTION = 'bold 16px sans-serif';
const TAP = '20px sans-serif';
const POINTS_Y = 150; // 点数の行の高さ [px]。見出しの上に置く
const HEAD_Y = 200; // 見出しの高さ [px]（結果によらず同じ）
const BODY_Y = 252; // 説明の 1 行目の高さ [px]
const TAP_Y = 610; // 「タップでもう一度」の高さ [px]
const SOLE_SIZE = 110; // 靴底の絵の長さ [px]
const SOLE_DX = 72; // 2つの靴底の中心の、画面中央からの横のずれ [px]
const SOLE_Y = 350; // 靴底の中心の高さ [px]
const LABEL_Y = 400; // 靴底の下の小さな説明の高さ [px]
/** 振り返りの偽物：見出し・絵（中心）・説明の高さと、絵の長さ [px]。絵の長さは 1 単位 = size / 14（item.js の ITEM_UNIT）*/
const FAKE_CAPTION_Y = 440;
const FAKE_Y = 500;
const FAKE_SIZE = 110;
const FAKE_HINT_Y = 565;
/** item.js の絵の座標（ITEM_UNIT と床の潰し率。item.js は読み取りだけで、ここでも同じ値を使う） */
const ITEM_UNIT = 14;
const FLOOR_SQUASH = 0.6;
/** 見分けの窓の位置と半径（絵の座標。item-windows.js の描き方に合わせる） */
const WINDOW_RING = Object.freeze({
  gem: { x: -1.5, y: 0, r: 2.6 },
  choco: { x: 0.3, y: 0.7, r: 3.8 },
  curry: { x: 0, y: -9, r: 4.2 },
  acorn: { x: 3, y: -4, r: 2.6 },
});
/** 種類ごとの見分けの要点（1 行）。偽物の窓と、本物の傷（mimic-items-w1.md の 1.2 の表から）。偽物は窓が、本物は傷がある */
const FAKE_HINT = Object.freeze({
  gem: '偽物は中に気泡。本物は面が欠けている',
  choco: '偽物は表面に白い粉。本物は角が欠けている',
  curry: '偽物は湯気が立つ。本物はルーに具が浮く',
  acorn: '偽物は帽子にハエ。本物は帽子が浮く',
});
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
    { text: '踏みすぎた', font: HEAD, y: HEAD_Y },
    { text: `踏んだ回数 ${state.player.stepped} 回`, font: BODY, y: BODY_Y },
    { text: 'タップでもう一度', font: TAP, y: TAP_Y, tap: true },
  ];
}

/** 追いついたが、見抜けなかった @returns {Line[]} */
function missedLines() {
  return [
    { text: '追いついた', font: HEAD, y: HEAD_Y },
    { text: 'でも、顔は見えなかった', font: BODY, y: BODY_Y },
    { text: 'ヒント：落とし物の先にいる人に、ピントを合わせ続けると…', font: SMALL, y: BODY_Y + 44 },
    { text: 'タップでもう一度', font: TAP, y: TAP_Y, tap: true },
  ];
}

/** 追いついて、見抜いた（真相） @returns {Line[]} */
function spottedLines() {
  return [
    { text: '追いついた', font: HEAD, y: HEAD_Y },
    { text: 'その靴底の欠けは', font: BODY, y: BODY_Y },
    { text: '自分の靴と同じだった', font: BODY, y: BODY_Y + 34 },
    { text: 'タップでもう一度', font: TAP, y: TAP_Y, tap: true },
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

/**
 * このラウンドの偽物を大きく描く（近距離の絵：見分けの窓つき）。見出し・窓を囲む白い丸・見分けの要点の 1 行を添える。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').ItemKind} kind
 */
function drawFake(ctx, kind) {
  ctx.font = CAPTION;
  ctx.fillText('このラウンドの偽物', CX, FAKE_CAPTION_Y);
  drawSprite(
    ctx,
    { kind: itemSpriteKind(kind, true, 'near'), size: FAKE_SIZE, blur: 0 },
    { x: CX, y: FAKE_Y },
  );
  drawWindowRing(ctx, kind);
  ctx.font = SMALL;
  ctx.fillText(FAKE_HINT[kind], CX, FAKE_HINT_Y);
}

/**
 * 見分けの窓を白い丸で囲む（白い太い線の外側に、細い黒い線を重ねて、白い地の上でも見えるようにする）
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').ItemKind} kind
 */
function drawWindowRing(ctx, kind) {
  const w = WINDOW_RING[kind];
  const unit = FAKE_SIZE / ITEM_UNIT;
  const x = CX + w.x * unit;
  const y = FAKE_Y + w.y * unit * FLOOR_SQUASH;
  const r = w.r * unit;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = GRAY.white;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, TAU);
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.stroke();
}
