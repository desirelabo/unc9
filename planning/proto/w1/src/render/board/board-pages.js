// 掲示板の画面：場面ごとに、駅と電車の案内の言い回しで点の盤へ書く。1 段目・2 段目は 16 点の字、その下に残り回数・点数・宝石。
import { GEM_BIG, GEM_FAKE, GEM_OFF, GEM_ON, SHOE_OFF, SHOE_ON, TINY_DIGITS, TRAIN } from './dot-art.js';
import { createGrid, fill, put, say, sprite, tag, ticker, wrap } from './dot-grid.js';

/** @typedef {import('./dot-grid.js').Grid} Grid */
/** @typedef {import('./board-scene.js').BoardScene} BoardScene */
/** @typedef {import('./board-scene.js').BoardInfo} BoardInfo */

/** 盤の大きさ [点] と、2 段目・下の段の高さ */
export const BOARD_SIZE = Object.freeze({ cols: 126, rows: 47 });
const [W, MID] = [BOARD_SIZE.cols, BOARD_SIZE.cols / 2];
const ROW = Object.freeze({ second: 19, rule: 36, status: 38 });
/** 印を並べる上限（超えたら印 1 つと数字にする） */
const ICONS = Object.freeze({ shoes: 5, gems: 3 });

/** 結果の見出しを止めておく秒 */
const HELD = 2.2;

const NEWS = [
  'この電車は 犯人ゆき です。',
  '足元の落とし物に ご注意ください。',
  '靴底の欠けた人を 見かけましたら 駅係員まで お知らせください。',
  'Please watch your step.',
  '本日も ご利用 ありがとうございます。',
].join('　　');

const center = /** @type {const} */ ({ align: 'center' });
const right = /** @type {const} */ ({ align: 'right' });
/** sec 秒ごとに切り替わる（true から始まる） @param {number} time @param {number} sec */
const alternate = (time, sec) => Math.floor(time / sec) % 2 === 0;
/** 電車が左から右へ走る位置 @param {number} age */
const trainX = (age) => -34 + age * 66;

/** 小さな数字（中心 x） @param {Grid} g @param {string} text @param {number} cx */
function tinyNumber(g, text, cx) {
  const x0 = cx - Math.round(text.length * 2.5);
  [...text].forEach((ch, n) => {
    [...(TINY_DIGITS[Number(ch)] ?? '')].forEach((bit, k) => {
      const row = Math.floor(k / 3);
      if (bit === '1') fill(g, [x0 + n * 5 + (k % 3), ROW.status + row * 2, 1, row < 4 ? 2 : 1]);
    });
  });
}

/** 下の段：踏める残り・点数・拾った本物 @param {Grid} g @param {BoardInfo} i */
function status(g, i) {
  for (let x = 0; x < W; x += 2) put(g, x, ROW.rule);
  if (i.stepLimit <= ICONS.shoes) {
    for (let n = 0; n < i.stepLimit; n++)
      sprite(g, n < i.stepsLeft ? SHOE_ON : SHOE_OFF, 1 + n * 9, ROW.status);
  } else {
    sprite(g, SHOE_ON, 1, ROW.status);
    tinyNumber(g, String(i.stepsLeft), 17);
  }
  tinyNumber(g, String(Math.round(i.points)), 70);
  if (i.itemGoal <= ICONS.gems) {
    for (let n = 0; n < i.itemGoal; n++)
      sprite(g, n < i.items ? GEM_ON : GEM_OFF, W - 11 * (i.itemGoal - n), ROW.status + 1);
  } else {
    sprite(g, GEM_ON, W - 11, ROW.status + 1);
    tinyNumber(g, String(i.items), W - 20);
  }
}

/** 歩いている間：種別・残り秒・行き先と、流れる案内 @param {Grid} g @param {BoardScene} s */
function departure(g, s) {
  const x = tag(g, s.express ? '急行' : '普通');
  say(g, `${s.sec}秒`, [x, 0]);
  say(g, alternate(s.age, 4) ? '犯人行' : 'For ？', [W - 1, 0], right);
  const text = s.kind === 'stop' ? 'ただいま 時間調整を 行っています' : NEWS;
  ticker(g, text, ROW.second, { time: s.age });
}

/** 路線図：丸い駅が並び、指名の駅へ近づく @param {Grid} g @param {number} progress 0〜1 @param {boolean} mark 今の位置の印を出すか */
function routeMap(g, progress, mark) {
  const [stops, x0, gap, y] = [6, 5, 23, 27];
  const here = progress * (stops - 1);
  fill(g, [x0, y - 1, gap * (stops - 1), 2]);
  for (let n = 0; n < stops; n++) {
    for (let k = 0; k < 81; k++) {
      const [a, b] = [(k % 9) - 4, Math.floor(k / 9) - 4];
      const d = a * a + b * b;
      if (d <= 20) put(g, x0 + n * gap + a, y + b, n <= here || d > 9 ? 1 : 0);
    }
  }
  for (let a = 0; mark && a < 4; a++) fill(g, [Math.round(x0 + here * gap) - 3 + a, 18 + a, 7 - a * 2, 1]);
}

/** 電車のドアの上：次は・まもなく・終点と、路線図 @param {Grid} g @param {BoardScene} s */
function carriage(g, s) {
  const first = alternate(s.age, 3);
  if (s.kind === 'aim') {
    say(g, first ? '終点' : '人をタップ', [0, 0]);
    say(g, first ? '犯人は誰？' : `${s.sec}秒`, [W - 1, 0], right);
  } else if (s.kind === 'near') {
    say(g, first ? 'まもなく' : 'Soon', [0, 0]);
    say(g, first ? '指名' : 'Shimei', [W - 1, 0], right);
  } else {
    say(g, first ? '次は' : 'Next', [0, 0]);
    say(g, first ? '指名' : 'Shimei', [50, 0]);
    say(g, String(s.sec), [W - 1, 0], right);
  }
  routeMap(g, s.kind === 'aim' ? 1 : s.progress, alternate(s.age, 0.5));
}

