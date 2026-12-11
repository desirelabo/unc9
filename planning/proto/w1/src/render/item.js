// 床の物（犯人の跡の擬態物・本物）の絵。宝石・チョコ・カレー・どんぐりを白黒で描く。
// ぼけ量で 3 段階に描き分ける：遠景＝シルエットと明暗だけ（本物と偽物が同じ）、中距離＝輪郭と艶の位置、近距離＝見分けの窓（偽物）か欠け（本物）。
import { ITEM_KINDS } from '../core/constants.js';
import { GRAY } from './floor.js';
import { drawSprite, registerPainter } from './sprites.js';

/** @typedef {import('../core/types.js').ItemKind} ItemKind */
/** @typedef {'far' | 'mid' | 'near'} Stage */
/** @typedef {{ dz: number, s: { sx: number, sy: number, scale: number }, kind: ItemKind, fake: boolean, alpha: number, blur: number }} ItemView */

/** 段階の境目のぼけ量 [px]。blur < near は近距離、blur >= far は遠景、その間は中距離 */
const STAGE_PX = Object.freeze({ near: 2, far: 5 });

/** 段階の並び（遠い順） */
export const STAGES = /** @type {readonly Stage[]} */ (Object.freeze(['far', 'mid', 'near']));

/** 物 1 つの絵の長さ（絵の座標）と、床に置くときの拡大率（scale に掛ける。靴底と同じくらいの大きさ）と、床の見え方の縦の潰し率 */
const ITEM_UNIT = 14;
const ITEM_K = 4; // 読み取れる大きさにするため実物より大きく描く（約 0.6m）
const FLOOR_SQUASH = 0.6;

const TAU = Math.PI * 2;

/** 物の明暗（白黒）。本物と偽物は同じ明暗にして、遠景で区別できないようにする */
const TONE = Object.freeze({ gem: '#a6a6a6', choco: '#4a4a4a', curry: '#5e5e5e', acorn: '#747474' });

/**
 * ぼけ量から段階を決める（純粋関数）。
 * @param {number} blur [px]
 * @returns {Stage}
 */
export function stageOf(blur) {
  if (blur >= STAGE_PX.far) return 'far';
  return blur < STAGE_PX.near ? 'near' : 'mid';
}

/**
 * 絵の登録名（種類×本物／偽物×段階で分ける）。
 * @param {ItemKind} kind @param {boolean} fake @param {Stage} stage
 */
export function itemSpriteKind(kind, fake, stage) {
  return `item:${kind}:${fake ? 'fake' : 'real'}:${stage}`;
}

/** 物の形（輪郭）。中心が原点。パスだけを作り、塗りや線は呼び出し側が決める */
/** @type {Readonly<Record<ItemKind, (ctx: CanvasRenderingContext2D) => void>>} */
const SHAPES = Object.freeze({
  gem(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, -2);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 6);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-5, -2);
    ctx.closePath();
  },
  choco(ctx) {
    ctx.beginPath();
    ctx.roundRect(-6, -4, 12, 8, 2);
  },
  curry(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, 1, 6, 4, 0, 0, TAU);
  },
  acorn(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, 2, 4, 5, 0, 0, TAU);
    ctx.roundRect(-5, -5, 10, 3.5, 1.5); // 帽子（殻斗）
  },
});

/**
 * 中距離：輪郭と艶の位置。本物は角を立てて艶を左上に、偽物は丸い輪郭で艶を右下にずらす（艶の位置がずれる）
 * @param {CanvasRenderingContext2D} ctx
 * @param {boolean} fake
 */
function paintEdgeAndGloss(ctx, fake) {
  ctx.lineWidth = fake ? 0.7 : 0.5;
  ctx.lineJoin = fake ? 'round' : 'miter';
  ctx.strokeStyle = GRAY.black;
  ctx.stroke();
  ctx.beginPath();
  if (fake) {
    ctx.fillStyle = '#8c8c8c';
    ctx.ellipse(2, 2.5, 1.6, 0.9, 0, 0, TAU);
  } else {
    ctx.fillStyle = GRAY.light;
    ctx.ellipse(-2, -2.5, 1.8, 1, 0, 0, TAU);
  }
  ctx.fill();
}

