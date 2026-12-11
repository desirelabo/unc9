// 画面の後処理：周辺減光（ビネット）と粒状感（フィルムグレイン）。白黒写真のような空気感を足す。
// ゲーム画面（y < THUMB_ZONE_TOP）の範囲だけに重ね、操作域（画面下 1/4）には描かない。
// 減光の画像とノイズ画像は、初回の描画時に一度だけ作る。毎フレームは重ねるだけ。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';

/** ゲーム画面の大きさ（論理座標）。後処理はこの範囲だけに重ねる */
const GAME = Object.freeze({ width: SCREEN.width, height: THUMB_ZONE_TOP });

/** 周辺減光：四隅で最大 35%（黒）。中心から四隅までの距離の 60% までは効かせない */
const VIGNETTE = Object.freeze({ maxAlpha: 0.35, clearUntil: 0.6 });

/** 粒状感：128px のノイズ 4 枚を時間で切り替え、不透明度は 0.05〜0.07 の間で揺らす */
const GRAIN = Object.freeze({ size: 128, count: 4, alphaMin: 0.05, alphaMax: 0.07, fps: 12 });

/**
 * 初回の描画時に作る画像。document を使うので、import の時点では作らない（テストでも import できる）。
 * @type {{ vignette: HTMLCanvasElement, grains: HTMLCanvasElement[] } | null}
 */
let assets = null;

/**
 * 指定の大きさの canvas を作る
 * @param {number} width
 * @param {number} height
 */
function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * 周辺減光の画像を描く。中心は透明、四隅へ向かって黒が濃くなる放射グラデーション。
 * @param {HTMLCanvasElement} canvas
 */
function paintVignette(canvas) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const cx = GAME.width / 2;
  const cy = GAME.height / 2;
  const corner = Math.hypot(cx, cy); // 中心から四隅までの距離
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, corner);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(VIGNETTE.clearUntil, 'rgba(0,0,0,0)');
  grad.addColorStop(0.8, `rgba(0,0,0,${(VIGNETTE.maxAlpha * 0.35).toFixed(3)})`);
  grad.addColorStop(1, `rgba(0,0,0,${VIGNETTE.maxAlpha})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, GAME.width, GAME.height);
}

/**
 * 白黒のノイズ 1 枚を描く。r=g=b なので色は付かず、明るさだけがばらつく。
 * @param {HTMLCanvasElement} canvas
 */
function paintNoise(canvas) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const img = g.createImageData(GRAIN.size, GRAIN.size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(Math.random() * 256);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

/** 初回だけ、減光の画像と 4 枚のノイズを作る */
function buildAssets() {
  const vignette = makeCanvas(GAME.width, GAME.height);
  paintVignette(vignette);
  const grains = [];
  for (let i = 0; i < GRAIN.count; i++) {
    const grain = makeCanvas(GRAIN.size, GRAIN.size);
    paintNoise(grain);
    grains.push(grain);
  }
  return { vignette, grains };
}

/** 作っておいた画像を返す。まだ無ければ作る */
function getAssets() {
  if (!assets) assets = buildAssets();
  return assets;
}

/**
 * 粒状感を敷く。時間で 4 枚を切り替え、不透明度を 0.05・0.06・0.07 の順に揺らす。
 * 呼び出し側で save / restore して、設定した globalAlpha と fillStyle を元に戻すこと。
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement[]} grains
 * @param {number} time 経過時間 [s]
 */
function drawGrain(ctx, grains, time) {
  const frame = Math.floor(Math.max(0, time) * GRAIN.fps);
  const pattern = ctx.createPattern(grains[frame % grains.length], 'repeat');
  if (!pattern) return;
  ctx.globalAlpha = GRAIN.alphaMin + ((GRAIN.alphaMax - GRAIN.alphaMin) * (frame % 3)) / 2;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, GAME.width, GAME.height);
}

/**
 * 周辺減光と粒状感を、ゲーム画面（y < THUMB_ZONE_TOP）の範囲だけに重ねる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} time 経過時間 [s]（粒状感の切り替えに使う）
 */
export function drawPost(ctx, time) {
  const a = getAssets();
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.drawImage(a.vignette, 0, 0);
  drawGrain(ctx, a.grains, time);
  ctx.restore();
}
