// 自分の足跡を床に描く（state.prints。core/player-prints.js が作る）。'sole'＝靴底の跡、'splat'＝踏みつぶした跡（潰れた塊と飛沫の上に靴底が白く残る）。
// 床の物なのでぼかさない。縦の縮みは床の透視と同じ。
import { CAMERA } from '../../core/constants.js';
import { traitOf } from '../../core/sole-trait.js';
import { projectOnCourse } from '../people/people.js';
import { footDepth } from '../../core/foot.js';
import { lodOf, paintSole, smoothClosed } from './sole-art.js';

const INK = '#2c2c2c';
const PRESSED = '#e9e9e9';
/** 靴底の幅・踏みつぶした塊の半径・その中の靴底の幅 [m] */
const SIZE = Object.freeze({ sole: 0.3, blob: 0.27, pressed: 0.26 });
/** 靴（足元）の手前へ抜けた足跡を消していく範囲：足元の手前の縁からこの距離 [m] のあいだで薄れ、目から END の奥行きで消える */
const PASS = Object.freeze({ fadeFrom: 0.1, end: 0.9 });

/** 潰れた塊の輪郭（半径 1。seed で形が決まる） @param {number} seed @param {number} [n] @returns {number[][]} */
export function blobPoints(seed, n = 13) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = 0.78 + 0.3 * Math.abs(Math.sin(seed * 9.7 + i * 2.4));
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

/** 踏みつぶした跡（単位は m） @param {CanvasRenderingContext2D} ctx @param {number} seed @param {import('../../core/sole-trait.js').SoleTrait} trait @param {'big' | 'floor'} lod */
function paintSplat(ctx, seed, trait, lod) {
  ctx.fillStyle = INK;
  smoothClosed(
    ctx,
    blobPoints(seed).map(([x, y]) => [x * SIZE.blob, y * SIZE.blob]),
  );
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed;
    const d = 0.31 + 0.07 * (i % 3);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.01 + 0.008 * (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.scale(SIZE.pressed, SIZE.pressed);
  paintSole(ctx, { mode: 'stamp', color: PRESSED, trait, lod }); // 塊の中に、淡い靴底の形（穴から塊の黒が見える）
}

/** 1 つの足跡 @param {CanvasRenderingContext2D} ctx @param {import('../../core/types.js').PrintMark} p @param {{ s: { sx: number, sy: number, scale: number } }} it @param {{ trait: import('../../core/sole-trait.js').SoleTrait, alpha: number }} look 靴底の手がかりと、手前へ抜けるほど薄い度合い（0〜1） */
function paintMark(ctx, p, it, { trait, alpha }) {
  const unit = CAMERA.lateralScale * it.s.scale;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.translate(it.s.sx, it.s.sy);
  ctx.scale(1, (CAMERA.floorScale / CAMERA.lateralScale) * it.s.scale);
  ctx.rotate(p.side * 0.07);
  ctx.scale(unit * p.side, unit);
  /** @param {number} m */
  const wide = (m) => lodOf(unit * m * 0.65); // 画面での靴底の幅が広いほど、丸を細かくする
  if (p.form === 'splat') paintSplat(ctx, p.z, trait, wide(SIZE.pressed));
  else {
    ctx.scale(SIZE.sole, SIZE.sole);
    paintSole(ctx, { mode: 'line', color: INK, trait, ink: p.level, lod: wide(SIZE.sole) });
  }
  ctx.restore();
}

/**
 * 足跡を、奥から手前の順に描く（手前ほど後。ウンコの跡の上、人・壁の下）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 */
export function drawPrints(ctx, state) {
  const items = [];
  for (const p of state.prints ?? []) {
    const it = projectOnCourse(state, p.z, p.x);
    if (it) items.push({ p, it });
  }
  items.sort((a, b) => b.it.dz - a.it.dz);
  const trait = traitOf(state.seed);
  const from = footDepth(state.player) - PASS.fadeFrom;
  for (const { p, it } of items) {
    const alpha = Math.min(1, Math.max(0, (it.dz - PASS.end) / (from - PASS.end)));
    if (alpha > 0) paintMark(ctx, p, it, { trait, alpha });
  }
}
