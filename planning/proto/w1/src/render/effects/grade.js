// 全画面の色調合成（準備タスク P3）。最後に色を入れるとき、画面全体の色味をここで一括して決める。
// 今は白黒で作るので、THEME.saturation は 0 で、drawGrade は何もせず戻る（見た目は変えない）。
// 彩度が 0 より大きくなったら、合成モード 'color'（明るさを保って色味を載せる）と 'soft-light'（柔らかい光）で全画面に色の面を重ねる。
// 呼び出しの順は drawScene の後、drawPost の前。設計は planning/organic-materials-w1.md の 2.2・2.3 と 6.2 の P3。
import { SCREEN } from '../../core/constants.js';
import { THEME } from '../shared/palette.js';

/**
 * 色の面を重ねる 2 層の設定。不透明度は彩度（0〜1）に比例させ、soft-light は color より弱くする。
 * color：色相と彩度を載せる（明るさは下の画面の輝度を保つ）。soft-light：光の色味を柔らかく足す。
 */
/** @type {readonly { mode: GlobalCompositeOperation, scale: number }[]} */
const LAYERS = Object.freeze([
  Object.freeze({ mode: 'color', scale: 1 }),
  Object.freeze({ mode: 'soft-light', scale: 0.5 }),
]);

/**
 * 1 層ぶんの色の面を全画面に塗る。呼び出し側で save / restore して、合成モードと不透明度を元に戻すこと。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ hue: number, saturation: number }} theme
 * @param {{ mode: GlobalCompositeOperation, scale: number }} layer
 */
function paintLayer(ctx, theme, layer) {
  ctx.globalCompositeOperation = layer.mode;
  ctx.globalAlpha = Math.min(1, theme.saturation * layer.scale);
  ctx.fillStyle = `hsl(${theme.hue}, 100%, 50%)`;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
}

/**
 * 画面全体の色調を合成する。彩度 0 なら何もせず戻る（画素は変わらない）。
 * 彩度があれば、save / restore で囲んだ中で LAYERS の順に色の面を重ね、終わったら元の状態に戻す。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ hue: number, saturation: number }} [theme=THEME]  色の入れ口（palette.js の THEME と同じ形）
 */
export function drawGrade(ctx, theme = THEME) {
  if (!(theme.saturation > 0)) return;
  ctx.save();
  for (const layer of LAYERS) {
    paintLayer(ctx, theme, layer);
  }
  ctx.restore();
}