/** ドアが左右から閉まり、閉まりきると判定 @param {Grid} g @param {BoardScene} s */
function closingDoors(g, s) {
  say(g, 'ドア閉まります', [MID, 0], center);
  const w = Math.round(Math.min(1, s.age / 5) * 52);
  for (const x of [0, W - w]) fill(g, [x, ROW.second, w, 16]);
  if (w > 8) for (const x of [w - 4, W - w + 3]) fill(g, [x, ROW.second + 3, 1, 10], 0);
  say(g, String(s.count), [MID, ROW.second], center);
}

/** 2 段の知らせ @param {Grid} g @param {string} a @param {string} b */
function notice(g, a, b) {
  say(g, a, [MID, 0], center);
  say(g, b, [MID, ROW.second - 1], center);
}

/** 場面ごとの書き方 @type {Readonly<Record<import('./board-scene.js').BoardKind, (g: Grid, s: BoardScene) => void>>} */
const PAGES = Object.freeze({
  count(g, s) {
    say(g, '発車', [tag(g, `${s.round}番線`), 0]);
    say(g, String(s.count), [92, 1], { zoom: 2 });
    ticker(g, '駆け込み乗車は おやめください', ROW.second, { time: s.age, x1: 86 });
  },
  go(g, s) {
    say(g, '発車します', [MID, 1], center);
    sprite(g, TRAIN, -40 + s.age * 320, 23);
  },
  judge: (g) => notice(g, 'ただいま', '確認しています'),
  lock: closingDoors,
  open: (g, s) =>
    alternate(s.age, 0.75) ? notice(g, '犯人が', 'まいります') : notice(g, 'ご注意', 'ください'),
  step(g, s) {
    tag(g, '遅延');
    say(g, `あと${s.stepsLeft}回`, [W - 1, 0], right);
    if (s.age < 1.2) say(g, 'ベチャッ', [MID, ROW.second], center);
    else say(g, '靴の汚れで 遅れ', [MID, ROW.second], center);
  },
  gem(g, s) {
    tag(g, 'お忘れ物');
    say(g, `+${s.picked}`, [W - 1, 0], right);
    sprite(g, GEM_BIG, 4, ROW.second + 3);
    say(g, '本物でした', [(W + 22) / 2, ROW.second], center);
  },
  boost(g) {
    tag(g, '急行');
    say(g, '×1.5', [W - 1, 0], right);
    say(g, '急行に変更', [MID, ROW.second], center);
  },
  confirm(g, s) {
    tag(g, '確認');
    say(g, `${s.sec}秒`, [W - 1, 0], right);
    say(g, 'この人ですか？', [MID, ROW.second], center);
  },
  aim: carriage,
  near: carriage,
  route: carriage,
  stop: departure,
  walk: departure,
});

/** 場面の画面 @param {BoardScene} scene @returns {Grid} */
export function boardPage(scene) {
  const g = createGrid(BOARD_SIZE.cols, BOARD_SIZE.rows, scene.age);
  PAGES[scene.kind](g, scene);
  status(g, scene);
  return g;
}

/** 踏みすぎたときの、見分け方の案内。偽物と本物を 1 枚ずつ、止めて交互に出す。手がかりは床の絵（item-tells.js）と合わせる @param {Grid} g @param {number} time */
function fakeGuide(g, time) {
  const fake = alternate(time, 2.6);
  tag(g, 'お忘れ物');
  say(g, fake ? '偽物は' : '本物は', [W - 1, 0], right);
  sprite(g, fake ? GEM_FAKE : GEM_BIG, 8, ROW.second + (fake ? 1 : 3));
  say(g, fake ? '湯気とハエ' : '湯気なし', [(W + 26) / 2, ROW.second], center);
}

/** 結果の画面 @param {BoardInfo} info @param {import('../../core/types.js').WorldState['score']['reason']} reason @param {number} age 結果が出てからの秒 @returns {Grid} */
export function endingPage(info, reason, age) {
  const g = createGrid(BOARD_SIZE.cols, BOARD_SIZE.rows, age);
  const held = age < HELD; // はじめは止めて見せ、そのあと案内に替える
  const time = age - HELD;
  if (reason === 'stepped') {
    if (held) {
      tag(g, '運転見合わせ');
      say(g, '踏みすぎました', [MID, ROW.second], center);
    } else fakeGuide(g, time);
  } else {
    const caught = reason === 'spotted';
    tag(g, caught ? '到着' : '発車済');
    say(g, '犯人', [W - 1, 0], right);
    if (held) say(g, caught ? '見抜いた' : '逃げられた', [MID, ROW.second], center);
    else if (caught)
      ticker(g, 'ご利用 ありがとうございました。 お出口は 次の面 です。', ROW.second, { time });
    else missedTrain(g, time);
  }
  status(g, info);
  return g;
}

/** 逃げられた：電車が通り過ぎ、次の電車の案内 @param {Grid} g @param {number} time */
function missedTrain(g, time) {
  const t = wrap(time, 11);
  if (t < 2.6) sprite(g, TRAIN, trainX(t), ROW.second + 3);
  else ticker(g, '次の電車を お待ちください。', ROW.second, { time: t - 2.6 });
}
