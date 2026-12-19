// 靴底の絵（足跡・踏みつぶした跡・結果画面で共通）。単位は幅 約 0.65、長さ 約 1.7、原点は中心。模様は sole-dots.js（丸の大きさで圧力を表す）。
import { paintDots } from './sole-dots.js';
export { smoothClosed } from './sole-outline.js';

/**
 * @typedef {object} SoleStyle
 * @property {'line' | 'stamp'} mode  線画（自分）か、ベタ（犯人。穴が透明）か
 * @property {string} color  模様の色（線画は丸、ベタは面の色）
 * @property {import('../../core/sole-trait.js').SoleTrait} trait  そのラウンドの靴の手がかり（traitOf(seed)）
 * @property {'big' | 'floor'} [lod]  大きさに応じた丸の細かさ。既定は floor（プレイ中の足跡）
 * @property {number} [ink]  濃さ 0〜1（薄れるほど小さい）。既定は 1
 */

/** 靴底の画面での幅 [px] がこれを超えたら、細かい丸（big）で描く */
const BIG_PX = 40;
/** 画面での靴底の幅 [px] から、丸の細かさを決める @param {number} widthPx @returns {'big' | 'floor'} */
export const lodOf = (widthPx) => (widthPx > BIG_PX ? 'big' : 'floor');

/** 靴底を、単位に変換済みの描画面へ描く @param {CanvasRenderingContext2D} ctx @param {SoleStyle} style */
export function paintSole(ctx, style) {
  paintDots(ctx, style);
}
