// UI のトークン（docs/ui-system-w1.md の 3 節）。UI の字・色・間隔・線・動きの値は、ここだけに置く。
// 他の UI の描画（hud.js など）は、値を直書きせず、ここから import する（test/ui-rules.test.js が検査する）。
import { SCREEN, THUMB_ZONE_TOP } from '../core/constants.js';

/** 色は白黒の 5 段だけ。強調は色でなく、太さ・大きさ・反転（地と字の入れ替え）で行う */
export const UI_COLOR = Object.freeze({
  ink: '#111111', // 主の文字・線
  ink2: '#353535', // 副の文字・塗り
  mute: '#5f5f5f', // 静の文字（plate #e8e8e8 上で 5.2:1、paper 上で 6.4:1。どちらも 4.5:1 以上）
  plate: '#e8e8e8', // 操作域の地
  paper: '#ffffff', // 結果画面の地・反転の文字
});

/** 間隔：すべて GRID（4px）の倍数 */
export const GRID = 4;
export const MARGIN = 16; // 画面の左右の余白
export const GAP = Object.freeze({ s: 8, m: 12, l: 16, xl: 24 });

/** 線は細い・太いの 2 つだけ。角は付けない（0）か完全な丸。影は使わない */
export const LINE = Object.freeze({ thin: 1, bold: 2 });

/** 字体は 2 つだけ（Google Fonts。読めるまでは sans-serif） */
export const FAMILY = Object.freeze({
  ui: '"Zen Kaku Gothic New", sans-serif', // 本文・ラベル
  display: '"Dela Gothic One", sans-serif', // 見出し・数字
});

/** 文字の役割。13px 未満は使わない（MIN_FONT_PX）。family は FAMILY のキー。数字と見出しは display、それ以外は ui */
export const TYPE = Object.freeze({
  display: { size: 40, weight: 400, family: 'display' }, // 結果の見出し
  title: { size: 28, weight: 400, family: 'display' }, // 結果の数字（点数・ラウンド）
  value: { size: 24, weight: 400, family: 'display' }, // タイマー・ピントの数字
  body: { size: 16, weight: 500, family: 'ui' }, // 説明・案内
  bodyBold: { size: 16, weight: 700, family: 'ui' },
  label: { size: 13, weight: 500, family: 'ui' }, // ラベル・目盛り
  labelBold: { size: 13, weight: 700, family: 'ui' },
});
export const MIN_FONT_PX = 13;

/**
 * Canvas の ctx.font に渡す文字列（例 '500 16px "Zen Kaku Gothic New", sans-serif'）
 * @param {keyof typeof TYPE} name
 * @returns {string}
 */
export function fontOf(name) {
  const t = TYPE[name];
  return `${t.weight} ${t.size}px ${FAMILY[/** @type {keyof typeof FAMILY} */ (t.family)]}`;
}

/** 行の高さの倍率 */
export const LINE_HEIGHT = 1.4;

/** 透明度は 2 段だけ */
export const ALPHA = Object.freeze({ half: 0.5, most: 0.75 });

/** 動き [ms]。画面は揺らさない。薄れ・数字の数え上げ・1 回の伸び縮みだけ。urgentSeconds 以下でタイマーを反転する */
export const MOTION = Object.freeze({ fadeIn: 160, fadeOut: 240, countUp: 300, pop: 300, urgentSeconds: 10 });

/** 字体の CSS（Google Fonts） */
export const FONT_CSS_URL =
  'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@500;700&display=swap';

/** 操作域（画面の下 1/4）：上端の高さと高さ [px] */
export const HUD_ZONE = Object.freeze({ top: THUMB_ZONE_TOP, height: SCREEN.height - THUMB_ZONE_TOP });

/**
 * 操作域の 3 つの縦の列（左：情報、中：足の位置、右：ピントのリング）。x と幅 [px]。左右の余白は MARGIN。
 * 左 184 ＋ 中 36 ＋ 右 138 ＝ 358（画面の幅 390 − 余白 16×2）
 */
export const HUD_COLUMNS = Object.freeze({
  info: { x: MARGIN, w: 184 },
  foot: { x: MARGIN + 184, w: 36 },
  ring: { x: MARGIN + 184 + 36, w: 138 },
});
