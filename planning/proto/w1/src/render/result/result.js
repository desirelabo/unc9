// 結果画面（当たり＝白地、それ以外＝黒地）。掲示板・顔・靴底の照合・点数・次へ進む板を、上から順に少しずつ出す。状態を読むだけで、描くだけの層。
import { SCREEN } from '../../core/constants.js';
import { clamp } from '../../core/math.js';
import { restartWait } from '../../core/rules.js';
import { copy } from '../board/board-copy.js';
import { drawEndingBoard } from '../board/board-view.js';
import { drawDotText, drawPlate } from '../board/dot-paint.js';
import { traitOf } from '../../core/sole-trait.js';
import { paintSole } from '../player/sole-art.js';
import { motionProgress } from '../shared/motion-pref.js';
import { UI_COLOR } from '../ui/ui-tokens.js';
import { culpritIdOf, drawPortrait } from './result-faces.js';

/** @typedef {Readonly<import('../../core/types.js').WorldState>} State */
/** @typedef {{ bg: string, fg: string, soft: string }} Theme 地・主の字・静の字 */
/** @typedef {'correct' | 'wrong' | 'none'} Verdict 指名の正誤（none＝指名しなかった） */
/** @typedef {{ ctx: CanvasRenderingContext2D, state: State, age: number, theme: Theme }} Sheet */

const CX = SCREEN.width / 2;
/** 出す順番 [s] */
const AT = Object.freeze({ first: 0.2, second: 0.5, stamp: 0.7, soles: 0.9, score: 1.1, bonus: 1.7 });
const NEXT_PLATE = Object.freeze({ x: 60, y: 726, w: 270, h: 54 });

/** @param {boolean} win @returns {Theme} */
const themeOf = (win) =>
  win
    ? { bg: UI_COLOR.paper, fg: UI_COLOR.ink, soft: UI_COLOR.mute }
    : { bg: UI_COLOR.ink, fg: UI_COLOR.paper, soft: UI_COLOR.plate };

/**
 * 指名の正誤。指名なし（designateSeconds が 0）・踏みすぎ・犯人が見つからないときは undefined
 * @param {State} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 * @returns {Verdict | undefined}
 */
export function verdictOf(state, tunables) {
  if (!(tunables.designateSeconds > 0) || state.score.reason === 'stepped') return undefined;
  const culprit = culpritIdOf(state.people);
  if (culprit < 0) return undefined;
  if (state.player.pick < 0) return 'none';
  return state.player.pick === culprit ? 'correct' : 'wrong';
}

/** 板の文言 @param {State} state @returns {{ text: string, lit: boolean }} */
export function nextPlate(state) {
  const wait = restartWait(state);
  if (wait > 0) return { text: copy('result.wait', { wait: Math.ceil(wait) }), lit: false };
  return { text: copy(state.score.reason === 'spotted' ? 'result.next' : 'result.again'), lit: true };
}

/** at 秒から 0.3 秒で、少し下から現れる @param {Sheet} sheet @param {number} at @param {(ctx: CanvasRenderingContext2D) => void} draw */
function appear({ ctx, age }, at, draw) {
  const p = motionProgress((age - at) / 0.3);
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.translate(0, (1 - p) ** 3 * 14);
  draw(ctx);
  ctx.restore();
}

/** 顔：外れは指名した人と犯人、それ以外は犯人だけ @param {Sheet} sheet @param {Verdict} verdict */
function drawFaces(sheet, verdict) {
  const { state, theme } = sheet;
  const culprit = { seed: state.seed, id: culpritIdOf(state.people) };
  if (verdict !== 'wrong') {
    const outcome = verdict === 'correct' ? /** @type {const} */ ('hit') : 'culprit-miss';
    appear(sheet, AT.first, (c) =>
      drawPortrait(c, { ...culprit, outcome }, { x: CX, y: 308, size: 186, line: theme.fg }),
    );
    if (verdict === 'correct') drawStamp(sheet);
    return;
  }
  appear(sheet, AT.first, (c) => {
    const who = { seed: state.seed, id: state.player.pick, outcome: /** @type {const} */ ('picked-miss') };
    drawPortrait(c, who, { x: 96, y: 324, size: 106, line: theme.fg });
    drawDotText(c, copy('reveal.picked'), { x: 96, y: 398, d: 1, color: theme.soft });
  });
  appear(sheet, AT.second, (c) => {
    drawPortrait(c, { ...culprit, outcome: 'culprit-miss' }, { x: 266, y: 308, size: 166, line: theme.fg });
    drawDotText(c, copy('result.culprit'), { x: 266, y: 410, d: 1.1, color: theme.fg });
  });
}

