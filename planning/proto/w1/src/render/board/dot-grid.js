// 点の盤（点灯・消灯だけの小さな画面）と、そこに置く字・絵。描画先（Canvas）には触れない。
import { reduceMotion } from '../shared/motion-pref.js';
import { GLYPH_H, dotsOf } from './dot-text.js';

/** 流れる字の速さ [点/s] と、動きを減らす設定で 1 枚ずつ替える間隔 [s] */
const TICKER = Object.freeze({ speed: 34, page: 2.4, glyph: 16 });
/** 枠に収まらない行を動かすとき：初めと終わりに止める秒と、動く速さ [点/s] */
const FLOW = Object.freeze({ hold: 1.6, speed: 24 });

/** @typedef {{ cols: number, rows: number, cells: Uint8Array, time: number, tagEnd: number }} Grid time は動かす行の時計 [s]、tagEnd は札の右端（札のない段は 0） */
/** @typedef {{ align?: 'left' | 'center' | 'right', zoom?: number, x0?: number, x1?: number, lit?: 0 | 1 }} SayOption x0・x1 は字を出す範囲 [点]。lit 0 は光った地から字を抜く */

/** @param {number} a @param {number} n */
export const wrap = (a, n) => ((a % n) + n) % n;

/** @param {number} cols @param {number} rows @param {number} [time] @returns {Grid} */
export const createGrid = (cols, rows, time = 0) => ({
  cols,
  rows,
  cells: new Uint8Array(cols * rows),
  time,
  tagEnd: 0,
});

/** 1 点を変える（外は無視） @param {Grid} g @param {number} x @param {number} y @param {0 | 1} [lit] */
export function put(g, x, y, lit = 1) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  if (i >= 0 && j >= 0 && i < g.cols && j < g.rows) g.cells[j * g.cols + i] = lit;
}

/** 四角 @param {Grid} g @param {[number, number, number, number]} r x・y・w・h @param {0 | 1} [lit] */
export function fill(g, [x, y, w, h], lit = 1) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, lit);
}

/** ドット絵 @param {Grid} g @param {readonly string[]} art @param {number} x @param {number} y */
export function sprite(g, art, x, y) {
  art.forEach((line, j) => {
    for (let i = 0; i < line.length; i++) if (line[i] === '#') put(g, x + i, y + j);
  });
}

/** 字の左端 @param {number} x @param {number} w @param {SayOption['align']} align */
const leftOf = (x, w, align) => Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);

/** 字を決まった位置へ置く（枠に合わせない。範囲 x0〜x1 の外は描かない） @param {Grid} g @param {string} text @param {[number, number]} at @param {SayOption} [o] */
function draw(g, text, [x, y], o = {}) {
  const { align, zoom, x0, x1, lit } = { ...{ align: undefined, zoom: 1, x0: 0, x1: g.cols, lit: 1 }, ...o };
  const { w, pts } = dotsOf(text);
  const left = leftOf(x, w * zoom, align);
  for (const [a, b] of pts) {
    for (let k = 0; k < zoom * zoom; k++) {
      const px = left + a * zoom + (k % zoom);
      if (px >= x0 && px < x1) put(g, px, y + b * zoom + Math.floor(k / zoom), /** @type {0 | 1} */ (lit));
    }
  }
}

/** 動かす行の、左へずらす量 [点]。止めて見せて、端まで動かし、止める（動きを減らす設定では入るだけを 1 枚ずつ） @param {number} time @param {number} view 見える幅 @param {number} rest はみ出す長さ */
function shiftOf(time, view, rest) {
  if (!reduceMotion()) {
    const t = wrap(time, FLOW.hold * 2 + rest / FLOW.speed);
    return Math.round(Math.min(rest, Math.max(0, (t - FLOW.hold) * FLOW.speed)));
  }
  const page = Math.max(1, Math.floor(view / TICKER.glyph) * TICKER.glyph);
  return Math.min(rest, Math.floor(wrap(time / TICKER.page, Math.ceil(rest / page) + 1)) * page);
}

/** 枠からはみ出す行を、動かして全部見せる @param {Grid} g @param {string} text @param {number} y @param {{ x0: number, x1: number, zoom: number, lit: 0 | 1 }} o */
function flow(g, text, y, { x0, x1, zoom, lit }) {
  const [view, ink] = [x1 - x0, (dotsOf(text).w - 1) * zoom];
  draw(g, text, [x0 - shiftOf(g.time, view, ink - view), y], { zoom, x0, x1, lit });
}

/** 字を置ける左端：左寄せは置いた位置から、中央・右は（同じ段の）札の右から @param {Grid} g @param {SayOption} o @param {[number, number]} at */
function windowStart(g, o, [x, y]) {
  const left = o.align === undefined || o.align === 'left';
  return Math.max(o.x0 ?? 0, left ? x : y < GLYPH_H ? g.tagEnd : 0);
}

/**
 * 字を置く。置く範囲（札の右・x0〜x1）に収まらない行は、縮めず flow で動かして全部見せる。
 * @param {Grid} g @param {string} text @param {[number, number]} at @param {SayOption} [o]
 */
export function say(g, text, at, o = {}) {
  const { align, zoom = 1, x1 = g.cols, lit = 1 } = o;
  const x0 = windowStart(g, o, at);
  const ink = (dotsOf(text).w - 1) * zoom;
  const left = leftOf(at[0], ink + zoom, align);
  if (left >= x0 && left + ink <= x1) return draw(g, text, at, o);
  flow(g, text, at[1], { x0, x1, zoom, lit });
}

/** 種別の札：光った地に字を抜く @param {Grid} g @param {string} text @returns {number} 札の右の、次の字を置ける位置 */
export function tag(g, text) {
  const w = dotsOf(text).w + 2;
  fill(g, [0, 0, w, GLYPH_H - 1]);
  draw(g, text, [1, 0], { lit: 0 });
  g.tagEnd = w + 2;
  return w + 2;
}

/**
 * 右から左へ流れる字。動きを減らす設定では流さず、入るだけの字を 1 枚ずつ出す。
 * @param {Grid} g @param {string} text @param {number} y @param {{ time: number, x1?: number }} o
 */
export function ticker(g, text, y, { time, x1 = g.cols }) {
  const { w } = dotsOf(text);
  if (reduceMotion()) {
    const page = Math.floor(x1 / TICKER.glyph) * TICKER.glyph;
    const n = Math.floor(wrap(time / TICKER.page, Math.ceil(w / page)));
    draw(g, text, [-n * page, y], { x1: Math.min(x1, page) });
    return;
  }
  draw(g, text, [x1 - wrap(time * TICKER.speed, w + x1), y], { x1 });
}
