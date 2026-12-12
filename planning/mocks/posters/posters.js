// 壁ポスターの見本の中身（白黒。案 A〜D）。描画だけ。状態は持たない。
// 紙の座標は W×H（縦 2:3。実寸 1.2m × 1.8m に当たる）。上が 2.4m、下が 0.6m の高さ。
// 文字は実在の駅名・企業・作品を使わず、架空の言い回しだけにする。
import { starPoints } from '/game/src/render/wall-signs.js';

export const FONT = '"WenQuanYi Zen Hei", "Noto Sans CJK JP", "Hiragino Sans", sans-serif';

/** 左上から折り返して描く（日本語は 1 字ずつ折る）。描いた後の y を返す */
function wrapText(ctx, text, x, y, maxW, size, lh = 1.3) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textBaseline = 'top';
  let line = '';
  let yy = y;
  for (const ch of text) {
    const t = line + ch;
    if (line && ctx.measureText(t).width > maxW) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += size * lh;
    } else {
      line = t;
    }
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + size * lh;
}

/** 案 A：意味ありげで意味のない標語（活字だけ。見出しを一番大きく） */
function drawA(ctx, W, H) {
  ctx.fillStyle = '#ececec';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111';
  const lines = [
    'ふたつめの角を、ななめに',
    'しずかな手のひらに、数字はひとつ',
    'とおくの階段は、あとで',
    '正しく見ることは、ゆっくり',
    'かさなる影は、よけてください',
  ];
  let y = 40;
  lines.forEach((t, i) => {
    const size = i === 0 ? 76 : 46;
    y = wrapText(ctx, t, 40, y, W - 80, size, 1.25) + 16;
    ctx.fillRect(40, y, W - 80, 3);
    y += 22;
  });
  if (y > H) console.warn('A: overflow', y);
}

/** 案 B：遊びをずらした注意書き（見出し「注意」だけ遠くから読める） */
function drawB(ctx, W, H) {
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, W, 210);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = `150px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('注意', W / 2, 108);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111';
  const notes = [
    '床のものは、拾う前にもう一度見てください。',
    '似ているものにご注意ください。本物にもご注意ください。',
    'ピントは合わせすぎないでください。',
    '跡をたどる方は、一列にお並びください。',
    'ゆれる人は落ち着いてください。ゆれない人も落ち着いてください。',
  ];
  let y = 250;
  notes.forEach((t, i) => {
    y = wrapText(ctx, `${'一二三四五'[i]}．${t}`, 40, y, W - 80, 26, 1.4) + 14;
  });
  if (y > H) console.warn('B: overflow', y);
}

/** 案 C：読めそうで読めない文字（実在しない字形。仮名の一部を反転・傾けて作る） */
const GLYPH_ROWS = ['ぬ゛ゐ゜ふ', 'ゑひゆ・む', 'ほ゛ーゐ', 'ピヌ゙ゑ', 'ゆ・ゑ゛ゐ'];
function drawC(ctx, W, H) {
  ctx.fillStyle = '#e9e9e9';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111';
  ctx.textBaseline = 'middle';
  GLYPH_ROWS.forEach((row, r) => {
    const cy = 110 + r * 170;
    let x = 44;
    [...row].forEach((ch, k) => {
      ctx.font = `96px ${FONT}`;
      const w = ctx.measureText(ch).width;
      ctx.save();
      if (k % 3 === 1) {
        ctx.translate(x + w / 2, cy);
        ctx.scale(-1, 1);
        ctx.fillText(ch, -w / 2, 0);
      } else {
        ctx.translate(x + w / 2, cy);
        ctx.rotate(((k + r) % 2 ? 1 : -1) * 0.07);
        ctx.fillText(ch, -w / 2, 0);
      }
      ctx.restore();
      x += w * 0.95;
    });
    ctx.fillRect(40, cy + 80, W - 80, 2);
  });
}

/** 案 D の「近くで見える層」：細い星形の線（ピントが合うと見え、ぼけると消える） */
function drawDFine(ctx, W, H) {
  const pts = starPoints(7, 3, { x: W / 2, y: H / 2 - 40 }, 260);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = 'rgba(17,17,17,0.9)';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = 'rgba(17,17,17,0.9)';
  ctx.font = `22px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText('ピントを あわせると ほしが みえます', 40, H - 90);
}

/** 案 D の「遠くから見える層」：大きな目の形（ぼけても残る） */
function drawDCoarse(ctx, W, H) {
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#8c8c8c';
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2 - 40, 230, 130, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4d4d4d';
  ctx.beginPath();
  ctx.arc(W / 2, H / 2 - 40, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.arc(W / 2 + 30, H / 2 - 75, 22, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 案の定義。layers は下から順に描く層。blur は層のぼかし方：
 * 'game' = 今の焦点とのずれで game の強さ（blurStrength 5）、'poster' = ポスター専用の強さ（14）、null = ぼかさない。
 */
export const CONCEPTS = {
  A: { name: '意味ありげな無意味標語', layers: [{ draw: drawA, blur: 'game' }], paper: true },
  B: { name: '遊びをずらした注意書き', layers: [{ draw: drawB, blur: 'game' }], paper: true },
  C: { name: '読めそうで読めない文字', layers: [{ draw: drawC, blur: 'game' }], paper: true },
  D: {
    name: 'ピントで変わる絵',
    layers: [
      { draw: drawDCoarse, blur: null },
      { draw: drawDFine, blur: 'poster' },
    ],
    paper: false,
  },
};

/**
 * 層を、ぼかし量（blurPx、層ごとの配列。紙の座標の px）つきで ctx に重ねる。
 * 層は一度 tmp に描いてから ctx.filter でぼかして重ねる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} id  CONCEPTS のキー
 * @param {number} W
 * @param {number} H
 * @param {number[]} blurPx
 * @param {number} ox  横のずらし（複数の紙を並べるとき）
 */
export function composeTo(ctx, id, W, H, blurPx, ox = 0) {
  const concept = CONCEPTS[id];
  concept.layers.forEach((layer, i) => {
    const tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = H;
    const tctx = tmp.getContext('2d');
    layer.draw(tctx, W, H);
    ctx.save();
    ctx.filter = blurPx[i] > 0.05 ? `blur(${blurPx[i].toFixed(2)}px)` : 'none';
    ctx.drawImage(tmp, ox, 0);
    ctx.restore();
  });
}

/** 紙の枠（flat 表示用） */
export function frame(ctx, W, H, ox = 0) {
  ctx.strokeStyle = '#444';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox + 1, 1, W - 2, H - 2);
}
