// 操作域（画面の下 1/4）の表示：焦点の目盛り・今の焦点・犯人までの残り秒・踏める残り回数・案内。白黒のみ。
import { FOCUS, SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';

/** 焦点の目盛り線の位置（x は右端から 36px、y は上下 24px の余白） */
const SCALE = Object.freeze({ x: SCREEN.width - 36, top: THUMB_ZONE_TOP + 24, bottom: SCREEN.height - 24 });
const TICKS = Object.freeze([1, 2, 4, 8]);
const TEXT_LEFT = 20;
const STATUS_TOP = THUMB_ZONE_TOP + 30;
const STATUS_LINE = 22;
/** 見抜きゲージ（左側・2行の下）：ラベルの基線、バーの位置と大きさ [px] */
const CLUE = Object.freeze({
  labelY: STATUS_TOP + STATUS_LINE * 2 + 22,
  barY: STATUS_TOP + STATUS_LINE * 2 + 28,
  width: 160,
  height: 10,
});

/**
 * 焦点距離を目盛り線の縦位置へ変換する。距離の対数に比例し（スワイプの操作と同じ）、FOCUS.min が下端、FOCUS.max が上端。
 * @param {number} focus [m]
 * @returns {number} y [px]
 */
function focusY(focus) {
  const f = Math.min(FOCUS.max, Math.max(FOCUS.min, focus));
  const t = Math.log(f / FOCUS.min) / Math.log(FOCUS.max / FOCUS.min);
  return SCALE.bottom - t * (SCALE.bottom - SCALE.top);
}

/**
 * 操作域の地（白）と上端の黒線
 * @param {CanvasRenderingContext2D} ctx
 */
function drawBand(ctx) {
  ctx.fillStyle = GRAY.white;
  ctx.fillRect(0, THUMB_ZONE_TOP, SCREEN.width, SCREEN.height - THUMB_ZONE_TOP);
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(0, THUMB_ZONE_TOP, SCREEN.width, 1.5);
}

/**
 * 焦点の目盛り（縦線と 1・2・4・8m の横線・文字）
 * @param {CanvasRenderingContext2D} ctx
 */
function drawFocusScale(ctx) {
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(SCALE.x, SCALE.top);
  ctx.lineTo(SCALE.x, SCALE.bottom);
  ctx.stroke();
  ctx.font = '11px sans-serif';
  ctx.fillStyle = GRAY.sole;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const d of TICKS) {
    const y = focusY(d);
    ctx.beginPath();
    ctx.moveTo(SCALE.x - 5, y);
    ctx.lineTo(SCALE.x + 5, y);
    ctx.stroke();
    ctx.fillText(`${d}m`, SCALE.x + 8, y);
  }
}

/**
 * 今の焦点の位置を示す黒い三角（線の左）と、その左の焦点距離
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} focus [m]
 */
function drawFocusMarker(ctx, focus) {
  const y = focusY(focus);
  const tipX = SCALE.x - 2;
  ctx.fillStyle = GRAY.black;
  ctx.beginPath();
  ctx.moveTo(tipX - 10, y - 5);
  ctx.lineTo(tipX - 10, y + 5);
  ctx.lineTo(tipX, y);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${focus.toFixed(1)}m`, tipX - 16, y);
}

/**
 * 左上の「犯人まで あと N秒」と「踏める あと N回」（0 未満は 0）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
function drawStatus(ctx, state, tunables) {
  const secondsLeft = Math.max(0, Math.ceil(tunables.roundSeconds - state.time));
  const stepsLeft = Math.max(0, tunables.stepLimit - state.player.stepped);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = GRAY.black;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`犯人まで あと ${secondsLeft}秒`, TEXT_LEFT, STATUS_TOP);
  ctx.fillText(`踏める あと ${stepsLeft}回`, TEXT_LEFT, STATUS_TOP + STATUS_LINE);
}

/**
 * 見抜きの割合（0〜1）。clue が clueSeconds に達したら 1。clueSeconds が 0 以下なら 1。
 * @param {number} clue 犯人にピントを合わせ続けた累計 [s]
 * @param {number} clueSeconds 見抜くのに必要な累計 [s]
 * @returns {number}
 */
export function clueRatio(clue, clueSeconds) {
  if (clueSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, clue / clueSeconds));
}

/**
 * 左側の「見抜き」ゲージ（枠は GRAY の線、中身は塗り）。割合が 1 になったら横に「見抜いた」
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
function drawClueGauge(ctx, state, tunables) {
  const ratio = clueRatio(state.player.clue, tunables.clueSeconds);
  const { width, height } = CLUE;
  ctx.font = '13px sans-serif';
  ctx.fillStyle = GRAY.black;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('見抜き', TEXT_LEFT, CLUE.labelY);
  ctx.strokeStyle = GRAY.sole;
  ctx.lineWidth = 1;
  ctx.strokeRect(TEXT_LEFT, CLUE.barY, width, height);
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(TEXT_LEFT, CLUE.barY, width * ratio, height);
  if (ratio >= 1) {
    ctx.textBaseline = 'middle';
    ctx.fillText('見抜いた', TEXT_LEFT + width + 10, CLUE.barY + height / 2);
  }
}

/**
 * 中央下の案内文（指名の操作は廃止したので、タップの案内は出さない）
 * @param {CanvasRenderingContext2D} ctx
 */
function drawGuide(ctx) {
  ctx.font = '11px sans-serif';
  ctx.fillStyle = GRAY.sole;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('上下＝焦点／左右＝よける', SCREEN.width / 2, SCREEN.height - 20);
}

/**
 * 状態を読むだけで、書き換えない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawHud(ctx, state, tunables) {
  drawBand(ctx);
  drawFocusScale(ctx);
  drawFocusMarker(ctx, state.player.focus);
  drawStatus(ctx, state, tunables);
  drawClueGauge(ctx, state, tunables);
  drawGuide(ctx);
}
