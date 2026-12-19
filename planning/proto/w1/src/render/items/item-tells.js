// 擬態（ウンコ版）の見分けの手がかりの絵（近距離の絵だけ。crystal.js から呼ぶ）。絵の座標は物の半径 1 単位。
// 2 段構え：曇り（面に付いて回る・正面のコマだけ見える）と、湯気・ハエ（結晶の上に浮いていて、回っても動かない・全コマで見える）。
// 手がかりを変えたら、掲示板の見分け方の案内（board/board-pages.js の fakeGuide）も直す。
const TAU = Math.PI * 2;

/** 曇りの塗り（面の上の濁り。半透明の灰） */
export const CLOUD_FILL = 'rgba(40,40,40,0.55)';
/** 湯気・ハエの墨（白黒の黒） */
export const FLOAT_INK = '#111111';
/** 湯気の線の太さ・ハエの半径（物の単位）。近距離の絵（level 64）は画面 22px 付近まで縮むので、以前（0.07・0.09）より少し太くして読めるようにする */
const FLOAT_LINE = 0.1;
const FLY_RADIUS = 0.12;

/**
 * 湯気（3 本の波線）とハエ（黒い点）。結晶の上に浮いていて、どのコマも同じ場所に描く
 * @param {CanvasRenderingContext2D} ctx
 */
export function paintFloaters(ctx) {
  ctx.strokeStyle = FLOAT_INK;
  ctx.lineWidth = FLOAT_LINE; // 画面 22px 付近へ縮めても 1px 前後で残る太さ
  ctx.beginPath();
  for (const x of [-0.35, 0, 0.35]) {
    ctx.moveTo(x, -1.0);
    ctx.bezierCurveTo(x + 0.12, -1.2, x - 0.12, -1.35, x, -1.6);
  }
  ctx.stroke();
  ctx.fillStyle = FLOAT_INK;
  ctx.beginPath();
  ctx.arc(0.7, -0.8, FLY_RADIUS, 0, TAU);
  ctx.fill();
}

/**
 * 曇り：面に付いた濁り。(x, y) は面の上の位置（投影後）、w は正面からの見え方（余弦。1 で正面、0.6 で端に寄る）。
 * 面と一緒に回るので、横を向くほど細くなる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y @param {number} w
 */
export function paintCloud(ctx, x, y, w) {
  ctx.fillStyle = CLOUD_FILL;
  ctx.beginPath();
  ctx.ellipse(x, y, 0.08 + 0.3 * w, 0.3, 0, 0, TAU);
  ctx.fill();
}
