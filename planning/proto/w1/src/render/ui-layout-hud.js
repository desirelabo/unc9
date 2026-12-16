// プレイ中の操作域（下 1/4）の描画リストを作る純粋関数（docs/ui-system-w1.md の 2.1・8.2）。
// 座標は画面座標（390×844px、左上原点）。色・字・線・透明度は ui-tokens.js のトークン名で指定する。
import { BRAKE, SCREEN } from '../core/constants.js';
import { GAP, GRID, HUD_COLUMNS, HUD_HINT, HUD_ZONE, MARGIN, MOTION } from './ui-tokens.js';
import { PIP_R, PIP_STEP, ln, rc, tx } from './ui-parts.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */

/**
 * プレイ中 HUD の入力状態
 * @typedef {object} HudModel
 * @property {number} round       ラウンド番号（1 から）
 * @property {number} secondsLeft 残り秒（小数。表示は切り上げの整数）
 * @property {number} stepsLeft   失敗までの残り回数
 * @property {number} stepLimit   踏める回数の上限（既定 1：踏んだら即アウト）
 * @property {number} points      点数
 * @property {number} items       このラウンドで拾った本物の数
 * @property {number} itemGoal    歩く速さが上がる目安の数（既定 3）
 * @property {boolean} boosted    速くなっているか（items >= itemGoal。残りのラウンドは歩く速さ 1.5 倍）
 * @property {number} footOffset  足の前後（-1〜+1。1 で最も前へ出している）
 * @property {number} speedLevel 速さレバー（BRAKE.min〜1）
 * @property {boolean} [designating] 指名の時間か（足とリングは操作しない。ヒントも「人をタップ→確定」に変わる）
 */

/** 操作域内の縦座標と寸法（オフセット・高さは GRID=4px の倍数。足印 14×6 は仕様どおり） */
const Y0 = HUD_ZONE.top;
const FOOT_RAIL = Object.freeze({ top: Y0 + GRID * 7, h: GRID * 32, ticks: 8, barW: 14, barH: 6 });
const RING = Object.freeze({ top: Y0 + GRID * 4, bot: Y0 + GRID * 42, tri: GRID * 3 });
const RING_TICKS = Object.freeze([0.25, 0.5, 0.75, 1]);
const HINT_Y = Y0 + GRID * 44;
/** 点数の数字 1 字の幅の見積もり [px]（bodyBold 16px の数字。左の列で菱形と重ならない判定に使う） */
const DIGIT_W = 11;
// 操作の説明は薄くしたい場所だが、字は alpha を掛けず mute（plate 上で 5.2:1）で読める濃さにする
const HINT_TEXT = /** @type {const} */ ({ font: 'label', color: 'mute', align: 'center' });
/** @param {number} v @param {number} lo @param {number} hi @param {number} fb @returns {number} */
const clampN = (v, lo, hi, fb) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : fb));

/** 速さレバー lv（BRAKE.min〜1）をリング縦軸の y 座標（上端=100%、下端=BRAKE.min、直線）に変換する @param {number} lv @returns {number} */
function levelToY(lv) {
  const ratio = (clampN(lv, BRAKE.min, 1, 1) - BRAKE.min) / (1 - BRAKE.min);
  return RING.bot - ratio * (RING.bot - RING.top);
}

/** 左列 1 行目：ラウンドタグとタイマー（残り 10 秒以下で反転） @param {HudModel} m @param {number} infoL @param {number} infoR @returns {DrawItem[]} */
function buildInfoHeader(m, infoL, infoR) {
  const round = Math.max(1, Math.floor(clampN(m.round, 1, 999, 1)));
  const sec = Math.max(0, Math.ceil(clampN(m.secondsLeft, 0, 9999, 0)));
  const urgent = sec <= MOTION.urgentSeconds;
  /** @type {ColorName} */
  const lCol = urgent ? 'paper' : 'ink2';
  /** @type {ColorName} */
  const vCol = urgent ? 'paper' : 'ink';
  const tX = infoL + GRID * 14;
  const tY = Y0 + GAP.s;
  /** @type {DrawItem[]} */
  const out = [
    rc([infoL, Y0 + GAP.m], [GRID * 12, GAP.xl], { fill: 'ink' }),
    tx(infoL + GRID * 6, Y0 + GAP.xl, `${round} 面`, { font: 'label', color: 'paper', align: 'center' }),
  ];
  if (urgent) out.push(rc([tX, tY], [infoR - tX, GRID * 12], { fill: 'ink' }));
  out.push(
    tx(infoR - GRID, tY + GAP.m, '犯人まで あと', { font: 'label', color: lCol, align: 'right' }),
    tx(infoR - GRID * 5, tY + GRID * 8, String(sec), { font: 'value', color: vCol, align: 'right' }),
    tx(infoR - GRID, tY + GRID * 9, '秒', { font: 'label', color: lCol, align: 'right' }),
  );
  return out;
}

