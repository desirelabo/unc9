// 種明かしの「避ける」：ゲーム終了時の配置を出発点に、指名した人・犯人から離れる向きに他の人の横位置だけをずらした写しを返す（純粋関数）。
// 元の状態は書き換えない（凍結されていてよい）。指名した人・犯人は動かさない。ずらす量は画面上の幅（近い人ほど大きい）で決める。
import { CAMERA } from '../../core/constants.js';
import { paintHalfWidth } from '../../core/visibility.js';
import { wallsAt } from '../../core/course.js';
import { culpritIdOf } from './result-faces.js';
import { motionProgress } from '../shared/motion-pref.js';
import { projectOnCourse } from '../people/people.js';
import { sizeScaleOf } from '../people/person-variant.js';
import { T, easeOut, seg } from './reveal-camera.js';

/** 目を避けた人と目標の間に空ける余白 [px]、壁からの余白 [m] */
const MARGIN_PX = 16;
const WALL_MARGIN = 0.35;
/** 目標の体の幅のうち、避ける側が空ける割合（頭と顔のまわりが見えればよい） */
const TARGET_SHARE = 0.5;

/**
 * 種明かしで顔を出す人の番号（指名した人 → 犯人の順。なければ除く）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @returns {number[]}
 */
export function revealTargets(state) {
  const culprit = culpritIdOf(state.people);
  return [state.player.pick, culprit].filter((id, i, a) => id >= 0 && a.indexOf(id) === i);
}

/** 画面上の体の半幅 [px] @param {number} seed @param {number} id @param {number} scale */
const halfWidthPx = (seed, id, scale) => paintHalfWidth(scale, sizeScaleOf(seed, id));

/**
 * 1 人を、目標たちから離れる向きに避けさせた x（画面で横にずらし、メートルへ戻す）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {{ id: number, z: number, x: number }} p
 * @param {{ sx: number, hw: number }[]} targets 目標の画面位置と体の半幅
 * @param {number} part 0〜1
 * @returns {number}
 */
function dodgedX(state, p, targets, part) {
  const at = projectOnCourse(state, p.z, p.x);
  if (!at) return p.x;
  const hw = halfWidthPx(state.seed, p.id, at.s.scale);
  let shift = 0;
  for (const tg of targets) {
    const gap = at.s.sx + shift - tg.sx;
    const need = hw + tg.hw * TARGET_SHARE + MARGIN_PX - Math.abs(gap);
    if (need > 0) shift += (Math.abs(gap) < 1 ? (p.id % 2 ? 1 : -1) : Math.sign(gap)) * need * part;
  }
  const walls = wallsAt(state.course, p.z);
  const x = p.x + (shift * at.dz) / CAMERA.lateralScale;
  return Math.min(walls.right - WALL_MARGIN, Math.max((walls.left ?? -Infinity) + WALL_MARGIN, x));
}

/**
 * 時刻 t の、他の人を避けさせた状態の写し。t=0 は終了時の配置のまま。動きを減らす設定なら最初から避けきった形
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {number} t 種明かしの経過 [s]
 * @returns {import('../../core/types.js').WorldState}
 */
export function revealState(state, t) {
  const part = motionProgress(easeOut(seg(t, T.part)));
  const ids = revealTargets(state);
  const targets = ids.flatMap((id) => {
    const p = state.people.find((q) => q.id === id);
    const at = p && projectOnCourse(state, p.z, p.x);
    return at ? [{ sx: at.s.sx, hw: halfWidthPx(state.seed, id, at.s.scale) }] : [];
  });
  if (part <= 0 || targets.length === 0) return { ...state };
  const move = (/** @type {any} */ p) =>
    ids.includes(p.id) ? p : { ...p, x: dodgedX(state, p, targets, part) };
  return { ...state, people: state.people.map(move), crossers: state.crossers?.map(move) };
}
