// ホームと通路の右の壁に貼るポスター（わけのわからない内容）。描画だけ。状態は読むだけ。
// 種類は 2 つ：案 C（読めそうで読めない文字。仮名の反転・傾き・濁点を足した実在しない字形）と案 A（無意味な標語）。
// 紙の絵は種類と字形ごとに一度だけ offscreen canvas に描いて作り置き、毎フレームは縦の細い列ごとに drawImage で貼る。
// 項目の形は wall-signs.js と同じ { dz, draw }。描く順番は scene.js が決める。
import { PERSON_BODY } from '../../core/constants.js';
import { toCamera, wallsAt, zoneAt } from '../../core/course.js';
import { project } from '../../core/perspective.js';

/** 紙の大きさ [m]（横 0.9・縦 1.3）と床からの高さの範囲 [m] */
const PAPER = Object.freeze({ width: 0.9, low: 1.2, high: 2.5 });
/** 2 枚ずつ 15m おき（中心は s ≡ 3・11 mod 15。星の板 s ≡ 7 と重ならない）。目の前の範囲 [m] */
const SPACING = 15,
  PHASES = [3, 11],
  NEAR = 2,
  FAR = 30;
/** 紙の絵の大きさ [px]、貼るときの縦の列の数 */
const TEX = { w: 300, h: 450 },
  COLUMNS = 32;
/** 白黒の色と字体 */
const PAPER_COLOR = '#e8e8e8',
  INK = '#111';
const FONT = '"Noto Sans CJK JP", "Hiragino Sans", sans-serif';
/** 人の背丈 1.7m の縮尺、字の傾き（±15°）と字の詰め */
const PERSON_HEIGHT_M = 1.7,
  TILT = Math.PI / 12,
  ADVANCE = 0.95;
/** 描く順番の余裕：壁の帯の最大幅 [m] と、帯より奥に置くための +dz */
const BAND_MAX = 0.5,
  ORDER_MARGIN = 0.01;

/** 案 C の字形の行（1 枚 4 行、1 行 4〜5 字）。実在しない字の並び */
const C_GLYPHS = [
  ['ぬ゛ゐ゜ふ', 'ゑひゆ・む', 'ほ゛ーゐ', 'ピヌ゙ゑ'],
  ['ゆ・ゑ゛ゐ', 'むふ゜ぬ', 'ゐ・ひ゛ほ', 'ヌゑ゜ゆ'],
  ['ふ゛ひ・ぬ', 'ゐむ゜ゑ', 'ほーゆ゛', 'ゑ・ヌふ'],
];

/** 案 A の標語（意味ありげで意味のない言い回し。1 枚に 1 つ大きく置く） */
const A_SLOGANS = [
  'ふたつめの角を、ななめに',
  'しずかな手のひらに、数字はひとつ',
  'とおくの階段は、あとで',
  '正しく見ることは、ゆっくり',
  'かさなる影は、よけてください',
];

/** 作り置きの紙（キーは種類と字形の番号。同じキーは一度だけ描く） */
const papers = new Map();

