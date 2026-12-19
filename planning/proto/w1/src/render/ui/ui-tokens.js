// UI のトークン（docs/rules-ui.md の 10 節）。UI の字・色・線・透明度の値は、ここだけに置く。
// 今は白黒だけ。最後に色を付けるときは、掲示板は LAMP、ほかは UI_COLOR を変える。

/** 紙と墨の 5 段（顔・結果画面・床や人に重ねる印） */
export const UI_COLOR = Object.freeze({
  ink: '#1c1c1c', // 主の文字・線
  ink2: '#353535', // 副の線・塗り
  mute: '#5f5f5f', // 静の文字（paper 上で 6.4:1）
  plate: '#e8e8e8', // 顔の地・黒地の上の静の文字
  paper: '#ffffff', // 結果画面の地・反転の文字
});

/** 電光掲示板の光と箱 */
export const LAMP = Object.freeze({
  lit: '#ffffff', // 点灯した点
  glow: 'rgba(255, 255, 255, 0.16)', // 点灯のにじみ
  off: '#272727', // 消えている点
  face: '#0e0e0e', // 盤の地
  case: '#222222', // 箱
  edge: '#6a6a6a', // 箱と板の縁
  rod: '#4a4a4a', // つり棒
});

/** 床や人の上の字を浮かせる縁 */
export const HALO = 'rgba(255, 255, 255, 0.8)';

/** 線は細い・太いの 2 つだけ */
export const LINE = Object.freeze({ thin: 1, bold: 2 });

/** 透明度は 3 段だけ（half と most の間の mid は、薄れ・暗幕の中間用） */
export const ALPHA = Object.freeze({ half: 0.5, mid: 0.625, most: 0.75 });

/** 字体は点の字 1 つだけ（読めるまでは sans-serif を点にする） */
export const DOT_FONT = '"DotGothic16", sans-serif';
export const FONT_CSS_URL = 'https://fonts.googleapis.com/css2?family=DotGothic16&display=swap';
