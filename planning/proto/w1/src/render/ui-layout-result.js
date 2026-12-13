// 結果画面（390×844px）と最初の 5 秒の操作案内の描画リストを作る純粋関数（docs/ui-system-w1.md の 2・8.2）。
// 座標は画面座標（左上原点）。色・字・線・透明度は ui-tokens.js のトークン名で指定する。
import { SCREEN } from '../core/constants.js';
import { GAP, GRID, MARGIN } from './ui-tokens.js';
import { buildVerdictCard, reasonLines } from './ui-layout-verdict.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */
/** @typedef {import('./ui-draw.js').FontName} FontName */
/** @typedef {import('./ui-draw.js').LineName} LineName */
/** @typedef {import('./ui-draw.js').AlphaName} AlphaName */
/** @typedef {'spotted' | 'escaped' | 'stepped'} ResultReason */
/** 指名の正誤（correct＝指名した人が犯人、wrong＝別の人を指名、none＝指名しなかった）。指名なし・踏みすぎでは使わない @typedef {'correct' | 'wrong' | 'none'} Verdict */

/**
 * 結果画面の入力状態
 * @typedef {object} ResultModel
 * @property {ResultReason} reason 終了理由
 * @property {number} round        ラウンド番号（1 から）
 * @property {number} points       点数
 * @property {number} items        このラウンドで拾った本物の数
 * @property {number} itemGoal     歩く速さが上がる目安の数（既定 3）
 * @property {string} fakeHint     このラウンドの偽物の見分けの要点（1 行）
 * @property {Verdict} [verdict]    指名の正誤。あれば偽物の振り返りの代わりに、犯人と靴底の欠けを見せる。省略＝従来の表示
 */

/** @type {Readonly<Record<ResultReason, string>>} */
const HEADINGS = Object.freeze({
  spotted: '見抜いた',
  escaped: '取り逃がした',
  stepped: '踏みすぎた',
});

const INNER_W = SCREEN.width - MARGIN * 2;
const RIGHT_X = SCREEN.width - MARGIN;
const HALF_W = INNER_W / 2;
const SLOT_SIZE = GRID * 24;
const HINT_MAX = 12; // 偽物の要点は、囲みの右側（約 190px）に収まる字数で折る
const HINT_LINES = 3;
const PIP_R = 6;
const PIP_STEP = GRID * 4;
const INTRO = Object.freeze({ fade: 4, mid: 4.5, end: 5, circleR: 11 });

/** @param {number} x @param {number} y @param {string} text @param {{ font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', alpha?: AlphaName }} opt @returns {DrawItem} */
const label = (x, y, text, opt) => ({ kind: 'text', x, y, text, baseline: 'middle', ...opt });

/** @param {[number, number]} p @param {[number, number]} s @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName }} opt @returns {DrawItem} */
const box = ([x, y], [w, h], opt) => ({ kind: 'rect', x, y, w, h, ...opt });

/** @param {[number, number]} a @param {[number, number]} b @param {ColorName} color @param {{ line: LineName, alpha?: AlphaName }} opt @returns {DrawItem} */
const rule = ([x1, y1], [x2, y2], color, opt) => ({ kind: 'line', x1, y1, x2, y2, color, ...opt });

/** 結果画面の配色（次へ＝白地黒、ゲームオーバー＝黒地白） @param {boolean} isNext */
function themeOf(isNext) {
  return isNext
    ? /** @type {const} */ ({
        bg: 'paper',
        fg: 'ink',
        sub: 'ink2',
        invBg: 'ink',
        invFg: 'paper',
        revBg: 'plate',
      })
    : /** @type {const} */ ({
        bg: 'ink',
        fg: 'paper',
        sub: 'plate',
        invBg: 'paper',
        invFg: 'ink',
        revBg: 'ink2',
      });
}

/** 文字列を HINT_MAX 字ごとに最大 HINT_LINES 行に分ける @param {string} text @returns {string[]} */
function splitHint(text) {
  const s = String(text ?? '');
  const lines = [];
  for (let i = 0; i < s.length && lines.length < HINT_LINES; i += HINT_MAX)
    lines.push(s.slice(i, i + HINT_MAX));
  return lines.length > 0 ? lines : [''];
}

