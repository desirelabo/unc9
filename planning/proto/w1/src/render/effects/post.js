// 画面の後処理：周辺減光（ビネット）と粒状感（フィルムグレイン）。白黒写真のような空気感を足す。
// ゲーム画面（y < THUMB_ZONE_TOP）の範囲だけに重ね、操作域（画面下 1/4）には描かない。
// 減光と粒状感を焼き込んだ「実画素の大きさの絵」4 枚を、倍率が変わったときに作り直す。
// 毎フレームは時間で 4 枚から 1 枚を選び、拡大縮小なしで 1 回だけ drawImage する。
import { SCREEN, THUMB_ZONE_TOP } from '../../core/constants.js';

/** ゲーム画面の大きさ（論理座標）。後処理はこの範囲だけに重ねる */
const GAME = Object.freeze({ width: SCREEN.width, height: THUMB_ZONE_TOP });

/** 周辺減光：四隅で最大 35%（黒）。中心から四隅までの距離の 60% までは効かせない */
const VIGNETTE = Object.freeze({ maxAlpha: 0.35, clearUntil: 0.6 });

/**
 * 粒状感：128px のノイズ 4 枚を、4 枚ごとに固定の不透明度で焼く（0.05・0.06・0.07・0.06）。
 * 時間で切り替える速さは 12fps。
 */
const GRAIN = Object.freeze({ size: 128, alphas: Object.freeze([0.05, 0.06, 0.07, 0.06]), fps: 12 });

/**
 * 粒のノイズ 4 枚（128px・白黒）。初回だけ作り、倍率が変わっても作り直さない。
 * document を使うので、import の時点では作らない（テストでも import できる）。
 * @type {HTMLCanvasElement[] | null}
 */
let noiseTiles = null;

/**
 * 作り置きの 4 枚。倍率（実画素 / 論理）のキーと一緒に持つ。倍率が変わったら参照ごと捨てて作り直す。
 * @type {{ key: string, images: HTMLCanvasElement[] } | null}
 */
let baked = null;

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
 * 周辺減光を、実画素の大きさの canvas に描く。中心は透明、四隅へ向かって黒が濃くなる放射グラデーション。
 * @param {CanvasRenderingContext2D} g
 * @param {number} width 実画素の幅
 * @param {number} height 実画素の高さ
 */
function paintVignette(g, width, height) {
  const cx = width / 2;
  const cy = height / 2;
  const corner = Math.hypot(cx, cy); // 中心から四隅までの距離
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, corner);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(VIGNETTE.clearUntil, 'rgba(0,0,0,0)');
  grad.addColorStop(0.8, `rgba(0,0,0,${(VIGNETTE.maxAlpha * 0.35).toFixed(3)})`);
  grad.addColorStop(1, `rgba(0,0,0,${VIGNETTE.maxAlpha})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, width, height);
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

/** 初回だけ、粒のノイズ 4 枚を作る */
function getNoiseTiles() {
  if (!noiseTiles) {
    noiseTiles = GRAIN.alphas.map(() => {
      const tile = makeCanvas(GRAIN.size, GRAIN.size);
      paintNoise(tile);
      return tile;
    });
  }
  return noiseTiles;
}

/**
 * 減光と粒（不透明度 alpha）を焼き込んだ、実画素の大きさの絵を 1 枚作る。
 * 粒は 128px のノイズを実画素の上に敷き詰める（ノイズの 1 画素は実画素 1 つ。拡大しない）。
 * @param {HTMLCanvasElement} tile ノイズ 1 枚
 * @param {number} alpha 粒の不透明度
 * @param {number} width 実画素の幅
 * @param {number} height 実画素の高さ
 */
function bakeOne(tile, alpha, width, height) {
  const canvas = makeCanvas(width, height);
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  paintVignette(g, width, height);
  const pattern = g.createPattern(tile, 'repeat');
  if (pattern) {
    g.globalAlpha = alpha;
    g.fillStyle = pattern;
    g.fillRect(0, 0, width, height);
  }
  return canvas;
}

/**
 * 倍率（sx, sy）に合わせて、作り置きの 4 枚を作る。大きさは GAME × 倍率を丸めたもの。
 * @param {number} sx 横の倍率（実画素 / 論理）
 * @param {number} sy 縦の倍率
 */
function buildBaked(sx, sy) {
  const width = Math.round(GAME.width * sx);
  const height = Math.round(GAME.height * sy);
  const tiles = getNoiseTiles();
  return GRAIN.alphas.map((alpha, i) => bakeOne(tiles[i], alpha, width, height));
}

/**
 * 今の倍率の作り置きを返す。倍率が変わっていたら作り直す（古い 4 枚は参照を外して捨てる）。
 * @param {number} sx
 * @param {number} sy
 */
function getBaked(sx, sy) {
  const key = `${sx}:${sy}`;
  if (!baked || baked.key !== key) baked = { key, images: buildBaked(sx, sy) };
  return baked.images;
}

/**
 * 周辺減光と粒状感を、ゲーム画面（y < THUMB_ZONE_TOP）の範囲だけに重ねる。
 * 変形は、実画素の倍率（ctx の現在の変形）を読み、いったん単位行列にして拡大なしで描く。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} time 経過時間 [s]（粒状感の切り替えに使う）
 */
export function drawPost(ctx, time) {
  const m = ctx.getTransform();
  const images = getBaked(m.a, m.d);
  const frame = Math.floor(Math.max(0, time) * GRAIN.fps);
  const image = images[frame % images.length];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}
