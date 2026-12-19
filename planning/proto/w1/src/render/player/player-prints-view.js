// 自分の足跡を床に描く（state.prints。core/player-prints.js が作る）。'sole'＝靴底の跡、'splat'＝踏みつぶした跡（潰れた塊と飛沫の上に靴底が白く残る）。
// 床の物なのでぼかさない。縦の縮みは床の透視と同じ。
import { CAMERA } from '../../core/constants.js';
import { traitOf } from '../../core/sole-trait.js';
import { projectOnCourse } from '../people/people.js';
import { paintSole, smoothClosed } from './sole-art.js';

const INK = '#2c2c2c';
const PRESSED = '#e9e9e9';
/** 靴底の幅・踏みつぶした塊の半径・その中の靴底の幅 [m] */
/** 靴底の画面での幅 [px] がこれを超えたら、細かい丸（big）で描く */
const BIG_PX = 40;
const SIZE = Object.freeze({ sole: 0.15, blob: 0.27, pressed: 0.2 });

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

/** 1 つの足跡 @param {CanvasRenderingContext2D} ctx @param {import('../../core/types.js').PrintMark} p @param {{ s: { sx: number, sy: number, scale: number } }} it @param {import('../../core/sole-trait.js').SoleTrait} trait */
function paintMark(ctx, p, it, trait) {
  const unit = CAMERA.lateralScale * it.s.scale;
  ctx.save();
  ctx.translate(it.s.sx, it.s.sy);
  ctx.scale(1, (CAMERA.floorScale / CAMERA.lateralScale) * it.s.scale);
  ctx.rotate(p.side * 0.07);
  ctx.scale(unit * p.side, unit);
  /** @param {number} m */
  const wide = (m) => (unit * m * 0.65 > BIG_PX ? 'big' : 'floor'); // 画面での靴底の幅が広いほど、丸を細かくする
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
  for (const { p, it } of items) paintMark(ctx, p, it, trait);
}
