// 作り置きの絵の鍵になる「大きさの区画」と「ぼけの刻み」。鍵を粗くして、同じ絵を使い回す回数を増やす。
export const MAX_BUCKET = 256; // 実画素の上限。大きい絵はこの大きさで作り、拡大して置く（作り置きと描画の負担を抑える）
const LINEAR_STEP = 4; // 小さい絵（〜48px）の刻み [px]。ここは誤差が目立つので細かいまま
const LINEAR_TOP = 48;
const RATIO = 1.08; // それより大きい絵の刻み（比率）。最大でも ±4% ほどの拡大縮小で合わせる
const BLUR_COARSE_FROM = 8; // ぼけがこの値以上なら 2px 刻み

/** 区画の大きさの表（小さい順）。上限 256 から比率で下げ、48 までは 4px 刻み */
const BUCKETS = (() => {
  const geo = [];
  for (let v = MAX_BUCKET; v > LINEAR_TOP + LINEAR_STEP; v /= RATIO) geo.push(Math.round(v));
  const lin = Array.from({ length: LINEAR_TOP / LINEAR_STEP }, (_, i) => (i + 1) * LINEAR_STEP);
  return [...lin, ...geo.reverse()];
})();

/**
 * 大きさを区画に丸める。上限以下は表のいちばん近い値（比率で近い方）。丸めた値をもう一度丸めても変わらない。
 * 上限を超える大きさは従来どおり 4px 刻み。
 * @param {number} size
 */
export function bucketOf(size) {
  if (size > MAX_BUCKET) return Math.round(size / LINEAR_STEP) * LINEAR_STEP;
  let best = BUCKETS[0];
  for (const v of BUCKETS) if (Math.abs(Math.log(v / size)) < Math.abs(Math.log(best / size))) best = v;
  return best;
}

/** ぼけを鍵の刻みに丸める（整数 px。8px 以上は 2px 刻み）。丸めた値をもう一度丸めても変わらない
 * @param {number} blur */
export function blurPx(blur) {
  const px = Math.max(0, Math.round(blur));
  return px >= BLUR_COARSE_FROM ? 2 * Math.round(px / 2) : px;
}

/**
 * 作成の上限を超えたとき、代わりに使う既存の絵を選ぶ（同じ種類・色の版で、大きさとぼけが近いもの）。なければ null。
 * @template {{ kind: string, bucket: number, px: number, tint: string }} E
 * @param {Iterable<E>} entries @param {{ kind: string, bucket: number, px: number, tint: string }} want
 * @returns {E | null}
 */
export function nearestEntry(entries, want) {
  let best = null;
  let bestCost = 0.5; // 大きさが 1.65 倍ずれるより遠い絵は使わず、作る
  for (const e of entries) {
    if (e.kind !== want.kind || e.tint !== want.tint) continue;
    const cost = Math.abs(Math.log(e.bucket / want.bucket)) + Math.abs(e.px - want.px) * 0.02;
    if (cost < bestCost) {
      best = e;
      bestCost = cost;
    }
  }
  return best;
}

/** 縦の範囲 y0〜y1 [論理px] を絵の実画素の行に直す（絵の高さの内側に収める）
 * @param {{ h: number, ay: number, f: number }} fr @param {number} y0 @param {number} y1 */
export function rowsOf(fr, y0, y1) {
  const top = Math.min(fr.h, Math.max(0, Math.round(fr.ay + y0 / fr.f)));
  const bottom = Math.min(fr.h, Math.max(0, Math.round(fr.ay + y1 / fr.f)));
  return { srcY: top, srcH: bottom - top };
}
