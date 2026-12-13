// 結果画面の振り返り：このラウンドの偽物を大きく描き、見分けの窓を白い丸で囲んで、見分けの要点を 1 行添える（result.js から呼ぶ）。
import { SCREEN } from '../core/constants.js';
import { GRAY } from './floor.js';
import { itemSpriteKind } from './item.js';
import { drawSprite } from './sprites.js';

const CX = SCREEN.width / 2;
const TAU = Math.PI * 2;
const SMALL = '16px sans-serif';
const CAPTION = 'bold 16px sans-serif';
/** 振り返りの偽物：見出し・絵（中心）・説明の高さと、絵の長さ [px]。絵の長さは 1 単位 = size / 14（item.js の ITEM_UNIT）*/
const FAKE_CAPTION_Y = 440;
const FAKE_Y = 500;
const FAKE_SIZE = 110;
const FAKE_HINT_Y = 565;
/** item.js の絵の座標（ITEM_UNIT と床の潰し率。item.js は読み取りだけで、ここでも同じ値を使う） */
const ITEM_UNIT = 14;
const FLOOR_SQUASH = 0.6;
/** 見分けの窓の位置と半径（絵の座標。item-windows.js の描き方に合わせる） */
const WINDOW_RING = Object.freeze({
  gem: { x: -1.5, y: 0, r: 2.6 },
  choco: { x: 0.3, y: 0.7, r: 3.8 },
  curry: { x: 0, y: -9, r: 4.2 },
  acorn: { x: 3, y: -4, r: 2.6 },
});
/** 種類ごとの見分けの要点（1 行）。偽物の窓と、本物の傷（mimic-items-w1.md の 1.2 の表から）。偽物は窓が、本物は傷がある */
const FAKE_HINT = Object.freeze({
  gem: '偽物は中に気泡。本物は面が欠けている',
  choco: '偽物は表面に白い粉。本物は角が欠けている',
  curry: '偽物は湯気が立つ。本物はルーに具が浮く',
  acorn: '偽物は帽子にハエ。本物は帽子が浮く',
});
/**
 * このラウンドの偽物を大きく描く（近距離の絵：見分けの窓つき）。見出し・窓を囲む白い丸・見分けの要点の 1 行を添える。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').ItemKind} kind
 */
export function drawFake(ctx, kind) {
  ctx.font = CAPTION;
  ctx.fillText('このラウンドの偽物', CX, FAKE_CAPTION_Y);
  drawSprite(
    ctx,
    { kind: itemSpriteKind(kind, true, 'near'), size: FAKE_SIZE, blur: 0 },
    { x: CX, y: FAKE_Y },
  );
  drawWindowRing(ctx, kind);
  ctx.font = SMALL;
  ctx.fillText(FAKE_HINT[kind], CX, FAKE_HINT_Y);
}

/**
 * 見分けの窓を白い丸で囲む（白い太い線の外側に、細い黒い線を重ねて、白い地の上でも見えるようにする）
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').ItemKind} kind
 */
function drawWindowRing(ctx, kind) {
  const w = WINDOW_RING[kind];
  const unit = FAKE_SIZE / ITEM_UNIT;
  const x = CX + w.x * unit;
  const y = FAKE_Y + w.y * unit * FLOOR_SQUASH;
  const r = w.r * unit;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = GRAY.white;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, TAU);
  ctx.strokeStyle = GRAY.black;
  ctx.lineWidth = 1;
  ctx.stroke();
}
