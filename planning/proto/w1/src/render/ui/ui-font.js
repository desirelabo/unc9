// UI の字体（Google Fonts）を読み込む。読めるまで・読めなかったときは sans-serif のまま（描画は毎フレームなので、読めた次のフレームから切り替わる）。
import { FAMILY, FONT_CSS_URL } from './ui-tokens.js';

/** 字体のデータは文字の範囲ごとに分かれているので、画面に出す日本語の見本で読み込みを促す */
const SAMPLE = '見抜いた取り逃がした踏みすぎ犯人まであと秒面点数拾った本物ラウンド偽物タップ次0123456789.m';

/**
 * 読み込む字体（ctx.font と同じ書き方）
 * @type {ReadonlyArray<string>}
 */
const FACES = Object.freeze([`500 16px ${FAMILY.ui}`, `700 16px ${FAMILY.ui}`, `400 40px ${FAMILY.display}`]);

/**
 * 字体の CSS を足し、使う字体の読み込みを始める。失敗しても例外にしない（false を返す）。
 * @param {Pick<Document, 'head' | 'createElement' | 'fonts'>} [doc]
 * @returns {Promise<boolean>} 全部読めたら true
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
    .then((ok) => ok && Promise.all(FACES.map((face) => fonts.load(face, SAMPLE))).then(() => true))
    .catch(() => false);
}
