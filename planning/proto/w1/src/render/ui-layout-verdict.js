// 結果画面の「指名の正誤」の振り返り（犯人の絵と靴底の欠け）の描画リスト。ui-layout-result.js から分けた（行数の上限のため）。
import { SCREEN } from '../core/constants.js';
import { GAP, GRID, MARGIN } from './ui-tokens.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */
/** @typedef {import('./ui-draw.js').FontName} FontName */
/** @typedef {import('./ui-draw.js').LineName} LineName */
/** @typedef {import('./ui-draw.js').AlphaName} AlphaName */
/** @typedef {'spotted' | 'escaped' | 'stepped'} ResultReason */
/** 指名の正誤（correct＝指名した人が犯人、wrong＝別の人を指名、none＝指名しなかった） @typedef {'correct' | 'wrong' | 'none'} Verdict */
/** 結果画面の配色（ui-layout-result.js の themeOf の戻り値のうち、ここで使う項目） @typedef {{ bg: ColorName, fg: ColorName, sub: ColorName, invBg: ColorName, invFg: ColorName, revBg: ColorName }} Theme */

const INNER_W = SCREEN.width - MARGIN * 2;
const RIGHT_X = SCREEN.width - MARGIN;

/** @param {number} x @param {number} y @param {string} text @param {{ font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', alpha?: AlphaName }} opt @returns {DrawItem} */
const label = (x, y, text, opt) => ({ kind: 'text', x, y, text, baseline: 'middle', ...opt });

/** @param {[number, number]} p @param {[number, number]} s @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName }} opt @returns {DrawItem} */
const box = ([x, y], [w, h], opt) => ({ kind: 'rect', x, y, w, h, ...opt });

/** 指名の正誤ごとの理由の文（責めない言い方） @type {Readonly<Record<Verdict, string[]>>} */
const VERDICT_LINES = Object.freeze({
  correct: ['指名した人が犯人だった。', '靴底の欠けがぴったり一致した。'],
  wrong: ['選んだ人とは別の人が犯人だった。', '次はきっと見つかる。'],
  none: ['時間内に指名できなかった。', '本当の犯人はこの人だった。'],
});

/** 人の簡単な絵（脚・胴・頭）。box の中の cx・足元 bottomY に置く @param {number} cx @param {number} bottomY @param {ColorName} color @returns {DrawItem[]} */
function personFigure(cx, bottomY, color) {
  return [
    box([cx - 10, bottomY - 30], [7, 30], { fill: color }),
    box([cx + 3, bottomY - 30], [7, 30], { fill: color }),
    box([cx - 15, bottomY - 60], [30, 30], { fill: color }),
    { kind: 'circle', x: cx, y: bottomY - 72, r: 10, fill: color },
  ];
}

/** 反転の札（「犯人」など）。上辺は y @param {[number, number]} at 左上 @param {number} w @param {string} text @param {Theme} th @returns {DrawItem[]} */
function tag([x, y], w, text, th) {
  return [
    box([x, y], [w, GRID * 6], { fill: th.invBg }),
    label(x + w / 2, y + GRID * 3, text, { font: 'labelBold', color: th.invFg, align: 'center' }),
  ];
}

/** 枠（地の色の四角に線）。人や靴底の絵を入れる @param {[number, number, number, number]} r x・y・w・h @param {Theme} th @param {ColorName} stroke @param {LineName} line @returns {DrawItem} */
const frame = ([x, y, w, h], th, stroke, line) => box([x, y], [w, h], { fill: th.bg, stroke, line });

