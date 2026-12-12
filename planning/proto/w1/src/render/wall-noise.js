// 壁に入れる素数の細かいノイズ模様（ウラムの螺旋）。描画の準備だけをする（状態は読むだけ）。
// 模様は 0.45m 四方の 1 枚を作り置きし、壁の帯ごとに貼る（walls.js）。床には入れない（床の物の見分けを壊すため）。
// 出典：planning/prime-noise-w1.md の案 D（壁のウラムの螺旋）。

/** 模様 1 枚の幅 [m]。中に 15×15 の点を並べる */
const TILE_M = 1.05;
/** 点と点の間隔 [m]（15 等分。点の大きさ POINT_M と同じにして、点どうしが重ならないようにする） */
const CELL_M = TILE_M / 15;
/** 点 1 つの大きさ [m]（チカチカ対策で 0.03 から 0.04 へ広げた） */
export const POINT_M = 0.07;
/** 素数の点の色（黒の透明度）。壁の色（約 162）を約 12 階調暗くする */
const DARK_ALPHA = 0.07;
/** 他の点の色（白の透明度）。素数の点と合わせて平均が 0 になるよう、点の数（48 と 177）から決める */
const LIGHT_ALPHA = 0.038;

/** 遠さで弱める係数：4m まで 1、20m で MIN_ALPHA、30m より遠くは 0（30m で 0 になるまで直線） */
const FULL_DZ = 4;
const HALF_DZ = 20;
const OFF_DZ = 30;
const MIN_ALPHA = 0.35;
/** 点 1 つの画面の幅がこれ未満（px）なら模様を描かない（チカチカ対策） */
const MIN_POINT_PX = 4;

/** 作り置きの模様の canvas（1m あたりの px ごと）。同じ大きさは 1 回だけ作る */
const tileCache = new Map();

/**
 * 1 から n までが素数かどうか（n は 225 程度までしか使わないので、割る数を順に試す）。
 * @param {number} n
 * @returns {boolean}
 */
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) return false;
  }
  return true;
}

/**
 * 中心から渦に並べた座標の列（1 から count 番目まで）。1 は中心 (7, 7)、次は右・上・左・下へ、辺の長さを 1, 1, 2, 2, … と伸ばす。
 * @param {number} count
 * @returns {[number, number][]}  [列, 行] の組（0〜14）
 */
function spiralCells(count) {
  const dirs = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
  ];
  /** @type {[number, number][]} */
  const cells = [[7, 7]];
  let x = 7;
  let y = 7;
  let leg = 1;
  for (let turn = 0; cells.length < count; turn++) {
    const [dx, dy] = dirs[turn % 4];
    for (let s = 0; s < leg && cells.length < count; s++) {
      x += dx;
      y += dy;
      cells.push([x, y]);
    }
    if (turn % 2 === 1) leg++;
  }
  return cells;
}

/**
 * 15×15 の点のウラムの螺旋。素数の点は 1、他は 0 の配列を、行優先（行 × 15 + 列）で返す。純粋関数。
 * @returns {Uint8Array}  長さ 225
 */
export function ulamTile() {
  const tile = new Uint8Array(15 * 15);
  spiralCells(15 * 15).forEach(([x, y], i) => {
    tile[y * 15 + x] = isPrime(i + 1) ? 1 : 0;
  });
  return tile;
}

/**
 * 模様 1 枚の canvas を描く（透明の上に、素数の点は暗く、他の点はわずかに明るく）。
 * @param {number} pxPerM   1m あたりの px
 * @param {() => HTMLCanvasElement} makeCanvas
 * @returns {HTMLCanvasElement}
 */
function drawTile(pxPerM, makeCanvas) {
  const size = Math.round(TILE_M * pxPerM);
  const canvas = makeCanvas();
  canvas.width = size;
  canvas.height = size;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const flags = ulamTile();
  const pointPx = POINT_M * pxPerM;
  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 15; col++) {
      const dark = flags[row * 15 + col] === 1;
      ctx.fillStyle = dark ? `rgba(0, 0, 0, ${DARK_ALPHA})` : `rgba(255, 255, 255, ${LIGHT_ALPHA})`;
      const cx = (col + 0.5) * CELL_M * pxPerM;
      const cy = (row + 0.5) * CELL_M * pxPerM;
      ctx.fillRect(cx - pointPx / 2, cy - pointPx / 2, pointPx, pointPx);
    }
  }
  return canvas;
}

/**
 * 模様 1 枚の作り置き（offscreen の canvas）。同じ大きさは一度だけ作って覚える。
 * @param {number} pxPerM  1m あたりの px（canvas の大きさは TILE_M × pxPerM）
 * @param {() => HTMLCanvasElement} [makeCanvas]  canvas を作る関数（既定は document.createElement）
 * @returns {HTMLCanvasElement}
 */
export function noiseTile(pxPerM, makeCanvas = () => document.createElement('canvas')) {
  let tile = tileCache.get(pxPerM);
  if (tile === undefined) {
    tile = drawTile(pxPerM, makeCanvas);
    tileCache.set(pxPerM, tile);
  }
  return tile;
}

/**
 * 遠さで弱める係数（0〜1）。4m より近いと 1、20m で 0.35、その間は直線。30m 以上は 0（描かない）。
 * 20〜30m は 0.35 から 0 へ直線で下がる（推測。指示は「30m より遠くは 0」）。
 * @param {number} dz  目からの奥行き [m]
 * @returns {number}
 */
export function noiseAlpha(dz) {
  if (dz <= FULL_DZ) return 1;
  if (dz <= HALF_DZ) return 1 - ((1 - MIN_ALPHA) * (dz - FULL_DZ)) / (HALF_DZ - FULL_DZ);
  if (dz < OFF_DZ) return (MIN_ALPHA * (OFF_DZ - dz)) / (OFF_DZ - HALF_DZ);
  return 0;
}

/**
 * noiseAlpha に、点 1 つの画面の幅による打ち切りを足した係数。点が 4px 未満なら 0。
 * @param {number} dz      目からの奥行き [m]
 * @param {number} pointPx 点 1 つの画面の幅 [px]
 * @returns {number}
 */
export function noiseVisibleAlpha(dz, pointPx) {
  return pointPx < MIN_POINT_PX ? 0 : noiseAlpha(dz);
}