/** 結果画面の上段（小見出し・大見出し・区切り・2 つの数字セル・理由） @param {ResultModel} m @param {boolean} isNext @param {ReturnType<typeof themeOf>} th @returns {DrawItem[]} */
function buildTop(m, isNext, th) {
  const round = Math.max(1, Math.floor(Number.isFinite(m.round) ? m.round : 1));
  const points = Math.max(0, Math.round(Number.isFinite(m.points) ? m.points : 0));
  const [cellY, cellH, colR] = [GRID * 42, GRID * 28, MARGIN + HALF_W];
  const unitX = MARGIN + GAP.l + String(round).length * GRID * 6 + GRID;
  const lines = reasonLines(m.reason, m.verdict);

  /** @type {DrawItem[]} */
  const out = [
    label(MARGIN, GRID * 14, isNext ? '次のラウンドへ' : 'ゲームオーバー', { font: 'label', color: th.sub }),
    label(MARGIN, GRID * 26, HEADINGS[m.reason] ?? HEADINGS.escaped, { font: 'display', color: th.fg }),
    rule([MARGIN, GRID * 36], [RIGHT_X, GRID * 36], th.fg, { line: 'bold' }),
    box([MARGIN, cellY], [HALF_W, cellH], { fill: th.invBg }),
    box([MARGIN, cellY], [INNER_W, cellH], { stroke: th.fg, line: 'bold' }),
    label(MARGIN + GAP.l, cellY + GRID * 5, 'ラウンド', { font: 'label', color: th.invFg }),
    label(MARGIN + GAP.l, cellY + GRID * 14, String(round), { font: 'title', color: th.invFg }),
    label(unitX, cellY + GRID * 15, '面', { font: 'bodyBold', color: th.invFg }),
    label(MARGIN + GAP.l, cellY + GRID * 23, isNext ? `次は ${round + 1} 面` : '1 面からやり直し', {
      font: 'label',
      color: th.invFg,
    }),
    label(colR + GAP.l, cellY + GRID * 5, '点数', { font: 'label', color: th.sub }),
    label(colR + GAP.l, cellY + GRID * 14, String(points), { font: 'title', color: th.fg }),
    label(colR + GAP.l, cellY + GRID * 23, isNext ? '持ち越し' : '持ち越しなし', {
      font: 'label',
      color: th.sub,
    }),
  ];
  for (let i = 0; i < lines.length; i++) {
    out.push(label(MARGIN, GRID * 79 + i * GAP.xl, lines[i], { font: 'body', color: th.fg }));
  }
  return out;
}

/** 偽物の振り返り（従来の表示） @param {ResultModel} m @param {ReturnType<typeof themeOf>} th @returns {DrawItem[]} */
function buildFakeCard(m, th) {
  const [revY, revH] = [GRID * 115, GRID * 32];
  const hintX = MARGIN + GAP.l + SLOT_SIZE + GAP.l;
  /** @type {DrawItem[]} */
  const out = [
    box([MARGIN, revY], [INNER_W, revH], { fill: th.revBg, stroke: th.fg, line: 'bold' }),
    { kind: 'slot', name: 'fake', x: MARGIN + GAP.l, y: revY + GAP.l, w: SLOT_SIZE, h: SLOT_SIZE },
    label(hintX, revY + GRID * 6, 'このラウンドの偽物', { font: 'labelBold', color: th.sub }),
  ];
  const hintLines = splitHint(m.fakeHint);
  for (let i = 0; i < hintLines.length; i++) {
    out.push(label(hintX, revY + GRID * 13 + i * GRID * 5, hintLines[i], { font: 'body', color: th.fg }));
  }
  return out;
}