/** 指名の正誤の振り返り（犯人の絵と靴底の欠け）。高さ GRID*58 @param {Verdict} verdict @param {Theme} th @returns {DrawItem[]} */
export function buildVerdictCard(verdict, th) {
  const [revY, revH] = [GRID * 115, GRID * 58];
  const x0 = MARGIN + GAP.l;
  const innerR = RIGHT_X - GAP.l;
  /** @type {DrawItem[]} */
  const out = [box([MARGIN, revY], [INNER_W, revH], { fill: th.revBg, stroke: th.fg, line: 'bold' })];
  if (verdict === 'wrong') {
    const [cardY, cardH, cardW] = [revY + GRID * 11, GRID * 32, GRID * 26];
    const x2 = x0 + cardW + GAP.s;
    const x3 = x2 + cardW + GAP.s;
    const w3 = innerR - x3;
    out.push(
      label(x0, revY + GRID * 6, '指名した人と本当の犯人', { font: 'labelBold', color: th.sub }),
      frame([x0, cardY, cardW, cardH], th, 'mute', 'thin'),
      ...personFigure(x0 + cardW / 2, cardY + cardH - GAP.m, th.fg),
      label(x0 + cardW / 2, cardY + GRID * 4, '指名した人', {
        font: 'label',
        color: th.sub,
        align: 'center',
      }),
      frame([x2, cardY, cardW, cardH], th, th.fg, 'bold'),
      ...personFigure(x2 + cardW / 2, cardY + cardH - GAP.m, th.fg),
      ...tag([x2 + GRID * 4, cardY + GRID * 2], cardW - GRID * 8, '犯人', th),
      frame([x3, cardY, w3, cardH], th, th.fg, 'thin'),
      { kind: 'slot', name: 'sole', x: x3, y: cardY + GAP.s, w: w3, h: GRID * 24 },
      label(x3 + w3 / 2, cardY + GRID * 28, '靴底の欠け', {
        font: 'labelBold',
        color: th.fg,
        align: 'center',
      }),
      label(x0, revY + GRID * 49, '本当の犯人の靴底には丸い欠けがあった。', { font: 'label', color: th.fg }),
      label(x0, revY + GRID * 54, '次はきっと見分けられる。', { font: 'label', color: th.sub }),
    );
    return out;
  }
  // 正解・指名なし：左に犯人、右に靴底の欠け
  const [boxY, boxH, leftW] = [revY + GRID * 12, GRID * 36, GRID * 34];
  const rightX = x0 + leftW + GAP.l;
  const rightW = innerR - rightX;
  const correct = verdict === 'correct';
  out.push(
    label(x0, revY + GRID * 6, correct ? '正解の記録（指名＝犯人）' : '時間切れ（未指名）— 本当の犯人', {
      font: 'labelBold',
      color: th.sub,
    }),
    frame([x0, boxY, leftW, boxH], th, th.fg, correct ? 'thin' : 'bold'),
    ...personFigure(x0 + leftW / 2, boxY + boxH - GRID * 5, th.fg),
    ...tag([x0 + GRID * 4, boxY + GRID * 2], leftW - GRID * 8, correct ? '犯人（一致）' : '犯人', th),
    frame([rightX, boxY, rightW, boxH], th, th.fg, 'thin'),
    { kind: 'slot', name: 'sole', x: rightX, y: boxY + GAP.s, w: rightW, h: GRID * 28 },
    label(rightX + rightW / 2, boxY + GRID * 31, '犯人の靴底の欠け', {
      font: 'labelBold',
      color: th.fg,
      align: 'center',
    }),
    label(x0, revY + GRID * 53, correct ? '自分の靴と同じ欠けを見抜いた。' : '次は見つかる。', {
      font: 'label',
      color: th.sub,
    }),
  );
  return out;
}

/** 理由の文（最大 2 行）を返す @param {ResultReason} reason @param {Verdict} [verdict] @returns {string[]} */
export function reasonLines(reason, verdict) {
  if (verdict && reason !== 'stepped') return [...VERDICT_LINES[verdict]];
  if (reason === 'spotted') return ['その靴底の欠けは', '自分の靴と同じだった。'];
  if (reason === 'escaped') return ['犯人にピントが届かず、', '人波の中で見失った。'];
  return ['踏みすぎた。', 'ウンコを踏んだ回数が上限に達した。'];
}
