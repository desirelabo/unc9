// 偽物の見分けの窓（気泡・白い粉・湯気・ハエ）の絵。近距離の偽物にだけ描く。
// 絵の座標は item.js の paintItem が縦を 0.6 倍に潰した後の座標。窓の太さは 1 単位以上にして、
// 近距離（画面上の大きさ 48px 以上）では縦でも 2px 以上に見えるようにする。
import { GRAY } from './floor.js';

const TAU = Math.PI * 2;

/**
 * 種類ごとの窓。種類ごとに 1 つだけ、画面で読める大きさで描く
 * @type {Readonly<Record<import('../core/types.js').ItemKind, (ctx: CanvasRenderingContext2D) => void>>}
 */
const WINDOWS = Object.freeze({
  // 宝石：中の気泡（明るい輪）
  gem(ctx) {
    ctx.beginPath();
    ctx.arc(-1.5, 0, 1.3, 0, TAU);
    ctx.lineWidth = 1;
    ctx.strokeStyle = GRAY.light;
    ctx.stroke();
  },
  // チョコレート：表面の白い粉（3 つの点）
  choco(ctx) {
    ctx.fillStyle = GRAY.light;
    for (const [x, y] of [
      [-2, 1],
      [1, -1],
      [2, 2],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.9, 0, TAU);
      ctx.fill();
    }
  },
  // カレー：立ち上る湯気（3 本の波線。床の明るい灰の上で見えるように暗く描く）
  curry(ctx) {
    ctx.beginPath();
    for (const x of [-2, 0, 2]) {
      ctx.moveTo(x, -7);
      ctx.bezierCurveTo(x + 1.2, -8.5, x - 1.2, -9.5, x, -11);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = GRAY.trail;
    ctx.stroke();
  },
  // どんぐり：帽子の上に止まったハエ（黒い点）
  acorn(ctx) {
    ctx.beginPath();
    ctx.arc(3, -4, 1, 0, TAU);
    ctx.fillStyle = GRAY.black;
    ctx.fill();
  },
});

/**
 * 偽物の窓を 1 つ描く（絵の座標に描く。呼び出し側が基準点と潰し率を決めておく）
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/types.js').ItemKind} kind
 */
export function paintWindow(ctx, kind) {
  WINDOWS[kind](ctx);
}
