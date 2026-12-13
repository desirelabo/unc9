// プレイ中の操作域（下 1/4）の描画リストを作る純粋関数（docs/ui-system-w1.md の 2.1・8.2）。
// 座標は画面座標（390×844px、左上原点）。色・字・線・透明度は ui-tokens.js のトークン名で指定する。
import { FOCUS, FOOT, SCREEN } from '../core/constants.js';
import { focusReach } from '../core/pace.js';
import { GAP, GRID, HUD_COLUMNS, HUD_ZONE, MARGIN, MOTION } from './ui-tokens.js';

/** @typedef {import('./ui-draw.js').DrawItem} DrawItem */
/** @typedef {import('./ui-draw.js').ColorName} ColorName */
/** @typedef {import('./ui-draw.js').FontName} FontName */
/** @typedef {import('./ui-draw.js').LineName} LineName */
/** @typedef {import('./ui-draw.js').AlphaName} AlphaName */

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
 * @property {number} clue        見抜きの進み（0〜1）
 * @property {number} footOffset  足の前後（-1〜+1。1 で最も前へ出している）
 * @property {number} focus       今の焦点 [m]（0.8〜12）
 * @property {{ band: 'none' | 'far' | 'near' | 'on', direction: -1 | 0 | 1 }} [hint] ピントの合い具合（省略時は何も足さない。direction 1＝焦点を遠くへ）
 */

/** 操作域内の縦座標と寸法（オフセット・高さは GRID=4px の倍数。足印 14×6 は仕様どおり） */
const Y0 = HUD_ZONE.top;
const FOOT_RAIL = Object.freeze({ top: Y0 + GRID * 7, h: GRID * 32, ticks: 8, barW: 14, barH: 6 });
const RING = Object.freeze({ top: Y0 + GRID * 4, bot: Y0 + GRID * 42, tri: GRID * 3 });
const RING_TICKS = Object.freeze([1, 2, 4, 8]);
const HINT_Y = Y0 + GRID * 46;
const PIP_R = 6;
const PIP_STEP = GRID * 4;
const LN_MIN = Math.log(FOCUS.min);
const LN_SPAN = Math.log(FOCUS.max) - LN_MIN;

/** @param {number} v @param {number} lo @param {number} hi @param {number} fb @returns {number} */
const clampN = (v, lo, hi, fb) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : fb));

/** @param {number} x @param {number} y @param {string} text @param {{ font: FontName, color: ColorName, align?: 'left' | 'center' | 'right', alpha?: AlphaName }} opt @returns {DrawItem} */
const tx = (x, y, text, opt) => ({ kind: 'text', x, y, text, baseline: 'middle', ...opt });

/** @param {[number, number]} p @param {[number, number]} s @param {{ fill?: ColorName, stroke?: ColorName, line?: LineName }} opt @returns {DrawItem} */
const rc = ([x, y], [w, h], opt) => ({ kind: 'rect', x, y, w, h, ...opt });

/** @param {[number, number]} a @param {[number, number]} b @param {ColorName} color @param {{ line: LineName, alpha?: AlphaName }} opt @returns {DrawItem} */
const ln = ([x1, y1], [x2, y2], color, opt) => ({ kind: 'line', x1, y1, x2, y2, color, ...opt });