/** n 個の印の中心 x を右詰めで返す（left〜right に入らない間隔は PIP_STEP から詰め、丸が接する 2×PIP_R までとする） @param {number} n @param {number} left @param {number} right @returns {number[]} */
function pipXs(n, left, right) {
  const fit = n > 1 ? Math.floor((right - left - PIP_R * 2) / (n - 1)) : PIP_STEP;
  const step = clampN(fit, PIP_R * 2, PIP_STEP, PIP_STEP);
  return Array.from({ length: n }, (_, i) => right - PIP_R - (n - 1 - i) * step);
}

/** 左列 2〜3 行目：失敗の残り・点数と拾った数（点数が長く菱形が入らないときは、菱形を点数の下の行へ回す） @param {HudModel} m @param {number} infoL @param {number} infoR @returns {DrawItem[]} */
function buildInfoBody(m, infoL, infoR) {
  const stepLimit = Math.round(clampN(m.stepLimit, 0, 12, 0));
  const stepsLeft = Math.round(clampN(m.stepsLeft, 0, stepLimit, 0));
  const points = Math.round(clampN(m.points, 0, 999999, 0));
  const itemGoal = Math.round(clampN(m.itemGoal, 0, 12, 0));
  const items = Math.round(clampN(m.items, 0, 999, 0));
  const [ySteps, yScore] = [Y0 + GRID * 18, Y0 + GRID * 26];
  const numX = infoL + GRID * 9;
  const numR = numX + String(points).length * DIGIT_W;
  const fits = itemGoal * PIP_R * 2 <= infoR - numR - GAP.s;
  const [yGoal, goalL] = fits ? [yScore, numR + GAP.s] : [yScore + GRID * 4, infoL];

  /** @type {DrawItem[]} */
  const out = [tx(infoL, ySteps, '残り', { font: 'label', color: 'ink2' })];
  pipXs(stepLimit, infoL + GRID * 8, infoR).forEach((cx, i) => {
    const base = { kind: /** @type {const} */ ('circle'), x: cx, y: ySteps, r: PIP_R };
    out.push(i < stepsLeft ? { ...base, fill: 'ink' } : { ...base, stroke: 'mute', line: 'thin' });
  });
  out.push(
    tx(infoL, yScore, '点数', { font: 'label', color: 'ink2' }),
    tx(numX, yScore, String(points), { font: 'bodyBold', color: 'ink' }),
  );
  pipXs(itemGoal, goalL, infoR).forEach((cx, i) => {
    const base = { kind: /** @type {const} */ ('diamond'), x: cx, y: yGoal, r: PIP_R };
    out.push(
      i < items
        ? { ...base, fill: 'ink', stroke: 'ink', line: 'thin' }
        : { ...base, stroke: 'ink2', line: 'thin' },
    );
  });
  return out;
}

/** 左列 3 行目の中ほどの印：速くなったら反転で「速い ×1.5」（未達は何も出さない。あと何個かは菱形で足りる） @param {boolean} boosted @param {number} infoL @returns {DrawItem[]} */
function buildBoostMark(boosted, infoL) {
  const [x, w, y] = [infoL + GRID * 17, GRID * 19, Y0 + GRID * 34];
  const t = tx(x + w / 2, y, '速い ×1.5', { font: 'labelBold', color: 'paper', align: 'center' });
  return boosted === true ? [rc([x, y - GAP.s], [w, GAP.l], { fill: 'ink' }), t] : [];
}

