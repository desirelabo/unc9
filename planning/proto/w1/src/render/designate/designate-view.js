// 指名の時間の表示（人の上）：指名した人の足元の輪と頭の上の矢印、確定・取り消しの板、選べないタップへの返事。案内の文は掲示板（board-scene.js）が出す。文言は board-copy.js。
import { PERSON_BODY } from '../../core/constants.js';
import { clamp } from '../../core/math.js';
import { paintHalfWidth } from '../../core/visibility.js';
import { CANCEL_SECONDS, LOCK_BUTTON, canCancel, inDesignateWindow } from '../../core/designate.js';
import { copy } from '../board/board-copy.js';
import { drawDotText, drawPlate } from '../board/dot-paint.js';
import { projectOnCourse } from '../people/people.js';
import { sizeScaleOf } from '../people/person-variant.js';
import { reduceMotion } from '../shared/motion-pref.js';
import { UI_COLOR } from '../ui/ui-tokens.js';

/** @typedef {Readonly<import('../../core/types.js').WorldState>} State */

/** 板は押せる範囲（LOCK_BUTTON）より一回り小さく描く [px] */
const PLATE_INSET = Object.freeze({ x: 4, y: 8 });
/** 選べないタップへの返事を出す秒数 [s] */
const MISS_SECONDS = 1;
const MISS_TEXT = Object.freeze({ hidden: copy('designate.hidden'), none: copy('designate.none') });

/**
 * 指名した人に付ける印（指名なし・画面の外なら null）。輪は絵の外形の幅、矢印は頭の上。確定後の輪は、判定までの残りだけ弧が残る。
 * @param {State} state
 */
export function pickMark(state) {
  const target = state.people.find((p) => p.id === state.player.pick);
  const it = target && projectOnCourse(state, target.z, target.x);
  if (!target || !it) return null;
  const zoom = sizeScaleOf(state.seed, target.id);
  const { locked, lockedAt } = state.player;
  return {
    x: it.s.sx,
    foot: it.s.sy,
    head: it.s.sy - PERSON_BODY.height * it.s.scale * zoom,
    rx: (paintHalfWidth(it.s.scale, zoom) + 8) * 1.25,
    part: locked ? clamp(1 - (state.time - lockedAt) / CANCEL_SECONDS, 0, 1) : 1,
  };
}

/** 板の文言（出さないときは null）。lit は光った地＝押して進む @param {State} state @returns {{ text: string, lit: boolean } | null} */
export function lockPlate(state) {
  if (canCancel(state)) return { text: copy('designate.cancel'), lit: false };
  if (state.player.locked || state.player.pick < 0) return null;
  return { text: copy('designate.confirm'), lit: true };
}

/** 選べないタップへの返事（出さないときは null） @param {State} state */
export function missReply({ time, player }) {
  const miss = player.tapMiss;
  if (!miss || player.locked || time < miss.at || time - miss.at >= MISS_SECONDS) return null;
  return { text: MISS_TEXT[miss.why], x: clamp(miss.sx, 50, 340), y: miss.sy - 24 };
}

/** @param {CanvasRenderingContext2D} ctx @param {NonNullable<ReturnType<typeof pickMark>>} m @param {number} time */
function drawMark(ctx, m, time) {
  const t = reduceMotion() ? 0 : time;
  const beat = 1 + 0.03 * Math.sin(t * 6);
  for (const [color, width] of /** @type {const} */ ([
    [UI_COLOR.paper, 5],
    [UI_COLOR.ink, 2],
  ])) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(m.x, m.foot, m.rx * beat, m.rx * 0.34 * beat, 0, 0, Math.PI * 2 * m.part);
    ctx.stroke();
  }
  const tip = m.head - 14 - Math.abs(Math.sin(t * 4)) * 5;
  ctx.beginPath();
  ctx.moveTo(m.x - 8, tip - 10);
  ctx.lineTo(m.x + 8, tip - 10);
  ctx.lineTo(m.x, tip);
  ctx.closePath();
  ctx.strokeStyle = UI_COLOR.paper;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = UI_COLOR.ink;
  ctx.fill();
}

/** @param {CanvasRenderingContext2D} ctx @param {State} state @param {import('../../core/types.js').Tunables} tunables */
export function drawDesignate(ctx, state, tunables) {
  if (!inDesignateWindow(state, tunables)) return;
  const mark = pickMark(state);
  const plate = lockPlate(state);
  const miss = missReply(state);
  const { x, y, w, h } = LOCK_BUTTON;
  const box = {
    x: x + PLATE_INSET.x,
    y: y + PLATE_INSET.y,
    w: w - PLATE_INSET.x * 2,
    h: h - PLATE_INSET.y * 2,
  };
  ctx.save();
  if (mark) drawMark(ctx, mark, state.time);
  if (plate) drawPlate(ctx, box, plate.text, plate.lit);
  if (miss) drawDotText(ctx, miss.text, { x: miss.x, y: miss.y, d: 1.1, halo: UI_COLOR.paper });
  ctx.restore();
}
