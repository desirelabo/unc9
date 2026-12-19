// 人の絵（体型クラス × かがみ段階）の登録。SDF で陰影つきの画素を一度だけ作り、画像にして使い回す。
// 画像はぼかしの前の絵。sprites のキャッシュがぼかして置く。群衆と犯人は同じ作り（kind は体型クラスとかがみだけで決まる）。
import { PERSON_BODY } from '../core/constants.js';
import { SHAPE_CLASSES } from '../core/body-shape.js';
import { GAIT_LEVELS } from './gait.js';
import { CROUCH_STAGES, crouchOfStage } from './person-pose.js';
import { TOTAL, bodyParts, boundsOf, toneOf } from './person-form.js';
import { shadePerson } from './person-shade.js';
import { registerPainter } from './sprites.js';

/** 体型クラスとかがみ段階に対応する絵の種類（sprites の kind） */
export const personKind = (/** @type {number} */ cls, /** @type {number} */ stage) =>
  `person-s${cls}-c${stage}`;
/** 歩きの絵の種類（足を上げる強さの段 level） */
export const walkKind = (/** @type {number} */ cls, /** @type {number} */ level) =>
  `person-s${cls}-w${level}`;
/** 微小な行動の絵の種類（act：1 振り返る・2 スマホを見る・3 髪に触れる） */
export const actKind = (/** @type {number} */ cls, /** @type {number} */ act) => `person-s${cls}-a${act}`;

/** 画像を作る大きさ（段）。要求の大きさ以上で最小の段で作り、置くときに拡縮する（刻みごとの作り直しで画面が止まるのを防ぐ） */
const MIPS = Object.freeze([64, 128, 192]);
/** 作った画像の保存数の上限（体型 6 ×（かがみ 5 ＋ 歩き 4 ＋ 行動 3）× 段 3 = 216 に余裕を足した数） */
const BITMAP_LIMIT = 230;
/** @param {number} size */
const mipFor = (size) => MIPS.find((m) => m >= size) ?? MIPS[MIPS.length - 1];
/** @type {Map<string, { canvas: OffscreenCanvas, ax: number, ay: number }>} */
const bitmaps = new Map();

/** @param {{ stage?: number, level?: number, act?: number }} v */
const variantKey = (v) => (v.act ? `a${v.act}` : v.level === undefined ? `c${v.stage}` : `w${v.level}`);

/**
 * 陰影つきの画像（大きさの刻みごとに 1 回だけ作る）
 * @param {number} cls @param {{ stage?: number, level?: number, act?: number }} v かがみの段階（立ち姿）・歩きの段（level）・行動（act）のどれか
 * @param {number} size
 */
function bitmapOf(cls, v, size) {
  const key = `${cls}|${variantKey(v)}|${size}`;
  const hit = bitmaps.get(key);
  if (hit) return hit;
  const b = boundsOf(size);
  const grid = { w: Math.ceil(b.l + b.r), h: Math.ceil(b.u + b.d), ax: Math.ceil(b.l), ay: Math.ceil(b.u) };
  const parts =
    v.level !== undefined
      ? bodyParts(size, 0, cls, { gait: v.level / GAIT_LEVELS })
      : bodyParts(size, crouchOfStage(v.stage ?? 0), cls, { act: v.act });
  const px = shadePerson(parts, grid, {
    H: TOTAL * size,
    lw: Math.max(1, 3 * (size / PERSON_BODY.height)),
    hairLow: cls % 2 === 0 ? 0.95 : 0.4,
    tone: toneOf(cls),
  });
  const canvas = new OffscreenCanvas(grid.w, grid.h);
  const ctx = /** @type {CanvasRenderingContext2D} */ (/** @type {unknown} */ (canvas.getContext('2d')));
  const img = ctx.createImageData(grid.w, grid.h);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
  const made = { canvas, ax: grid.ax, ay: grid.ay };
  bitmaps.set(key, made);
  if (bitmaps.size > BITMAP_LIMIT) bitmaps.delete(/** @type {string} */ (bitmaps.keys().next().value));
  return made;
}

/**
 * 足元の接地影（黒の楕円、不透明度 0.3）。ぼかしは絵全体にかかる。
 * @param {CanvasRenderingContext2D} ctx @param {number} size
 */
function paintShadow(ctx, size) {
  const bw = 2 * PERSON_BODY.halfWidth * (size / PERSON_BODY.height);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, bw / 2, bw * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * 絵の種類 1 つを登録する。画像は大きさの段ごとに一度だけ作り、置くときに拡縮する。
 * @param {string} kind @param {number} cls @param {{ stage?: number, level?: number, act?: number }} v
 */
function register(kind, cls, v) {
  registerPainter(kind, {
    bounds: boundsOf,
    paint: (ctx, size) => {
      paintShadow(ctx, size);
      const mip = mipFor(size);
      const bm = bitmapOf(cls, v, mip);
      const f = size / mip;
      ctx.drawImage(bm.canvas, -bm.ax * f, -bm.ay * f, bm.canvas.width * f, bm.canvas.height * f);
    },
  });
}

/** 絵の変種の一覧（かがみの段階 5 ＋ 歩きの段 4 ＋ 行動 3）。種類名と、画像を作る変種を対にしたもの */
const VARIANTS = [
  ...Array.from({ length: CROUCH_STAGES }, (_, stage) => ({
    name: (/** @type {number} */ c) => personKind(c, stage),
    v: { stage },
  })),
  ...Array.from({ length: GAIT_LEVELS + 1 }, (_, level) => ({
    name: (/** @type {number} */ c) => walkKind(c, level),
    v: { level },
  })),
  ...[1, 2, 3].map((act) => ({ name: (/** @type {number} */ c) => actKind(c, act), v: { act } })),
];

for (let cls = 0; cls < SHAPE_CLASSES; cls++) {
  for (const { name, v } of VARIANTS) register(name(cls), cls, v);
}

/**
 * 全体型×（かがみ・歩き・行動）の画像を、小さい段（64・128）から 1 枚ずつ空き時間に作っておく。
 * 初めて見える瞬間の作成（数 ms）で画面が引っかかるのを避ける。大きい段（192）は近づいたときに作る。
 * @param {(job: () => void) => void} [schedule] 1 枚ぶんの仕事を後回しにする関数（既定は requestIdleCallback か setTimeout）
 * @returns {Promise<void>} 全部作り終えたら解決する
 */
export function prewarmPersonBitmaps(schedule = defaultSchedule) {
  /** @type {(() => void)[]} */
  const jobs = [];
  for (const mip of MIPS.slice(0, 2)) {
    for (let cls = 0; cls < SHAPE_CLASSES; cls++) {
      for (const { v } of VARIANTS) jobs.push(() => void bitmapOf(cls, v, mip));
    }
  }
  return new Promise((resolve) => {
    const next = () => {
      const job = jobs.shift();
      if (!job) return resolve();
      job();
      schedule(next);
    };
    schedule(next);
  });
}

/** @param {() => void} job */
function defaultSchedule(job) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => job());
  else setTimeout(job, 0);
}
