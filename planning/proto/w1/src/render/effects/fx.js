// 手応えの表示（拾った瞬間・点数・踏んだ暗がり・減速の帯）。ゲーム域に描く。白黒のみ。
// 状態を読むだけで書き換えない（-1 はまだ）。足元の周りだけを描き、画面全体は揺らさない。
import { CAMERA, SCREEN, SLOW, THUMB_ZONE_TOP } from '../../core/constants.js';
import { footDepth } from '../../core/foot.js';
import { project } from '../../core/perspective.js';
import { GRAY } from '../shared/grays.js';

/** 拾った点数：上へ rise px 浮かんで消える（seconds）。出始めの bump.seconds は弾む（1.0→1.3→1.0 倍）。y は出始めの高さ [px]、size は文字の大きさ [px]、outline は縁取りの太さ [px] */
// prettier-ignore
const PICK = Object.freeze({ seconds: 0.8, rise: 40, y: THUMB_ZONE_TOP - 70, size: 24, outline: 5, bump: Object.freeze({ seconds: 0.15, scale: 0.3 }) });
/** 床の輪：足元から 0.3 秒で半径 0.15→0.6m に広がる。縦は横の aspect 倍 */
// prettier-ignore
const RING = Object.freeze({ seconds: 0.3, fromM: 0.15, toM: 0.8, alpha: 0.8, aspect: 0.3, width: 3, edge: 5 });
/** きらめき：4 角の星 count 個が 0.4 秒で外へ dist px 散る。先端の長さ arm px */
const SPARKLE = Object.freeze({ seconds: 0.4, count: 5, dist: 56, arm: 12, inner: 0.3, width: 2, edge: 4 });
/** 白い絵の縁を暗くする線の色（白が灰色の床に埋もれないように） */
const EDGE = 'rgba(0, 0, 0, 0.35)';
/** 周りが一瞬沈む：中心は透明、外側は alpha の黒。seconds で 0 */
const DIM = Object.freeze({ seconds: 0.3, alpha: 0.18 });
/** 踏んだ暗がり：ゲーム域の下端から height px にかけて黒くにじむ */
const STEP = Object.freeze({ seconds: 0.5, height: 120, maxAlpha: 0.6 });
/** 減速中の黒い帯：ゲーム域の左右の端の幅 [px] */
const SLOW_BAND_WIDTH = 6;

/** 出来事から経過した割合を、残りの濃さ（1 → 0）にする。まだ起きていない・続く時間を過ぎたら 0。 @param {number} time 経過時間 @param {number} at 出来事の時刻 @param {number} seconds 続く時間 @returns {number} */
function fadeOf(time, at, seconds) {
  if (at < 0) return 0;
  const age = time - at;
  if (age < 0 || age >= seconds) return 0;
  return 1 - age / seconds;
}

/**
 * 床の輪の半径 [m] と不透明度。0.3 秒たつと null。
 * @param {number} age 拾ってからの経過 [s]
 * @returns {{ radius: number, alpha: number } | null}
 */
export function ringAt(age) {
  if (age >= RING.seconds) return null;
  const t = age / RING.seconds;
  return { radius: RING.fromM + (RING.toM - RING.fromM) * t, alpha: RING.alpha * (1 - t) };
}

/**
 * 足元の周りの暗がりの濃さ（0.18 → 0）。
 * @param {number} age 拾ってからの経過 [s]
 * @returns {number}
 */
export function dimAt(age) {
  if (age >= DIM.seconds) return 0;
  return DIM.alpha * (1 - age / DIM.seconds);
}

/**
 * きらめき 5 個の向き [rad]・距離 [px]・不透明度。72° おきに、拾った時刻から決まる 0〜30° の回転を足す。
 * @param {number} age 拾ってからの経過 [s]
 * @param {number} pickedAt 拾った時刻 [s]
 * @returns {{ angle: number, dist: number, alpha: number }[]}
 */
export function sparklesAt(age, pickedAt) {
  if (age >= SPARKLE.seconds) return [];
  const t = age / SPARKLE.seconds;
  const turn = ((pickedAt * 0.618) % 1) * (Math.PI / 6);
  const step = (2 * Math.PI) / SPARKLE.count;
  return Array.from({ length: SPARKLE.count }, (_, i) => ({
    angle: step * i + turn,
    dist: SPARKLE.dist * t,
    alpha: 1 - t,
  }));
}

/**
 * +N の倍率：最初の 0.15 秒で 1.0→1.3→1.0。それ以後は 1。
 * @param {number} age 拾ってからの経過 [s]
 * @returns {number}
 */
export function pumpAt(age) {
  if (age >= PICK.bump.seconds) return 1;
  const half = PICK.bump.seconds / 2;
  return 1 + PICK.bump.scale * (1 - Math.abs(age - half) / half);
}

/** 床の輪（足元の横長の楕円）：先に暗い縁を引き、その上に白い線を引く。 @param {CanvasRenderingContext2D} ctx @param {{ sx: number, sy: number, scale: number }} foot @param {number} age */
function drawRing(ctx, foot, age) {
  const ring = ringAt(age);
  if (!ring) return;
  const rx = ring.radius * CAMERA.lateralScale * foot.scale;
  ctx.save();
  ctx.globalAlpha = ring.alpha;
  ctx.beginPath();
  ctx.ellipse(foot.sx, foot.sy, rx, rx * RING.aspect, 0, 0, Math.PI * 2);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = RING.edge;
  ctx.stroke();
  ctx.strokeStyle = GRAY.white;
  ctx.lineWidth = RING.width;
  ctx.stroke();
  ctx.restore();
}

