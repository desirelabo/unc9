// 天井からつるした電光掲示板を描く。画面の中身は board-pages.js、つり棒・箱・わずかな揺れはここ。
import { SCREEN } from '../../core/constants.js';
import { LAMP } from '../ui/ui-tokens.js';
import { reduceMotion } from '../shared/motion-pref.js';
import { BOARD_SIZE, boardPage, endingPage } from './board-pages.js';
import { boardInfo, boardScene } from './board-scene.js';
import { paintLit, paintUnlit } from './dot-paint.js';

/** @typedef {Readonly<import('../../core/types.js').WorldState>} State */
/** @typedef {import('../../core/types.js').Tunables} Tunables */

/** 1 点の大きさと、箱の縁 [px] */
const D = 2.2;
const RIM = 6;
/** 箱の位置と大きさ [px] */
export const BOARD_BOX = Object.freeze({
  x: (SCREEN.width - BOARD_SIZE.cols * D) / 2 - RIM,
  y: 24,
  w: BOARD_SIZE.cols * D + RIM * 2,
  h: BOARD_SIZE.rows * D + RIM * 2,
});
/** つり下げた支点の高さ [px]、歩きの揺れと、踏んだときの揺れ [rad] */
const SWAY = Object.freeze({ pivot: -60, walk: 0.004, step: 0.025, seconds: 1.4 });

/** 板の傾き（歩くとわずかに、踏むと少し大きく揺れて収まる。動きを減らす設定では 0） @param {State} state @returns {number} */
export function boardTilt({ player, time }) {
  if (reduceMotion()) return 0;
  const walk = Math.sin(player.z * 3.1) * SWAY.walk;
  const age = player.steppedAt >= 0 ? time - player.steppedAt : SWAY.seconds;
  if (age >= SWAY.seconds) return walk;
  return walk + Math.sin(age * 15) * SWAY.step * (1 - age / SWAY.seconds);
}

/** 消えている点は毎フレーム同じなので、1 枚に作り置く @type {HTMLCanvasElement | undefined} */
let unlit;
function unlitSheet() {
  if (unlit) return unlit;
  const d = 7;
  unlit = document.createElement('canvas');
  unlit.width = BOARD_SIZE.cols * d;
  unlit.height = BOARD_SIZE.rows * d;
  const ctx = /** @type {CanvasRenderingContext2D} */ (unlit.getContext('2d'));
  paintUnlit(ctx, BOARD_SIZE, { x: 0, y: 0, d });
  return unlit;
}

/** つり棒と箱 @param {CanvasRenderingContext2D} ctx */
function drawCase(ctx) {
  const { x, y, w, h } = BOARD_BOX;
  ctx.fillStyle = LAMP.rod;
  for (const p of [0.2, 0.8]) ctx.fillRect(x + w * p - 2, -20, 4, y + 20);
  ctx.fillStyle = LAMP.edge;
  ctx.fillRect(x - 2, y + 2, w + 4, h + 3);
  ctx.fillStyle = LAMP.case;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = LAMP.face;
  ctx.fillRect(x + RIM / 2, y + RIM / 2, w - RIM, h - RIM);
}

/** @param {CanvasRenderingContext2D} ctx @param {import('./dot-grid.js').Grid} page @param {number} tilt */
function drawHanging(ctx, page, tilt) {
  const [x, y] = [BOARD_BOX.x + RIM, BOARD_BOX.y + RIM];
  ctx.save();
  ctx.translate(SCREEN.width / 2, SWAY.pivot);
  ctx.rotate(tilt);
  ctx.translate(-SCREEN.width / 2, -SWAY.pivot);
  drawCase(ctx);
  ctx.drawImage(unlitSheet(), x, y, BOARD_SIZE.cols * D, BOARD_SIZE.rows * D);
  paintLit(ctx, page, { x, y, d: D });
  ctx.restore();
}

/** ゲーム中と種明かし中の掲示板 @param {CanvasRenderingContext2D} ctx @param {State} state @param {Tunables} tunables @param {number | null} [countLeft] */
export function drawBoard(ctx, state, tunables, countLeft = null) {
  drawHanging(ctx, boardPage(boardScene(state, tunables, countLeft)), boardTilt(state));
}

/** 結果画面の掲示板 @param {CanvasRenderingContext2D} ctx @param {State} state @param {Tunables} tunables @param {number} age 結果画面が出てからの秒 */
export function drawEndingBoard(ctx, state, tunables, age) {
  drawHanging(ctx, endingPage(boardInfo(state, tunables), state.score.reason, age), 0);
}