/** 「一致」の札 @param {Sheet} sheet */
function drawStamp(sheet) {
  appear(sheet, AT.stamp, (c) => {
    c.translate(288, 386);
    c.rotate(-0.16);
    drawPlate(c, { x: -42, y: -20, w: 84, h: 40 }, copy('result.match'));
  });
}

/** 靴底を 1 つ @param {CanvasRenderingContext2D} ctx @param {[number, number, number]} at 中心 x・y・幅 @param {import('../player/sole-art.js').SoleStyle} style */
function soleAt(ctx, [x, y, w], style) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, w);
  paintSole(ctx, style);
  ctx.restore();
}

/** 自分の靴と犯人の足跡が同じ手がかり（かたより・キズ）であることを並べて見せる @param {Sheet} sheet */
function drawSoleMatch(sheet) {
  const { fg, soft } = sheet.theme;
  const trait = traitOf(sheet.state.seed);
  appear(sheet, AT.soles, (c) => {
    soleAt(c, [138, 474, 64], { mode: 'line', color: fg, trait, lod: 'big' });
    soleAt(c, [252, 474, 64], { mode: 'stamp', color: fg, trait, lod: 'big' });
    drawDotText(c, '＝', { x: CX, y: 474, d: 1.4, color: fg });
    drawDotText(c, copy('result.mine'), { x: 138, y: 552, d: 1, color: soft });
    drawDotText(c, copy('result.prints'), { x: 252, y: 552, d: 1, color: soft });
  });
}

/** 点数（数え上がる）と早押し @param {Sheet} sheet */
function drawScore(sheet) {
  const { ctx, state, age, theme } = sheet;
  const { points, bonus = 0 } = state.score;
  const shown = Math.round(points * clamp(motionProgress((age - AT.score) / 0.6), 0, 1));
  ctx.fillStyle = theme.soft;
  ctx.fillRect(40, 572, SCREEN.width - 80, 1);
  drawDotText(ctx, copy('result.points'), { x: 40, y: 606, d: 1, align: 'left', color: theme.soft });
  drawDotText(ctx, String(shown), { x: 350, y: 606, d: 2, align: 'right', color: theme.fg });
  if (bonus > 0)
    appear(sheet, AT.bonus, (c) =>
      drawDotText(c, copy('result.bonus', { bonus: Math.round(bonus) }), {
        x: 350,
        y: 640,
        d: 1,
        align: 'right',
        color: theme.soft,
      }),
    );
}

/**
 * 結果画面を描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {State} state
 * @param {import('../../core/types.js').Tunables} tunables
 * @param {number} age 結果画面が出てからの秒（種明かしの時間を除く）
 */
export function drawResult(ctx, state, tunables, age) {
  const theme = themeOf(state.score.reason === 'spotted');
  const sheet = { ctx, state, age, theme };
  const verdict = verdictOf(state, tunables);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  drawEndingBoard(ctx, state, tunables, age);
  if (verdict) {
    drawFaces(sheet, verdict);
    drawSoleMatch(sheet);
  } else {
    appear(sheet, AT.first, (c) =>
      soleAt(c, [CX, 350, 130], {
        mode: 'line',
        color: UI_COLOR.ink2,
        trait: traitOf(state.seed),
        lod: 'big',
        ink: 0.7,
      }),
    );
  }
  drawScore(sheet);
  const plate = nextPlate(state);
  drawPlate(ctx, NEXT_PLATE, plate.text, plate.lit);
}
