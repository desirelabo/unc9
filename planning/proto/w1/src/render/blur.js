// ぼかしの代わり。iPhone の Safari は ctx.filter を受け付けるのに、実際にはぼかさない（読み戻しは blur(...) のまま）。
// そこで起動時に「描いて、隣の画素が変わるか」で確かめ、効かない端末では shadowBlur で同じ見た目に寄せる。
// shadowBlur は Safari で昔から効く。絵を画面の外に描き、影だけを取り込む（形はこれで決める）。
// 影は 1 色で、そのままだと明暗が消えてベタ塗りになるので、色の濃淡は縮小→拡大でぼかした絵から重ねる。

/** @type {boolean | null} */
let works = null;

/**
 * 検出を上書きする（テストと、`?blur=shadow` での強制用）。null で検出し直す。
 * @param {boolean | null} value
 */
export function setCanvasFilterSupport(value) {
  works = value;
}

/**
 * 32×32 の画素のうち、中央の四角（12〜19）の外にある透明度の合計
 * @param {Uint8ClampedArray} data
 */
function outsideAlpha(data) {
  let outside = 0;
  for (let i = 0; i < 32 * 32; i++) {
    const x = i % 32;
    const y = Math.floor(i / 32);
    if (x < 12 || x >= 20 || y < 12 || y >= 20) outside += data[i * 4 + 3];
  }
  return outside;
}

/** OffscreenCanvas の 2D で、ctx.filter が本当にぼかすか。確かめられないとき（Node など）は従来どおり効くとみなす */
function detect() {
  if (typeof OffscreenCanvas === 'undefined') return true;
  try {
    const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (
      new OffscreenCanvas(32, 32).getContext('2d')
    );
    ctx.filter = 'blur(4px)';
    ctx.fillRect(12, 12, 8, 8);
    const { data } = ctx.getImageData(0, 0, 32, 32);
    return outsideAlpha(data) > 200; // 四角の外に濃さが広がっていれば、ぼかしている
  } catch {
    return true;
  }
}

/** @returns {boolean} 一度だけ調べて覚える */
export function canvasFilterWorks() {
  works ??= detect();
  return works;
}

/**
 * 縮小→拡大で色の濃淡だけをぼかした絵（形のぼかしは影が担う）。段数は半径に合わせる
 * @param {OffscreenCanvas | HTMLCanvasElement} source
 * @param {number} px
 * @param {(w: number, h: number) => OffscreenCanvas | HTMLCanvasElement} make
 */
function lowPass(source, px, make) {
  const levels = Math.max(1, Math.round(Math.log2(px * 2)));
  const sizes = [[source.width, source.height]];
  for (let i = 0; i < levels; i++) {
    const [w, h] = sizes[i];
    sizes.push([Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))]);
  }
  let cur = source;
  const resize = (/** @type {number} */ i) => {
    const next = make(sizes[i][0], sizes[i][1]);
    const ctx = /** @type {CanvasRenderingContext2D} */ (next.getContext('2d'));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(/** @type {CanvasImageSource} */ (cur), 0, 0, sizes[i][0], sizes[i][1]);
    cur = next;
  };
  for (let i = 1; i <= levels; i++) resize(i);
  for (let i = levels - 1; i >= 0; i--) resize(i);
  return cur;
}

/**
 * source の絵を、半径 px（CSS の blur(px) と同じ尺度）でぼかして target に重ねる。target と source は同じ大きさ。
 * @param {OffscreenCanvas | HTMLCanvasElement} target
 * @param {OffscreenCanvas | HTMLCanvasElement} source
 * @param {number} px
 * @param {(w: number, h: number) => OffscreenCanvas | HTMLCanvasElement} make 作業用の canvas の作り方
 */
export function drawBlurred(target, source, px, make) {
  const { width, height } = source;
  const src = /** @type {CanvasRenderingContext2D} */ (source.getContext('2d'));
  const { data } = src.getImageData(0, 0, width, height);
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (let i = 0; i < data.length; i += 4) {
    const w = data[i + 3];
    r += data[i] * w;
    g += data[i + 1] * w;
    b += data[i + 2] * w;
    a += w;
  }
  if (a === 0) return;
  const ctx = /** @type {CanvasRenderingContext2D} */ (target.getContext('2d'));
  const away = width + 64; // 絵本体は画面の左外へ、影だけを右へずらして取り込む
  ctx.shadowColor = `rgb(${Math.round(r / a)}, ${Math.round(g / a)}, ${Math.round(b / a)})`;
  ctx.shadowBlur = px * 2; // 影の標準偏差は shadowBlur の半分。blur(px) の標準偏差は px
  ctx.shadowOffsetX = away;
  ctx.drawImage(/** @type {CanvasImageSource} */ (source), -away, 0);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.globalCompositeOperation = 'source-atop'; // 影のある所だけ、濃淡をのせる
  ctx.drawImage(/** @type {CanvasImageSource} */ (lowPass(source, px, make)), 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * 絵を半径 px でぼかして canvas に描く。ctx.filter が効く端末は filter で、効かない端末は別の canvas にくっきり描いて shadowBlur で重ねる。
 * どちらの経路でも、描き終えたあとの canvas は基準点（x, y）が原点になるよう平行移動してある（色の重ねが同じ位置になる）。
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @param {number} px
 * @param {{ make: (w: number, h: number) => OffscreenCanvas | HTMLCanvasElement, x: number, y: number }} opts 作業用 canvas の作り方と、基準点の位置
 * @param {(ctx: CanvasRenderingContext2D) => void} draw 基準点を原点としてくっきりした絵を描く（ぼかしは掛けない）
 */
export function paintBlurred(canvas, px, opts, draw) {
  const { make, x, y } = opts;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  if (!(px > 0) || canvasFilterWorks()) {
    ctx.filter = px > 0 ? `blur(${px}px)` : 'none';
    ctx.translate(x, y);
    draw(ctx);
    return;
  }
  const sharp = make(canvas.width, canvas.height);
  const pen = /** @type {CanvasRenderingContext2D} */ (sharp.getContext('2d'));
  pen.translate(x, y);
  draw(pen);
  drawBlurred(canvas, sharp, px, make);
  ctx.translate(x, y);
}
