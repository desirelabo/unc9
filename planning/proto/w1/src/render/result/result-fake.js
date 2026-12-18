// 結果画面の振り返り：このラウンドの偽物の絵を、配置が決めた slot の場所に描き、見分けの窓を白い丸で囲む（result.js から呼ぶ）。
// 見出し「このラウンドの偽物」と見分けの要点の文字は配置の側（ui-layout-result.js）が出すので、ここでは描かない。
import { UI_COLOR, LINE } from '../ui/ui-tokens.js';
import { itemSpriteKind } from '../items/item.js';
import { drawSprite } from '../sprites/sprites.js';

const TAU = Math.PI * 2;
/** item.js の絵の座標（ITEM_UNIT と床の潰し率。item.js は読み取りだけで、ここでも同じ値を使う） */
const ITEM_UNIT = 14;
const FLOOR_SQUASH = 0.6;
/** 見分けの窓の位置と半径（絵の座標。item-tells.js の描き方に合わせる） */
const WINDOW_RING = Object.freeze({
  gem: { x: -1.5, y: 0, r: 2.6 },
  choco: { x: 0.3, y: 0.7, r: 3.8 },
  curry: { x: 0, y: -9, r: 4.2 },
  acorn: { x: 3, y: -4, r: 2.6 },
});
/** 種類ごとの見分けの要点（1 行）。偽物の窓と、本物の傷（mimic-items-w1.md の 1.2 の表から）。偽物は窓が、本物は傷がある */
export const FAKE_HINT = Object.freeze({
  gem: '偽物は中に気泡。本物は面が欠けている',
  choco: '偽物は表面に白い粉。本物は角が欠けている',
  curry: '偽物は湯気が立つ。本物はルーに具が浮く',
  acorn: '偽物は帽子にハエ。本物は帽子が浮く',
});
/**
 * このラウンドの偽物の絵を slot の中心に、slot の幅で描き、見分けの窓を白い丸で囲む。
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../core/types.js').ItemKind} kind
 * @param {{ x: number, y: number, w: number, h: number }} slot 配置の偽物の場所（左上と大きさ [px]）
 */
export function drawFakeIn(ctx, kind, slot) {
  const cx = slot.x + slot.w / 2;
  const cy = slot.y + slot.h * 0.62; // 湯気が囲みの上の線にかからないよう、結晶を少し下げる
  drawSprite(ctx, { kind: itemSpriteKind(kind, true, 'near'), size: slot.w, blur: 0 }, { x: cx, y: cy });
  drawWindowRing(ctx, kind, { cx, cy, unit: slot.w / ITEM_UNIT });
}

/**
 * 見分けの窓を白い丸で囲む（白い太い線の外側に、細い黒い線を重ねて、白い地の上でも見えるようにする）
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../core/types.js').ItemKind} kind
 * @param {{ cx: number, cy: number, unit: number }} at 絵の中心 [px] と、絵の座標 1 単位の長さ [px]
 */
function drawWindowRing(ctx, kind, { cx, cy, unit }) {
  const w = WINDOW_RING[kind];
  const x = cx + w.x * unit;
  const y = cy + w.y * unit * FLOOR_SQUASH;
  const r = w.r * unit;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = UI_COLOR.paper;
  ctx.lineWidth = LINE.bold;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r + LINE.bold, 0, TAU);
  ctx.strokeStyle = UI_COLOR.ink;
  ctx.lineWidth = LINE.thin;
  ctx.stroke();
}

/** 靴底の絵の座標の高さ（欠けた靴底の外形 −35〜31 の幅）。slot の高さに合わせて拡大する */
const SOLE_UNITS = 66;

/**
 * 犯人の靴底の欠け（右の縁が丸く欠けた靴底）を slot の中に描く。欠けの位置は丸い二重の輪で示す。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, w: number, h: number }} slot 配置の靴底の場所
 * @param {{ fg: string, bg: string }} colors 靴底の色（fg）と地の色（bg）。UI_COLOR の値
 */
export function drawSoleIn(ctx, slot, colors) {
  ctx.save();
  ctx.translate(slot.x + slot.w / 2, slot.y + slot.h / 2);
  const k = (slot.h * 0.9) / SOLE_UNITS;
  ctx.scale(k, k);
  ctx.translate(0, -(-35 + 31) / 2); // 外形の縦の中央を slot の中央に
  // 外形（右に半円状の欠けがある）
  ctx.beginPath();
  ctx.moveTo(-14, -26);
  ctx.quadraticCurveTo(0, -35, 11, -26);
  ctx.quadraticCurveTo(16, -21, 16, -15);
  ctx.arc(17, -7, 8.5, -Math.PI * 0.52, Math.PI * 0.52, true);
  ctx.quadraticCurveTo(15, 6, 12, 16);
  ctx.quadraticCurveTo(13, 28, 1, 31);
  ctx.quadraticCurveTo(-13, 30, -13, 17);
  ctx.quadraticCurveTo(-11, 6, -15, -6);
  ctx.quadraticCurveTo(-19, -18, -14, -26);
  ctx.closePath();
  ctx.fillStyle = colors.fg;
  ctx.fill();
  // 溝の線
  ctx.strokeStyle = colors.bg;
  ctx.lineWidth = 1 / k;
  ctx.beginPath();
  for (const gy of [-18, -10, 12, 20]) {
    ctx.moveTo(-8, gy);
    ctx.lineTo(gy < 0 ? 4 : 7, gy - 1);
  }
  ctx.stroke();
  // 欠けの二重の輪（内側は地の色、外側は靴底の色。どちらの地でも見える）
  ctx.beginPath();
  ctx.arc(13, -7, 11, 0, TAU);
  ctx.lineWidth = LINE.bold / k;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(13, -7, 13, 0, TAU);
  ctx.strokeStyle = colors.fg;
  ctx.lineWidth = LINE.thin / k;
  ctx.stroke();
  ctx.restore();
}