/** 焦点距離 f [m] をリング縦軸の y 座標（上端=12m、下端=0.8m、対数比例）に変換する @param {number} f @returns {number} */
function focusToY(f) {
  const ratio = (Math.log(clampN(f, FOCUS.min, FOCUS.max, FOCUS.min)) - LN_MIN) / LN_SPAN;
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

/** 左列 2〜4 行目：失敗の残り・点数と拾った数・見抜きゲージ @param {HudModel} m @param {number} infoL @param {number} infoR @returns {DrawItem[]} */
function buildInfoBody(m, infoL, infoR) {
  const stepLimit = Math.round(clampN(m.stepLimit, 0, 12, 0));
  const stepsLeft = Math.round(clampN(m.stepsLeft, 0, stepLimit, 0));
  const points = Math.round(clampN(m.points, 0, 999999, 0));
  const itemGoal = Math.round(clampN(m.itemGoal, 0, 12, 0));
  const items = Math.round(clampN(m.items, 0, 999, 0));
  const clue = clampN(m.clue, 0, 1, 0);
  const [ySteps, yScore, yClue, yGauge] = [Y0 + GRID * 18, Y0 + GRID * 26, Y0 + GRID * 34, Y0 + GRID * 38];
  const gaugeW = infoR - infoL;

  /** @type {DrawItem[]} */
  const out = [tx(infoL, ySteps, '残り', { font: 'label', color: 'ink2' })];
  for (let i = 0; i < stepLimit; i++) {
    const cx = infoR - PIP_R - (stepLimit - 1 - i) * PIP_STEP;
    out.push(
      i < stepsLeft
        ? { kind: 'circle', x: cx, y: ySteps, r: PIP_R, fill: 'ink' }
        : { kind: 'circle', x: cx, y: ySteps, r: PIP_R, stroke: 'mute', line: 'thin' },
    );
  }
  out.push(
    tx(infoL, yScore, '点数', { font: 'label', color: 'ink2' }),
    tx(infoL + GRID * 9, yScore, String(points), { font: 'bodyBold', color: 'ink' }),
  );
  for (let i = 0; i < itemGoal; i++) {
    const cx = infoR - PIP_R - (itemGoal - 1 - i) * PIP_STEP;
    out.push(
      i < items
        ? { kind: 'diamond', x: cx, y: yScore, r: PIP_R, fill: 'ink', stroke: 'ink', line: 'thin' }
        : { kind: 'diamond', x: cx, y: yScore, r: PIP_R, stroke: 'ink2', line: 'thin' },
    );
  }
  out.push(
    tx(infoL, yClue, '見抜き', { font: 'label', color: 'ink2' }),
    tx(infoR, yClue, `${Math.round(clue * 100)}%`, { font: 'label', color: 'ink', align: 'right' }),
    rc([infoL, yGauge], [gaugeW, GAP.m], { stroke: 'ink2', line: 'thin' }),
    rc([infoL, yGauge], [Math.round(gaugeW * clue), GAP.m], { fill: 'ink' }),
  );
  return out;
}

/** 見抜き行の中ほどの印：速くなったら反転で「速い ×1.5」（未達は何も出さない。あと何個かは菱形で足りる） @param {boolean} boosted @param {number} infoL @returns {DrawItem[]} */
function buildBoostMark(boosted, infoL) {
  const [x, w, y] = [infoL + GRID * 17, GRID * 19, Y0 + GRID * 34];
  const t = tx(x + w / 2, y, '速い ×1.5', { font: 'labelBold', color: 'paper', align: 'center' });
  return boosted === true ? [rc([x, y - GAP.s], [w, GAP.l], { fill: 'ink' }), t] : [];
}

/** 中の列：足の速さ目盛り（0.6〜1.4）と現在位置の四角 @param {number} footOffset @returns {DrawItem[]} */
function buildFootColumn(footOffset) {
  const { x, w } = HUD_COLUMNS.foot;
  const cx = x + w / 2;
  const off = clampN(footOffset, -1, 1, 0);
  const stepY = FOOT_RAIL.h / FOOT_RAIL.ticks;
  const markY = FOOT_RAIL.top + ((1 - off) / 2) * FOOT_RAIL.h - FOOT_RAIL.barH / 2;
  /** @type {DrawItem[]} */
  const out = [
    tx(cx, Y0 + GAP.m, '1.4', { font: 'labelBold', color: 'ink', align: 'center' }),
    tx(cx, Y0 + GRID * 43, '0.6', { font: 'labelBold', color: 'ink', align: 'center' }),
    ln([cx, FOOT_RAIL.top], [cx, FOOT_RAIL.top + FOOT_RAIL.h], 'ink2', { line: 'thin' }),
  ];
  for (let i = 0; i <= FOOT_RAIL.ticks; i++) {
    const ty = FOOT_RAIL.top + i * stepY;
    out.push(ln([cx - GAP.s, ty], [cx + GAP.s, ty], 'mute', { line: 'thin' }));
  }
  out.push(
    rc([cx - FOOT_RAIL.barW / 2, markY], [FOOT_RAIL.barW, FOOT_RAIL.barH], { fill: 'ink' }),
    ln([x + w, Y0 + GAP.s], [x + w, HINT_Y - GAP.s], 'ink2', { line: 'thin' }),
  );
  return out;
}

/** 右の列：ピントの読み出しと対数縦軸（0.8〜12m、届く上限で線と濃さを分ける） @param {number} focus @param {number} footOffset @returns {DrawItem[]} */
function buildRingColumn(focus, footOffset) {
  const { x, w } = HUD_COLUMNS.ring;
  const off = clampN(footOffset, -1, 1, 0);
  const fVal = clampN(focus, FOCUS.min, FOCUS.max, FOCUS.min);
  const reach = focusReach(off * FOOT.range, FOOT.range);
  const [readX, readW, readY, axisX, reachY] = [
    x + GAP.s,
    GRID * 19,
    Y0 + GRID * 12,
    x + GRID * 25,
    focusToY(reach),
  ];
  /** @type {DrawItem[]} */
  const out = [
    tx(readX, Y0 + GRID * 8, 'ピント', { font: 'label', color: 'ink2' }),
    rc([readX, readY], [readW, GRID * 10], { fill: 'ink' }),
    tx(readX + readW - GRID * 5, readY + GRID * 5, fVal.toFixed(1), {
      font: 'value',
      color: 'paper',
      align: 'right',
    }),
    tx(readX + readW - GRID, readY + GRID * 6, 'm', { font: 'label', color: 'paper', align: 'right' }),
    tx(readX, Y0 + GRID * 26, `上限 ${reach.toFixed(1)}m`, { font: 'label', color: 'ink2' }),
    ln([axisX, RING.top], [axisX, reachY], 'mute', { line: 'thin' }),
    ln([axisX, reachY], [axisX, RING.bot], 'ink', { line: 'bold' }),
    ln([axisX - GRID, reachY], [axisX + GAP.m, reachY], 'ink', { line: 'bold' }),
  ];
  for (const dist of RING_TICKS) {
    const ty = focusToY(dist);
    const beyond = dist > reach;
    const col = beyond ? 'mute' : 'ink';
    const aOpt = beyond ? /** @type {const} */ ({ alpha: 'half' }) : {};
    out.push(
      ln([axisX, ty], [axisX + GAP.s, ty], col, { line: 'thin', ...aOpt }),
      tx(x + w, ty, `${dist}m`, { font: 'labelBold', color: col, align: 'right', ...aOpt }),
    );
  }
  out.push({ kind: 'tri', x: axisX, y: focusToY(fVal), size: RING.tri, dir: 'right', fill: 'ink' });
  return out;
}

/**
 * 右の列：ピントの合い具合の札（読み出しと「上限」の下。縦軸の目盛りの字に重ならない左側）。
 * none は薄い枠、far は細枠と二重の矢印、near は太枠と矢印 1 つ、on は黒地白字の反転。点滅・揺れはなし。
 * @param {HudModel['hint']} hint
 * @returns {DrawItem[]}
 */
function buildHintTag(hint) {
  if (hint === undefined) return [];
  const [x, y, w, h] = [HUD_COLUMNS.ring.x + GAP.s, Y0 + GRID * 31, GRID * 19, GRID * 8];
  const [cy, tx0] = [y + h / 2, x + GRID * 3];
  const up = hint.direction >= 0;
  /** @type {'up' | 'down'} */
  const dir = up ? 'up' : 'down';
  const word = up ? '遠く' : '近く';
  if (hint.band === 'on') {
    return [
      rc([x, y], [w, h], { fill: 'ink' }),
      rc([x + 2, y + 2], [w - 4, h - 4], { stroke: 'paper', line: 'thin' }),
      tx(x + w / 2, cy, 'ピント合致', { font: 'labelBold', color: 'paper', align: 'center' }),
    ];
  }
  if (hint.band === 'near') {
    return [
      rc([x, y], [w, h], { fill: 'paper', stroke: 'ink', line: 'bold' }),
      { kind: 'tri', x: tx0, y: cy, size: GRID * 4, dir, fill: 'ink' },
      tx(x + GRID * 6, cy, `少し${word}`, { font: 'labelBold', color: 'ink', align: 'left' }),
    ];
  }
  if (hint.band === 'far') {
    return [
      rc([x, y], [w, h], { fill: 'paper', stroke: 'ink2', line: 'thin' }),
      { kind: 'tri', x: tx0 - GRID, y: cy - (up ? GRID : -GRID) * 0.5, size: GRID * 3, dir, fill: 'ink2' },
      { kind: 'tri', x: tx0 + GRID, y: cy + (up ? GRID : -GRID) * 0.5, size: GRID * 3, dir, fill: 'mute' },
      tx(x + GRID * 8, cy, word, { font: 'label', color: 'ink2', align: 'left' }),
    ];
  }
  return [
    { kind: 'rect', x, y, w, h, stroke: 'mute', line: 'thin', alpha: 'half' },
    tx(x + w / 2, cy, '対象なし', { font: 'label', color: 'mute', align: 'center' }),
  ];
}

/** プレイ中の操作域（390×211px）の描画リストを返す @param {HudModel} m @returns {DrawItem[]} */
export function hudLayout(m) {
  const infoL = HUD_COLUMNS.info.x;
  const infoR = infoL + HUD_COLUMNS.info.w - GAP.s;
  return [
    rc([0, Y0], [SCREEN.width, HUD_ZONE.height], { fill: 'plate' }),
    ln([0, Y0], [SCREEN.width, Y0], 'ink2', { line: 'thin' }),
    ...buildInfoHeader(m, infoL, infoR),
    ...buildInfoBody(m, infoL, infoR),
    ...buildBoostMark(m.boosted, infoL),
    ...buildFootColumn(m.footOffset),
    ...buildRingColumn(m.focus, m.footOffset),
    ...buildHintTag(m.hint),
    ln([MARGIN, HINT_Y], [SCREEN.width - MARGIN, HINT_Y], 'mute', { line: 'thin' }),
    tx(SCREEN.width / 2, HINT_Y + GAP.m, 'なぞる＝足 ／ リング＝ピント', {
      font: 'label',
      color: 'ink2',
      align: 'center',
      alpha: 'half',
    }),
  ];
}
