// 人の描き方の比較ギャラリー（使い捨ての試作）。体のかたち（SDF）は既存のものを借り、「描きことば」だけを差し替えて比べる。
import { bodyParts, boundsOf, TOTAL, toneOf } from '../src/render/person-form.js';
import { distanceField, boxBlur } from '../src/render/person-shade.js';
import { legsDist } from '../src/render/person-sdf.js';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const PAPER = 232;
export const INK = 30;

/** 乱数（種から決まる） */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 人 1 人の設定（柄・位相）。種から決まる。体型クラス cls は別に渡す */
export function personOf(seed) {
  const r = rng(seed * 7919 + 13);
  const pick = (list) => list[Math.floor(r() * list.length)];
  return {
    seed,
    coat: pick(['plain', 'stripe', 'herring', 'check']),
    trousers: pick(['plain', 'stripe', 'check']),
    phase: r() * 6.28,
    pitch: 0.85 + r() * 0.5,
  };
}

/** 体の地図：格子・部品・距離場・高さ（ぼかし済み） */
export function bodyMaps(size, cls, mode = {}) {
  const b = boundsOf(size);
  const grid = { w: Math.ceil(b.l + b.r), h: Math.ceil(b.u + b.d), ax: Math.ceil(b.l), ay: Math.ceil(b.u) };
  const parts = bodyParts(size, 0, cls, mode);
  const field = distanceField(parts, grid);
  const H = TOTAL * size;
  const depth = 0.09 * H;
  const dome = field.map((d) => {
    const t = clamp(-d / depth, 0, 1);
    return depth * Math.sqrt(1 - (1 - t) * (1 - t));
  });
  const z = boxBlur(dome, grid, Math.max(1, Math.round(0.012 * H)));
  return { grid, parts, field, z, H, size, cls };
}

/** 柄の値（−1〜1）。x・y は絵の座標 [px]、p は周期 [px] */
function weave(kind, x, y, p) {
  if (kind === 'stripe') return Math.sin((2 * Math.PI * x) / p) > 0.1 ? 1 : -1;
  if (kind === 'check')
    return (Math.sin((2 * Math.PI * x) / p) > 0 ? 1 : -1) * (Math.sin((2 * Math.PI * y) / p) > 0 ? 1 : -1);
  if (kind === 'herring') {
    const band = Math.floor(x / (p * 2.2)) % 2 === 0 ? 1 : -1;
    return Math.sin((2 * Math.PI * (x + band * y)) / p) > 0 ? 1 : -1;
  }
  return 0;
}

/** 布の折れ（−1〜1）。上着の裾は腰から扇状に広がる縦の折れ、ズボンは膝まわりの横じわ */
function fold(m, x, y, person) {
  const { H, parts } = m;
  const waist = -0.62 * H;
  const hem = parts.hemY;
  let f = 0;
  if (y > waist && y < hem + 0.02 * H && Math.abs(x) < 0.2 * H) {
    const u = x / (y - waist + 0.07 * H);
    const k = clamp((y - waist) / (hem - waist), 0, 1);
    f += Math.sin(u * 11 + person.phase) * (0.25 + 0.75 * k);
  }
  if (y > -0.34 * H && y < -0.16 * H)
    f +=
      0.8 *
      Math.sin(((y + 0.01 * Math.sin(x * 0.3)) * 2 * Math.PI) / (0.022 * H) + person.phase) *
      Math.sin((Math.PI * (y + 0.34 * H)) / (0.18 * H));
  return clamp(f, -1, 1);
}

/** 画素 (i, j) の明るさ（0 黒〜1 白）。陰影・服の明るさ・柄・折れ・髪をまとめた「絵の元」 */
export function toneField(m, person) {
  const { grid, field, z, H, parts } = m;
  const { w, h, ax, ay } = grid;
  const out = new Float32Array(w * h);
  const L = [-0.45, -0.55, 0.7];
  const ln = Math.hypot(...L);
  const tone = toneOf(m.cls);
  const at = (i, j) => z[clamp(j, 0, h - 1) * w + clamp(i, 0, w - 1)];
  const period = Math.max(3.2, (H / 38) * person.pitch);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (field[j * w + i] > 0.5) continue;
      const x = i + 0.5 - ax;
      const y = j + 0.5 - ay;
      const zx = (at(i + 1, j) - at(i - 1, j)) / 2;
      const zy = (at(i, j + 1) - at(i, j - 1)) / 2;
      const nl = Math.hypot(zx, zy, 1);
      const half = 0.5 + 0.5 * (((-zx / nl) * L[0]) / ln + ((-zy / nl) * L[1]) / ln + ((1 / nl) * L[2]) / ln);
      const up = clamp((-y / H - 0.05) / 0.9, 0, 1);
      let t = 0.25 + 0.7 * half * (0.8 + 0.3 * up);
      const leg = legsDist(x, y, parts) < 1 && y > parts.hemY - 1.5;
      t += ((leg ? tone.trousers : tone.coat) - 1) * 0.5;
      t += 0.09 * weave(leg ? person.trousers : person.coat, x, y, period);
      t -= 0.24 * fold(m, x, y, person);
      const hd = parts.head;
      const nx = (x - hd.cx) / hd.rx;
      const ny = (y - hd.cy) / hd.ry;
      if (nx * nx + ny * ny < 1.1 && ny < 0.6) t *= 0.4;
      out[j * w + i] = clamp(t, 0, 1);
    }
  }
  return out;
}