/** 中の列：足の速さ目盛り（0.6〜1.4）と現在位置の四角（指名の時間は中抜き） @param {number} footOffset @param {boolean} idle @returns {DrawItem[]} */
function buildFootColumn(footOffset, idle) {
  const { x, w } = HUD_COLUMNS.foot;
  const cx = x + w / 2;
  const off = clampN(footOffset, -1, 1, 0);
  const stepY = FOOT_RAIL.h / FOOT_RAIL.ticks;
  const markY = FOOT_RAIL.top + ((1 - off) / 2) * FOOT_RAIL.h - FOOT_RAIL.barH / 2;
  /** @type {DrawItem[]} */
  const out = [
    tx(cx, Y0 + GAP.m, '1.4', { font: 'labelBold', color: 'ink', align: 'center' }),
    tx(cx, Y0 + GRID * 41, '0.6', { font: 'labelBold', color: 'ink', align: 'center' }),
    ln([cx, FOOT_RAIL.top], [cx, FOOT_RAIL.top + FOOT_RAIL.h], 'ink2', { line: 'thin' }),
  ];
  for (let i = 0; i <= FOOT_RAIL.ticks; i++) {
    const ty = FOOT_RAIL.top + i * stepY;
    out.push(ln([cx - GAP.s, ty], [cx + GAP.s, ty], 'mute', { line: 'thin' }));
  }
  out.push(
    rc(
      [cx - FOOT_RAIL.barW / 2, markY],
      [FOOT_RAIL.barW, FOOT_RAIL.barH],
      idle ? { stroke: 'ink', line: 'thin' } : { fill: 'ink' },
    ),
    ln([x + w, Y0 + GAP.s], [x + w, HINT_Y - GAP.s], 'ink2', { line: 'thin' }),
  );
  return out;
}

/** 右の列：速さレバーの読み出しと縦軸（上へ動かすと速く、下へ動かすと遅い。指名の時間は中抜き） @param {number} level @param {boolean} idle @returns {DrawItem[]} */
function buildRingColumn(level, idle) {
  const { x, w } = HUD_COLUMNS.ring;
  const lv = clampN(level, BRAKE.min, 1, 1);
  const [readX, readW, readY, axisX] = [x + GAP.s, GRID * 19, Y0 + GRID * 12, x + GRID * 25];
  /** @type {ColorName} */
  const txtCol = idle ? 'ink' : 'paper';
  /** @type {DrawItem[]} */
  const out = [
    tx(readX, Y0 + GRID * 8, '速さ', { font: 'label', color: 'ink2' }),
    rc([readX, readY], [readW, GRID * 10], idle ? { stroke: 'ink', line: 'thin' } : { fill: 'ink' }),
    tx(readX + readW - GRID * 5, readY + GRID * 5, String(Math.round(lv * 100)), {
      font: 'value',
      color: txtCol,
      align: 'right',
    }),
    tx(readX + readW - GRID, readY + GRID * 6, '%', { font: 'label', color: txtCol, align: 'right' }),
    ln([axisX, RING.top], [axisX, RING.bot], 'ink', { line: 'bold' }),
  ];
  for (const t of RING_TICKS) {
    const ty = levelToY(t);
    out.push(
      ln([axisX, ty], [axisX + GAP.s, ty], 'ink', { line: 'thin' }),
      tx(x + w, ty, `${Math.round(t * 100)}`, { font: 'labelBold', color: 'ink', align: 'right' }),
    );
  }
  out.push({
    kind: 'tri',
    x: axisX,
    y: levelToY(lv),
    size: RING.tri,
    dir: 'right',
    fill: idle ? 'mute' : 'ink',
  });
  return out;
}

/** プレイ中の操作域（390×211px）の描画リストを返す @param {HudModel} m @returns {DrawItem[]} */
export function hudLayout(m) {
  const infoL = HUD_COLUMNS.info.x;
  const infoR = infoL + HUD_COLUMNS.info.w - GAP.s;
  const idle = m.designating === true;
  const hint = idle ? HUD_HINT.designate : HUD_HINT.play;
  return [
    rc([0, Y0], [SCREEN.width, HUD_ZONE.height], { fill: 'plate' }),
    ln([0, Y0], [SCREEN.width, Y0], 'ink2', { line: 'thin' }),
    ...buildInfoHeader(m, infoL, infoR),
    ...buildInfoBody(m, infoL, infoR),
    ...buildBoostMark(m.boosted, infoL),
    ...buildFootColumn(m.footOffset, idle),
    ...buildRingColumn(m.speedLevel, idle),
    ln([MARGIN, HINT_Y], [SCREEN.width - MARGIN, HINT_Y], 'mute', { line: 'thin' }),
    ...hint.map((t, i) => tx(SCREEN.width / 2, HINT_Y + GRID * 3 + i * GRID * 3, t, HINT_TEXT)),
  ];
}