/** 結果画面の下段（拾った本物・振り返り・次の操作ボタン） @param {ResultModel} m @param {boolean} isNext @param {ReturnType<typeof themeOf>} th @returns {DrawItem[]} */
function buildBottom(m, isNext, th) {
  const goal = Math.max(0, Math.round(Number.isFinite(m.itemGoal) ? m.itemGoal : 0));
  const items = Math.max(0, Math.round(Number.isFinite(m.items) ? m.items : 0));
  const [rowTop, rowMid, rowBot] = [GRID * 95, GRID * 102, GRID * 109];
  const [btnY, btnH] = [GRID * 185, GRID * 14];

  /** @type {DrawItem[]} */
  const out = [
    rule([MARGIN, rowTop], [RIGHT_X, rowTop], 'mute', { line: 'thin' }),
    rule([MARGIN, rowBot], [RIGHT_X, rowBot], 'mute', { line: 'thin' }),
    label(MARGIN, rowMid, isNext ? '拾った本物' : `拾った本物（速さの目安 ${goal}）`, {
      font: 'label',
      color: th.sub,
    }),
    label(RIGHT_X, rowMid, `${items} / ${goal} 個`, { font: 'bodyBold', color: th.fg, align: 'right' }),
  ];
  const dRight = RIGHT_X - GRID * 21;
  for (let i = 0; i < goal; i++) {
    const cx = dRight - PIP_R - (goal - 1 - i) * PIP_STEP;
    out.push(
      i < items
        ? { kind: 'diamond', x: cx, y: rowMid, r: PIP_R, fill: th.fg, stroke: th.fg, line: 'thin' }
        : { kind: 'diamond', x: cx, y: rowMid, r: PIP_R, stroke: 'mute', line: 'thin' },
    );
  }
  // 指名の正誤があれば、偽物の振り返りの代わりに犯人と靴底の欠けを見せる（踏みすぎでは出さない）
  if (m.verdict && m.reason !== 'stepped') out.push(...buildVerdictCard(m.verdict, th));
  else out.push(...buildFakeCard(m, th));
  out.push(
    box([MARGIN, btnY], [INNER_W, btnH], { fill: th.invBg }),
    label(SCREEN.width / 2, btnY + btnH / 2, isNext ? 'タップで次へ' : 'タップでもう一度', {
      font: 'bodyBold',
      color: th.invFg,
      align: 'center',
    }),
  );
  return out;
}

/** 結果画面（390×844px）の描画リストを返す @param {ResultModel} m @returns {DrawItem[]} */
export function resultLayout(m) {
  const isNext = m.reason === 'spotted';
  const th = themeOf(isNext);
  return [
    box([0, 0], [SCREEN.width, SCREEN.height], { fill: th.bg }),
    ...buildTop(m, isNext, th),
    ...buildBottom(m, isNext, th),
  ];
}

/** 最初の 5 秒の操作案内の描画リストを返す。4〜4.5 秒は 'most'、4.5〜5 秒は 'half'、5 秒以降は空配列 @param {number} time @returns {DrawItem[]} */
export function introLayout(time) {
  if (!Number.isFinite(time) || time < 0 || time >= INTRO.end) return [];
  /** @type {{ alpha?: AlphaName }} */
  const aOpt = time < INTRO.fade ? {} : time < INTRO.mid ? { alpha: 'most' } : { alpha: 'half' };
  const rows = [
    { y: GRID * 115, text: '画面をなぞる → 足を動かす' },
    { y: GRID * 129, text: 'リングを上下に → ピントを合わせる' },
  ];
  const [lineL, lineR] = [GRID * 9, SCREEN.width - GRID * 9];
  /** @type {DrawItem[]} */
  const out = [];
  for (const row of rows) {
    out.push(
      rule([lineL, row.y + GAP.l], [lineR, row.y + GAP.l], 'paper', { line: 'bold', ...aOpt }),
      {
        kind: 'circle',
        x: lineL + GAP.m,
        y: row.y,
        r: INTRO.circleR,
        fill: 'paper',
        stroke: 'ink',
        line: 'thin',
        ...aOpt,
      },
      label(lineL + GAP.xl + GAP.m, row.y, row.text, { font: 'bodyBold', color: 'ink', ...aOpt }),
    );
  }
  return out;
}
