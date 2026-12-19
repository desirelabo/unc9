// 描画リスト（DrawItem）を Canvas に描く。顔（face/）と種明かしの幕が使う。色・線・透明度はトークンの名前で指定し、値は ui-tokens.js から引く。
import { ALPHA, LINE, UI_COLOR } from './ui-tokens.js';

/** 色の名前（UI_COLOR のキー） @typedef {keyof typeof UI_COLOR} ColorName */
/** 線の名前（LINE のキー：thin・bold） @typedef {keyof typeof LINE} LineName */
/** 透明度の名前（ALPHA のキー：half・most） @typedef {keyof typeof ALPHA} AlphaName */

/**
 * 描画リストの 1 項目。座標は画面の座標（px、左上が原点）。
 * @typedef {{ kind: 'rect', x: number, y: number, w: number, h: number, fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }
 *  | { kind: 'circle', x: number, y: number, r: number, fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }
 *  | { kind: 'line', x1: number, y1: number, x2: number, y2: number, color: ColorName, line: LineName, alpha?: AlphaName }
 * } DrawItem
 */

/**
 * 線の太さ（px）。省略は thin
 * @param {LineName | undefined} name
 * @returns {number}
 */
function lineWidthOf(name) {
  return LINE[name ?? 'thin'];
}

/**
 * 四角を描く。線は 1px がにじまないよう座標に 0.5 を足す
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'rect' }>} item
 * @returns {void}
 */
function drawRect(ctx, item) {
  if (item.fill) {
    ctx.fillStyle = UI_COLOR[item.fill];
    ctx.fillRect(item.x, item.y, item.w, item.h);
  }
  if (item.stroke) {
    ctx.strokeStyle = UI_COLOR[item.stroke];
    ctx.lineWidth = lineWidthOf(item.line);
    ctx.strokeRect(item.x + 0.5, item.y + 0.5, item.w, item.h);
  }
}

/**
 * 閉じた図形の道筋を作り、塗りと線で描く（道筋は 1 つを両方に使う）
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName }} style
 * @param {() => void} trace 道筋を作る（beginPath の後に呼ぶ）
 * @returns {void}
 */
function paintPath(ctx, style, trace) {
  ctx.beginPath();
  trace();
  if (style.fill) {
    ctx.fillStyle = UI_COLOR[style.fill];
    ctx.fill();
  }
  if (style.stroke) {
    ctx.strokeStyle = UI_COLOR[style.stroke];
    ctx.lineWidth = lineWidthOf(style.line);
    ctx.stroke();
  }
}

/**
 * 丸を描く（中心と半径）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'circle' }>} item
 * @returns {void}
 */
function drawCircle(ctx, item) {
  paintPath(ctx, item, () => ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2));
}

/**
 * 線を引く（色と太さはトークンから）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'line' }>} item
 * @returns {void}
 */
function drawLine(ctx, item) {
  ctx.beginPath();
  ctx.moveTo(item.x1, item.y1);
  ctx.lineTo(item.x2, item.y2);
  ctx.strokeStyle = UI_COLOR[item.color];
  ctx.lineWidth = lineWidthOf(item.line);
  ctx.stroke();
}

/**
 * 1 項目を描く（透明度を設定してから、kind で振り分ける）。未知の kind は描かない
 * @param {CanvasRenderingContext2D} ctx
 * @param {DrawItem} item
 * @returns {void}
 */
function drawOne(ctx, item) {
  const { alpha } = /** @type {{ alpha?: AlphaName }} */ (item);
  ctx.globalAlpha = alpha ? ALPHA[alpha] : 1;
  switch (item.kind) {
    case 'rect':
      drawRect(ctx, item);
      break;
    case 'circle':
      drawCircle(ctx, item);
      break;
    case 'line':
      drawLine(ctx, item);
      break;
    default:
      break;
  }
}

/**
 * 描画リストを ctx に順に描く。描き終わったら ctx の状態（font・fillStyle・globalAlpha など）は描く前に戻す（save と restore は 1 組）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReadonlyArray<DrawItem>} items
 * @returns {void}
 */
export function drawItems(ctx, items) {
  ctx.save();
  try {
    for (const item of items) drawOne(ctx, item);
  } finally {
    ctx.restore();
  }
}
