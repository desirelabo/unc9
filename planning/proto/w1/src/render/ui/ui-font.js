// UI の字体（Google Fonts の点の字）を読み込む。読めるまで・読めなかったときは代わりの字を点にして出す（dot-text.js が毎フレーム確かめて切り替える）。
import { DOT_FONT, FONT_CSS_URL } from './ui-tokens.js';

/** 字体のデータは文字の範囲ごとに分かれているので、画面に出す字を全部渡して先に読む（test/board-text.test.js が漏れを検査する） */
export const FONT_SAMPLE =
  '0123456789+×.＝？、。　 For Next Soon Shimei Please watch your step 普通急行秒犯人行終点は誰をタップまもなく指名次の番線発車しますただいま確認てご注意くさ遅延あと回ベチャッ靴汚れ忘物本でに変更こですか' +
  'ドア閉り駆け込み乗やめ時間調整っ電ゆき足元落ち底欠見か掛たら駅係員知お日も利用う到着済抜逃げられ運転合わせ踏すぎ基準超え待出口面停隠なぞよると止一致自分跡数早押へもう度取消追減速選べ手前にイテムGETがざ越つ当下偽湯気なハエ';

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