/** seed と通し番号から決まる整数（乱数ではない。同じ入力は同じ出力） @param {number} seed @param {number} index @returns {number} */
function hashOf(seed, index) {
  let h = Math.imul(Math.floor(seed) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

/** ポスターの種類（seed と通し番号で決まる。およそ 2:1 で C が多い） @param {number} seed @param {number} index @returns {'C' | 'A'} */
export function posterKindAt(seed, index) {
  return hashOf(seed, index) % 3 === 0 ? 'A' : 'C';
}

/** 字形の番号（種類ごとに数が違う） @param {number} seed @param {number} index @param {'C' | 'A'} kind @returns {number} */
function variantAt(seed, index, kind) {
  const count = kind === 'A' ? A_SLOGANS.length : C_GLYPHS.length;
  return (hashOf(seed, index) >>> 8) % count;
}

/** 種類と字形の紙の絵を取り出す。初めての組み合わせだけ描いて覚える（makeCanvas は既定で offscreen） @param {'C' | 'A'} kind @param {number} variant @param {() => HTMLCanvasElement} [makeCanvas] @returns {HTMLCanvasElement} */
export function paperFor(kind, variant, makeCanvas = () => document.createElement('canvas')) {
  const key = `${kind}${variant}`;
  if (!papers.has(key)) papers.set(key, drawPaper(makeCanvas(), kind, variant));
  return /** @type {HTMLCanvasElement} */ (papers.get(key));
}

/** 紙の絵を canvas に描く（紙の地と細い枠、その上に種類に応じた文字） @param {HTMLCanvasElement} canvas @param {'C' | 'A'} kind @param {number} variant @returns {HTMLCanvasElement} */
function drawPaper(canvas, kind, variant) {
  canvas.width = TEX.w;
  canvas.height = TEX.h;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.fillStyle = PAPER_COLOR;
  ctx.fillRect(0, 0, TEX.w, TEX.h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, TEX.w - 20, TEX.h - 20);
  if (kind === 'A') paintSlogan(ctx, A_SLOGANS[variant]);
  else paintGlyphs(ctx, C_GLYPHS[variant]);
  return canvas;
}

/** 案 C：字形の行を真ん中そろえで描く。字は反転するものと ±15° 傾くものを交互に混ぜる @param {CanvasRenderingContext2D} ctx @param {string[]} rows */
function paintGlyphs(ctx, rows) {
  ctx.fillStyle = INK;
  ctx.font = `52px ${FONT}`;
  ctx.textBaseline = 'middle';
  rows.forEach((row, r) => {
    const chars = [...row];
    const total = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width * ADVANCE, 0);
    let x = (TEX.w - total) / 2;
    chars.forEach((ch, k) => {
      const at = { x, cy: 80 + r * 95, flip: k % 3 === 1, tilt: (k + r) % 2 === 0 ? TILT : -TILT };
      x += paintGlyph(ctx, ch, at) * ADVANCE;
    });
  });
}

/** 字 1 つを反転するか傾けて描く。字の幅を返す @param {CanvasRenderingContext2D} ctx @param {string} ch @param {{ x: number, cy: number, flip: boolean, tilt: number }} at @returns {number} */
function paintGlyph(ctx, ch, at) {
  const w = ctx.measureText(ch).width;
  ctx.save();
  ctx.translate(at.x + w / 2, at.cy);
  if (at.flip) ctx.scale(-1, 1);
  else ctx.rotate(at.tilt);
  ctx.fillText(ch, -w / 2, 0);
  ctx.restore();
  return w;
}

/** 案 A：標語を大きく描く。幅を超えたら字ごとに折り、全体を真ん中そろえ @param {CanvasRenderingContext2D} ctx @param {string} text */
function paintSlogan(ctx, text) {
  ctx.fillStyle = INK;
  ctx.font = `36px ${FONT}`;
  ctx.textBaseline = 'top';
  const lines = [''];
  for (const ch of text) {
    const last = lines[lines.length - 1];
    if (last && ctx.measureText(last + ch).width > TEX.w - 70) lines.push(ch);
    else lines[lines.length - 1] = last + ch;
  }
  let y = (TEX.h - lines.length * 50) / 2;
  for (const line of lines) {
    ctx.fillText(line, 35, y);
    y += 50;
  }
}

/** 2 つの値の間を割合 u で結ぶ @param {number} a @param {number} b @param {number} u @returns {number} */
const lerp = (a, b, u) => a + (b - a) * u;

/** 右の壁の、弧長 s・床からの高さ h [m] の点を画面へ投影する（人の背丈の縮尺で上へずらす。手前すぎれば null） @param {{ course: import('../../core/types.js').Course, eye: { s: number, x: number }, x: number }} view @param {number} s @param {number} h @returns {{ sx: number, sy: number } | null} */
function pointOn(view, s, h) {
  const c = toCamera(view.course, view.eye, s, view.x);
  const p = project(c.x, c.dz);
  if (!p) return null;
  return { sx: p.sx, sy: p.sy - ((h * PERSON_BODY.height) / PERSON_HEIGHT_M) * p.scale };
}

/** 紙の四隅（左下・右下・右上・左上）。紙の左は奥（s + 半分）、右は手前（s − 半分）：壁の上で文字が読める向きで、列の幅は正になる @param {Parameters<typeof pointOn>[0]} view @param {number} s @returns {({ sx: number, sy: number } | null)[]} */
function cornersOf(view, s) {
  const half = PAPER.width / 2;
  const ends = [
    [half, PAPER.low],
    [-half, PAPER.low],
    [-half, PAPER.high],
    [half, PAPER.high],
  ];
  return ends.map(([ds, h]) => pointOn(view, s + ds, h));
}

/** 紙を縦の細い列に分けて透視に合わせて貼る（列ごとに drawImage。列は隣と 1px 重ねて継ぎ目を消す。高さは中央の値） @param {CanvasRenderingContext2D} ctx @param {{ sx: number, sy: number }[]} corners 左下・右下・右上・左上 @param {HTMLCanvasElement} paper */
function paintPoster(ctx, corners, paper) {
  const [bl, br, tr, tl] = corners;
  const columnAt = (/** @type {number} */ u) => ({
    x: (lerp(bl.sx, br.sx, u) + lerp(tl.sx, tr.sx, u)) / 2,
    top: lerp(tl.sy, tr.sy, u),
    bottom: lerp(bl.sy, br.sy, u),
  });
  // 列の数は画面の幅に合わせる（約 2px に 1 列。遠くの紙は少ない列で足りる）
  const cols = Math.min(COLUMNS, Math.max(2, Math.ceil(Math.abs(br.sx - bl.sx) / 2)));
  const sw = TEX.w / cols;
  for (let i = 0; i < cols; i++) {
    const a = columnAt(i / cols);
    const b = columnAt((i + 1) / cols);
    const mid = columnAt((i + 0.5) / cols);
    ctx.drawImage(paper, i * sw, 0, sw, TEX.h, a.x, mid.top, b.x - a.x + 1, mid.bottom - mid.top);
  }
}

/** 描く順番の dz：紙の左端から帯の最大幅だけ手前の壁の点の dz に余裕を足す（紙と重なる帯はこれより奥なので先に描かれる。wall-signs.js と同じ考え方） @param {Readonly<import('../../core/types.js').WorldState>} state @param {number} s @param {number} x @returns {number} */
function orderDzOf(state, s, x) {
  const eye = { s: state.player.z, x: state.player.x };
  return toCamera(state.course, eye, s - PAPER.width / 2 - BAND_MAX, x).dz + ORDER_MARGIN;
}

/** 1 枚分の項目。目の前の範囲外・紙の端がホームにかかる・手前すぎる点があれば null @param {Readonly<import('../../core/types.js').WorldState>} state @param {{ s: number, index: number }} site @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void } | null} */
function posterAt(state, site) {
  const eye = { s: state.player.z, x: state.player.x };
  const x = wallsAt(state.course, site.s).right;
  const dz = toCamera(state.course, eye, site.s, x).dz;
  const half = PAPER.width / 2;
  const sameZone = zoneAt(state.course, site.s - half) === zoneAt(state.course, site.s + half); // 両端が同じ区間（壁の位置が違うため）
  if (dz < NEAR || dz > FAR || !sameZone) return null;
  const corners = cornersOf({ course: state.course, eye, x }, site.s);
  if (corners.some((p) => p === null)) return null;
  const pts = /** @type {{ sx: number, sy: number }[]} */ (corners);
  const kind = posterKindAt(state.seed, site.index);
  const variant = variantAt(state.seed, site.index, kind);
  return { dz: orderDzOf(state, site.s, x), draw: (ctx) => paintPoster(ctx, pts, paperFor(kind, variant)) };
}

/** 紙を置く候補（s ≡ 3・11 mod 15）。通し番号は 15m ごとの区画に 2 枚ずつ（3 の位置が先） @param {number} eyeS @returns {{ s: number, index: number }[]} */
function sitesNear(eyeS) {
  /** @type {{ s: number, index: number }[]} */
  const sites = [];
  const kTo = Math.floor((eyeS + FAR) / SPACING) + 1;
  for (let k = Math.max(0, Math.floor((eyeS + NEAR) / SPACING)); k <= kTo; k++) {
    PHASES.forEach((phase, j) => sites.push({ s: phase + SPACING * k, index: 2 * k + j }));
  }
  return sites;
}

/** 右の壁に貼るポスターの項目（目の前 2〜30m。ホームと通路の両方）。draw(ctx) で描く @param {Readonly<import('../../core/types.js').WorldState>} state @returns {{ dz: number, draw: (ctx: CanvasRenderingContext2D) => void }[]} */
export function posterItems(state) {
  const items = [];
  for (const site of sitesNear(state.player.z)) {
    const item = posterAt(state, site);
    if (item) items.push(item);
  }
  return items;
}
