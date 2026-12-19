// UI の字体（Google Fonts の点の字）を読み込む。読めるまで・読めなかったときは代わりの字を点にして出す（dot-text.js が毎フレーム確かめて切り替える）。
import { copyChars } from '../board/board-copy.js';
import { DOT_FONT, FONT_CSS_URL } from './ui-tokens.js';

/** 字体のデータは文字の範囲ごとに分かれているので、画面に出す字を全部渡して先に読む。文言の表（board-copy.js）の字は自動で入る */
export const FONT_SAMPLE = `0123456789+×.＝？、。\u3000 ${copyChars()}`;

/**
 * 字体の CSS を足し、使う字の読み込みを始める。失敗しても例外にしない（false を返す）。
 * @param {Pick<Document, 'head' | 'createElement' | 'fonts'>} [doc]
 * @returns {Promise<boolean>} 読めたら true
 */
export function loadUiFonts(doc = document) {
  if (!doc.head || !doc.fonts) return Promise.resolve(false);
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_CSS_URL;
  // 字体の定義（@font-face）はスタイルシートが読めてから現れるので、読み込みの完了を待ってから字体を読む
  const sheet = new Promise((resolve) => {
    link.onload = () => resolve(true);
    link.onerror = () => resolve(false);
  });
  doc.head.appendChild(link);
  const fonts = /** @type {FontFaceSet} */ (doc.fonts);
  return sheet
    .then((ok) => ok && fonts.load(`16px ${DOT_FONT}`, FONT_SAMPLE).then(() => true))
    .catch(() => false);
}