/** 近距離（偽物）：種類ごとに見分けの窓を 1 つ。気泡・白い粉・湯気（3 本の波線）・ハエ */
/** @type {Readonly<Record<ItemKind, (ctx: CanvasRenderingContext2D) => void>>} */
const WINDOWS = Object.freeze({
  gem(ctx) {
    ctx.beginPath();
    ctx.arc(-1.5, 0, 0.9, 0, TAU);
    ctx.strokeStyle = GRAY.light;
    ctx.stroke();
  },
  choco(ctx) {
    ctx.fillStyle = GRAY.light;
    for (const [x, y] of [
      [-2, 1],
      [1, -1],
      [2, 2],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.35, 0, TAU);
      ctx.fill();
    }
  },
  curry(ctx) {
    ctx.beginPath();
    for (const x of [-2, 0, 2]) {
      ctx.moveTo(x, -7);
      ctx.bezierCurveTo(x + 1.2, -8.5, x - 1.2, -9.5, x, -11);
    }
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = GRAY.light;
    ctx.stroke();
  },
  acorn(ctx) {
    ctx.beginPath();
    ctx.arc(3, -4, 0.7, 0, TAU);
    ctx.fillStyle = GRAY.black;
    ctx.fill();
  },
});

/**
 * 近距離（本物）：小さな欠け（床の色で角を欠く）
 * @param {CanvasRenderingContext2D} ctx
 */
function paintChip(ctx) {
  ctx.beginPath();
  ctx.moveTo(4, -4.5);
  ctx.lineTo(6.5, -3);
  ctx.lineTo(4.5, -2);
  ctx.closePath();
  ctx.fillStyle = GRAY.floor;
  ctx.fill();
}

/**
 * 物 1 つの絵。基準点（中心）が原点、size は横の長さ [px]。段階が遠いほど描く要素が少ない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {{ kind: ItemKind, fake: boolean, stage: Stage }} spec
 */
function paintItem(ctx, size, spec) {
  const u = size / ITEM_UNIT;
  ctx.scale(u, u * FLOOR_SQUASH);
  SHAPES[spec.kind](ctx);
  ctx.fillStyle = TONE[spec.kind];
  ctx.fill();
  if (spec.stage === 'far') return;
  paintEdgeAndGloss(ctx, spec.fake);
  if (spec.stage !== 'near') return;
  if (spec.fake) WINDOWS[spec.kind](ctx);
  else paintChip(ctx);
}

/** 絵が基準点からはみ出す量 [px]（左右は物の幅、上は湯気の分を多めに取る）
 * @param {number} size */
function boundsOf(size) {
  const unit = size / ITEM_UNIT;
  return { l: 7 * unit + 2, r: 7 * unit + 2, u: 11 * unit + 2, d: 7 * unit + 2 };
}

for (const kind of ITEM_KINDS) {
  for (const fake of [false, true]) {
    for (const stage of STAGES) {
      const spec = { kind, fake, stage };
      registerPainter(itemSpriteKind(kind, fake, stage), {
        bounds: boundsOf,
        paint: (ctx, size) => paintItem(ctx, size, spec),
      });
    }
  }
}

/**
 * 床の物 1 つを画面に置く。古いほど薄い（alpha は呼び出し側で決める）。ぼけ量で段階を決める。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ItemView} item
 */
export function drawItem(ctx, item) {
  const size = ITEM_UNIT * ITEM_K * item.s.scale;
  const kind = itemSpriteKind(item.kind, item.fake, stageOf(item.blur));
  drawSprite(ctx, { kind, size, blur: item.blur }, { x: item.s.sx, y: item.s.sy, alpha: item.alpha });
}