/** 4 角の星の輪郭を、中心 cx, cy・先端の長さ SPARKLE.arm で現在の道に作る。 @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy */
function starPath(ctx, cx, cy) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? SPARKLE.arm : SPARKLE.arm * SPARKLE.inner;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    else ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

/** きらめき（白い 4 角の星が足元から外へ散る）。暗い縁を下に引き、白い塗りと白い線を重ねる。 @param {CanvasRenderingContext2D} ctx @param {{ sx: number, sy: number }} foot @param {number} age @param {number} pickedAt */
function drawSparkles(ctx, foot, age, pickedAt) {
  ctx.save();
  for (const s of sparklesAt(age, pickedAt)) {
    ctx.globalAlpha = s.alpha;
    starPath(ctx, foot.sx + s.dist * Math.cos(s.angle), foot.sy + s.dist * Math.sin(s.angle));
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = SPARKLE.edge;
    ctx.stroke();
    ctx.fillStyle = GRAY.white;
    ctx.fill();
    ctx.strokeStyle = GRAY.white;
    ctx.lineWidth = SPARKLE.width;
    ctx.stroke();
  }
  ctx.restore();
}

/** 周りが一瞬沈む（足元が中心の放射状の暗がり。中心は透明、外側ほど濃い）。 @param {CanvasRenderingContext2D} ctx @param {{ sx: number, sy: number }} foot @param {number} age */
function drawDim(ctx, foot, age) {
  const alpha = dimAt(age);
  if (alpha <= 0) return;
  const reach = Math.hypot(SCREEN.width, THUMB_ZONE_TOP);
  const shade = ctx.createRadialGradient(foot.sx, foot.sy, 0, foot.sx, foot.sy, reach);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, `rgba(0, 0, 0, ${alpha})`);
  ctx.save();
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SCREEN.width, THUMB_ZONE_TOP);
  ctx.restore();
}

/** 拾った瞬間の演出（沈む・輪・きらめき）。拾っていない・拾う前・0.4 秒以降は何も描かない。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
function drawPickBurst(ctx, state) {
  const { time, player } = state;
  if (player.pickedAt < 0 || time < player.pickedAt) return;
  const age = time - player.pickedAt;
  const foot = project(0, footDepth(player)); // toes.js と同じ足の位置
  if (!foot) return;
  drawDim(ctx, foot, age);
  drawRing(ctx, foot, age);
  drawSparkles(ctx, foot, age, player.pickedAt);
}

/** 拾った点数（白抜きの太字・黒い縁取り）。上へ浮かびながら薄くなり、出始めは弾む。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
function drawPickPoints(ctx, state) {
  const { time, player } = state;
  const alpha = fadeOf(time, player.pickedAt, PICK.seconds);
  if (alpha <= 0) return;
  const age = time - player.pickedAt;
  const x = SCREEN.width / 2;
  const y = PICK.y - PICK.rise * (age / PICK.seconds);
  const text = `+${player.pickedPoints}`;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `bold ${Math.round(PICK.size * pumpAt(age))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = PICK.outline;
  ctx.strokeStyle = GRAY.black;
  ctx.fillStyle = GRAY.white;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** 踏んだ暗がり（ゲーム域の下端が黒くにじむ。周辺減光のように）。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
function drawStepShade(ctx, state) {
  const alpha = fadeOf(state.time, state.player.steppedAt, STEP.seconds);
  if (alpha <= 0) return;
  const bottom = THUMB_ZONE_TOP;
  const top = bottom - STEP.height;
  const shade = ctx.createLinearGradient(0, top, 0, bottom);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, GRAY.black);
  ctx.save();
  ctx.globalAlpha = alpha * STEP.maxAlpha;
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, SCREEN.width, STEP.height);
  ctx.restore();
}

/** 減速中（time が slowUntil より前）だけ、ゲーム域の左右の端に黒い細い帯を描く。残りが少ないほど薄い。 @param {CanvasRenderingContext2D} ctx @param {Readonly<import('../../core/types.js').WorldState>} state */
function drawSlowBands(ctx, state) {
  const { time, player } = state;
  if (time >= player.slowUntil) return;
  const alpha = Math.min(1, (player.slowUntil - time) / SLOW.seconds);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = GRAY.black;
  ctx.fillRect(0, 0, SLOW_BAND_WIDTH, THUMB_ZONE_TOP);
  ctx.fillRect(SCREEN.width - SLOW_BAND_WIDTH, 0, SLOW_BAND_WIDTH, THUMB_ZONE_TOP);
  ctx.restore();
}

/**
 * 拾った点数・踏んだ暗がり・減速の帯・拾った瞬間の演出を描く。時刻に応じて、描く／描かないが切り替わる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawFx(ctx, state) {
  drawSlowBands(ctx, state);
  drawStepShade(ctx, state);
  drawPickBurst(ctx, state);
  drawPickPoints(ctx, state);
}
