// 操作域（画面の下 1/4）の表示：焦点の目盛り・今の焦点・犯人までの残り秒・踏める残り回数・案内。白黒のみ。
import { SCREEN, SLOW, THUMB_ZONE_TOP } from '../core/constants.js';
import { GRAY } from './floor.js';
import { RING, drawFocusRing, focusY } from './focus-ring.js';

const TEXT_LEFT = 20;
const STATUS_TOP = THUMB_ZONE_TOP + 30;
const STATUS_LINE = 26; // 状態の行の間隔 [px]（18px の数字が重ならない高さ）
/** 字の大きさ：ラベルは 14px、数字は 18px の太字（一目で読めるように）、焦点の目盛りと操作説明は 13px */
const LABEL_FONT = '14px sans-serif';
const NUMBER_FONT = 'bold 18px sans-serif';
const SCALE_FONT = 'bold 13px sans-serif';
const GUIDE_FONT = '13px sans-serif';
/** 見抜きゲージ（左側・3行の下）：ラベルの基線、バーの位置と大きさ [px] */
const CLUE = Object.freeze({
  labelY: STATUS_TOP + STATUS_LINE * 3 + 22,
  barY: STATUS_TOP + STATUS_LINE * 3 + 30,
  width: 160,
  height: 10,
});
/** 減速中の細い線：ゲーム画面の下端（操作域の直上）に、高さ 3px で残り時間に比例した長さ */
const SLOW_LINE_HEIGHT = 3;
/** 点数の数え上がり：拾ってから、表示の数字が前の値から今の値へ数え上がる時間 [s]（その間は太字） */
const COUNT_SECONDS = 0.4;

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
 * 今の焦点の位置を示す黒い三角（線の左）と、その左の焦点距離
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} focus [m]
 */
function drawFocusMarker(ctx, focus) {
  const y = focusY(focus);
  const tipX = RING.left - 3;
  ctx.fillStyle = GRAY.black;
  ctx.beginPath();
  ctx.moveTo(tipX - 10, y - 5);
  ctx.lineTo(tipX - 10, y + 5);
  ctx.lineTo(tipX, y);
  ctx.closePath();
  ctx.fill();
  ctx.font = SCALE_FONT;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${focus.toFixed(1)}m`, tipX - 16, y);
}

/**
 * 表示する点数。拾ってから COUNT_SECONDS の間は、前の値（点数 − 拾った点数）から今の値へ数え上げる。
 * 状態は書き換えない（描画だけで決める）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ value: number, counting: boolean }}
 */
export function countUp(state) {
  const { time, player, score } = state;
  const age = time - player.pickedAt;
  const counting = player.pickedAt >= 0 && age >= 0 && age < COUNT_SECONDS;
  if (!counting) return { value: score.points, counting: false };
  const before = score.points - player.pickedPoints;
  const value = Math.round(before + (player.pickedPoints * age) / COUNT_SECONDS);
  return { value, counting: true };
}

/**
 * 1 行を描く：ラベル（14px）→ 数字（18px の太字）→ 単位（14px）。数字の後ろは測った幅で続ける。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} y 基線の高さ [px]
 * @param {{ label: string, value: string, unit: string }} row
 */
function drawRow(ctx, y, { label, value, unit }) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GRAY.black;
  ctx.font = LABEL_FONT;
  ctx.fillText(label, TEXT_LEFT, y);
  let x = TEXT_LEFT + ctx.measureText(label).width;
  ctx.font = NUMBER_FONT;
  ctx.fillText(value, x, y);
  x += ctx.measureText(value).width;
  if (unit) {
    ctx.font = LABEL_FONT;
    ctx.fillText(unit, x, y);
  }
}

/**
 * 左上の「犯人まで あと N秒」「失敗まで あと N回」「点数 N」（0 未満は 0）。
 * 結果画面の間は時計が止まっていて古い数字になるので、HUD の数字（残り秒・回数・点数）は出さない。
 * 点数は拾った直後の間だけ数え上がる（描画だけで決める）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
function drawStatus(ctx, state, tunables) {
  if (state.phase !== 'playing') return;
  const secondsLeft = Math.max(0, Math.ceil(tunables.roundSeconds - state.time));
  const stepsLeft = Math.max(0, tunables.stepLimit - state.player.stepped);
  drawRow(ctx, STATUS_TOP, { label: '犯人まで あと ', value: `${secondsLeft}`, unit: '秒' });
  drawRow(ctx, STATUS_TOP + STATUS_LINE, { label: '失敗まで あと ', value: `${stepsLeft}`, unit: '回' });
  drawRow(ctx, STATUS_TOP + STATUS_LINE * 2, { label: '点数 ', value: `${countUp(state).value}`, unit: '' });
}

/**
 * 減速の残りの割合（0〜1）。減速の終わり slowUntil を過ぎていれば 0、減速の全長（SLOW.seconds）以上残っていれば 1。
 * @param {number} time 経過時間 [s]
 * @param {number} slowUntil 減速が終わる時刻 [s]（0 なら減速なし）
 * @returns {number}
 */
export function slowRatio(time, slowUntil) {
  return Math.min(1, Math.max(0, (slowUntil - time) / SLOW.seconds));
}

/**
 * 減速中だけ、ゲーム画面の下端に黒い細い線を描く。残り時間に比例して左から伸びる。プレイ中だけ（結果画面の白地には重ねない）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
function drawSlowLine(ctx, state) {
  if (state.phase !== 'playing') return;
  const ratio = slowRatio(state.time, state.player.slowUntil);
  if (ratio <= 0) return;
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(0, THUMB_ZONE_TOP - SLOW_LINE_HEIGHT, SCREEN.width * ratio, SLOW_LINE_HEIGHT);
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
  ctx.font = LABEL_FONT;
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
  ctx.font = GUIDE_FONT;
  ctx.fillStyle = GRAY.sole;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // 右側のピントリングと ▶ に重ならないよう、左寄せで短く
  ctx.fillText('なぞる＝足を動かす／リング＝ピント', TEXT_LEFT, SCREEN.height - 20);
}

/**
 * 状態を読むだけで、書き換えない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 */
export function drawHud(ctx, state, tunables) {
  drawBand(ctx);
  drawFocusRing(ctx, state.player.focus);
  drawFocusMarker(ctx, state.player.focus);
  drawStatus(ctx, state, tunables);
  drawClueGauge(ctx, state, tunables);
  drawGuide(ctx);
  drawSlowLine(ctx, state);
}
