// 描画リスト（DrawItem）を Canvas に描く（docs/rules-ui-system.md の 8.2）。配置の層（ui-layout.js）が作った描画リストを描くだけで、状態は書き換えない。
// 色・字・線・透明度はトークンの名前で指定されるので、値は ui-tokens.js から引く（この file に値を直書きしない）。
import { ALPHA, LINE, UI_COLOR, fontOf } from './ui-tokens.js';

/** 色の名前（UI_COLOR のキー） @typedef {keyof typeof UI_COLOR} ColorName */
/** 線の名前（LINE のキー：thin・bold） @typedef {keyof typeof LINE} LineName */
/** 透明度の名前（ALPHA のキー：half・most） @typedef {keyof typeof ALPHA} AlphaName */
/** 字の役割の名前（TYPE のキー） @typedef {keyof typeof import('./ui-tokens.js').TYPE} FontName */

/**
 * 描画リストの 1 項目（docs/rules-ui-system.md の 8.2）。座標は画面の座標（px、左上が原点）。
 * slot は描かない（呼び出し側が使う場所）。未知の kind は無視する。
 * @typedef {{ kind: 'text', x: number, y: number, text: string, font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', baseline?: 'alphabetic' | 'middle' | 'top', alpha?: AlphaName }
 *  | { kind: 'rect', x: number, y: number, w: number, h: number, fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }
 *  | { kind: 'circle', x: number, y: number, r: number, fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }
 *  | { kind: 'line', x1: number, y1: number, x2: number, y2: number, color: ColorName, line: LineName, alpha?: AlphaName }
 *  | { kind: 'tri', x: number, y: number, size: number, dir: 'right' | 'left' | 'up' | 'down', fill: ColorName, alpha?: AlphaName }
 *  | { kind: 'diamond', x: number, y: number, r: number, fill?: ColorName, stroke?: ColorName, line?: LineName, alpha?: AlphaName }
 *  | { kind: 'slot', name: string, x: number, y: number, w: number, h: number }
 * } DrawItem
 */

/** tri の向き（先端が向く方向の単位ベクトル） */
const DIRS = Object.freeze({ right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] });

/**
 * 線の太さ（px）。省略は thin
 * @param {LineName | undefined} name
 * @returns {number}
 */
function lineWidthOf(name) {
  return LINE[name ?? 'thin'];
}

/**
 * 文字を描く（字・色・揃え・基準線をトークンから設定）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'text' }>} item
 * @returns {void}
 */
function drawText(ctx, item) {
  ctx.font = fontOf(item.font);
  ctx.fillStyle = UI_COLOR[item.color];
  ctx.textAlign = item.align ?? 'left';
  ctx.textBaseline = item.baseline ?? 'alphabetic';
  ctx.fillText(item.text, item.x, item.y);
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
 * 菱形を描く（中心から上・右・下・左の頂点まで半径 r）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'diamond' }>} item
 * @returns {void}
 */
function drawDiamond(ctx, item) {
  paintPath(ctx, item, () => {
    ctx.moveTo(item.x, item.y - item.r);
    ctx.lineTo(item.x + item.r, item.y);
    ctx.lineTo(item.x, item.y + item.r);
    ctx.lineTo(item.x - item.r, item.y);
    ctx.closePath();
  });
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
 * 三角形の 3 つの頂点。先端 (x, y) から向き dir の側へ、高さは size × 0.8、底辺は size
 * @param {Extract<DrawItem, { kind: 'tri' }>} item
 * @returns {Array<[number, number]>}
 */
function triPoints(item) {
  const [dx, dy] = DIRS[item.dir];
  const h = item.size * 0.8;
  const bx = item.x - dx * h;
  const by = item.y - dy * h;
  const half = item.size / 2;
  // 底辺の向きは進む向きに直角
  const px = -dy * half;
  const py = dx * half;
  return [
    [item.x, item.y],
    [bx + px, by + py],
    [bx - px, by - py],
  ];
}

/**
 * 三角形を塗る（速さリングの指標＝レバーの位置）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Extract<DrawItem, { kind: 'tri' }>} item
 * @returns {void}
 */
function drawTri(ctx, item) {
  const [tip, a, b] = triPoints(item);
  paintPath(ctx, item, () => {
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.closePath();
  });
}

/**
 * 1 項目を描く（透明度を設定してから、kind で振り分ける）。slot と未知の kind は描かない
 * @param {CanvasRenderingContext2D} ctx
 * @param {DrawItem} item
 * @returns {void}
 */
function drawOne(ctx, item) {
  const { alpha } = /** @type {{ alpha?: AlphaName }} */ (item);
  ctx.globalAlpha = alpha ? ALPHA[alpha] : 1;
  switch (item.kind) {
    case 'text':
      drawText(ctx, item);
      break;
    case 'rect':
      drawRect(ctx, item);
      break;
    case 'circle':
      drawCircle(ctx, item);
      break;
    case 'line':
      drawLine(ctx, item);
      break;
    case 'tri':
      drawTri(ctx, item);
      break;
    case 'diamond':
      drawDiamond(ctx, item);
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
