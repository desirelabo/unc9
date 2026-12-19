// 掲示板の画面：場面ごとに、案内板の書式で点の盤へ書く。文言は board-copy.js の表から引く。1 段目・2 段目は 16 点の字、その下に残り回数・点数・宝石。
import { GEM_BIG, GEM_FAKE, GEM_OFF, GEM_ON, SHOE_OFF, SHOE_ON, TINY_DIGITS, TRAIN } from './dot-art.js';
import { copy } from './board-copy.js';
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

const center = /** @type {const} */ ({ align: 'center' });
const right = /** @type {const} */ ({ align: 'right' });
/** sec 秒ごとに切り替わる（true から始まる） @param {number} time @param {number} sec */
const alternate = (time, sec) => Math.floor(time / sec) % 2 === 0;
/** 絵が左から右へ通り過ぎる位置 @param {number} age */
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
  const x = tag(g, copy(s.express ? 'walk.tagFast' : 'walk.tag'));
  say(g, copy('time.sec', s), [x, 0]);
  say(g, copy(alternate(s.age, 4) ? 'walk.right' : 'walk.rightEn'), [W - 1, 0], right);
  const text =
    s.kind === 'stop' ? copy('stop.news') : copy('walk.news', { goal: s.itemGoal, limit: s.stepLimit });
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

/** 指名の時間と、その前の路線図 @param {Grid} g @param {BoardScene} s */
function carriage(g, s) {
  const first = alternate(s.age, 3);
  if (s.kind === 'aim') {
    say(g, copy(first ? 'aim.who' : 'aim.tap'), [0, 0]);
    say(g, copy('time.sec', s), [W - 1, 0], right);
  } else if (s.kind === 'near') {
    say(g, copy(first ? 'near.left' : 'near.leftEn'), [0, 0]);
    say(g, copy(first ? 'near.right' : 'near.rightEn'), [W - 1, 0], right);
  } else {
    say(g, copy(first ? 'route.left' : 'route.leftEn'), [0, 0]);
    say(g, copy('route.sec', s), [W - 1, 0], right);
  }
  routeMap(g, s.kind === 'aim' ? 1 : s.progress, alternate(s.age, 0.5));
}

/** 左右から幕が閉じ、閉じきると判定 @param {Grid} g @param {BoardScene} s */
function closingDoors(g, s) {
  say(g, copy('lock.title'), [MID, 0], center);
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
    say(g, copy('count.label'), [tag(g, copy('count.tag', s)), 0]);
    say(g, String(s.count), [92, 1], { zoom: 2 });
    ticker(g, copy('count.news'), ROW.second, { time: s.age, x1: 86 });
  },
  go(g, s) {
    say(g, copy('go.shout'), [MID, 1], center);
    sprite(g, TRAIN, -40 + s.age * 320, 23);
  },
  judge: (g) => notice(g, copy('judge.line1'), copy('judge.line2')),
  lock: closingDoors,
  open: (g, s) =>
    alternate(s.age, 0.75)
      ? notice(g, copy('open.a1'), copy('open.a2'))
      : notice(g, copy('open.b1'), copy('open.b2')),
  step(g, s) {
    tag(g, copy('step.tag'));
    if (s.age < 1.2) say(g, copy('step.splat'), [MID, ROW.second], center);
    else if (alternate(s.age - 1.2, 1.4)) say(g, copy('step.slow'), [MID, ROW.second], center);
    else say(g, copy('step.limit', { n: s.stepsLeft }), [MID, ROW.second], center);
  },
  gem(g, s) {
    tag(g, copy('gem.tag'));
    say(g, copy('gem.points', { points: s.picked }), [W - 1, 0], right);
    sprite(g, GEM_BIG, 4, ROW.second + 3);
    say(g, copy('gem.found'), [(W + 22) / 2, ROW.second], center);
  },
  boost(g) {
    tag(g, copy('boost.tag'));
    say(g, copy('boost.mult'), [W - 1, 0], right);
    say(g, copy('boost.text'), [MID, ROW.second], center);
  },
  confirm(g, s) {
    tag(g, copy('confirm.tag'));
    say(g, copy('time.sec', s), [W - 1, 0], right);
    say(g, copy('confirm.ask'), [MID, ROW.second], center);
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
  tag(g, copy('guide.tag'));
  say(g, copy(fake ? 'guide.fakeHead' : 'guide.realHead'), [W - 1, 0], right);
  sprite(g, fake ? GEM_FAKE : GEM_BIG, 8, ROW.second + (fake ? 1 : 3));
  say(g, copy(fake ? 'guide.fake' : 'guide.real'), [(W + 26) / 2, ROW.second], center);
}

/** 結果の画面 @param {BoardInfo} info @param {import('../../core/types.js').WorldState['score']['reason']} reason @param {number} age 結果が出てからの秒 @returns {Grid} */
export function endingPage(info, reason, age) {
  const g = createGrid(BOARD_SIZE.cols, BOARD_SIZE.rows, age);
  const held = age < HELD; // はじめは止めて見せ、そのあと案内に替える
  const time = age - HELD;
  if (reason === 'stepped') {
    if (held) {
      tag(g, copy('stepped.tag'));
      say(g, copy('stepped.held'), [MID, ROW.second], center);
    } else fakeGuide(g, time);
  } else {
    const caught = reason === 'spotted';
    tag(g, copy(caught ? 'caught.tag' : 'missed.tag'));
    say(g, copy('end.right'), [W - 1, 0], right);
    if (held) say(g, copy(caught ? 'caught.held' : 'missed.held'), [MID, ROW.second], center);
    else if (caught) ticker(g, copy('caught.news'), ROW.second, { time });
    else missedTrain(g, time);
  }
  status(g, info);
  return g;
}

/** 逃げられた：絵が通り過ぎ、そのあと案内を流す @param {Grid} g @param {number} time */
function missedTrain(g, time) {
  const t = wrap(time, 11);
  if (t < 2.6) sprite(g, TRAIN, trainX(t), ROW.second + 3);
  else ticker(g, copy('missed.news'), ROW.second, { time: t - 2.6 });
}
