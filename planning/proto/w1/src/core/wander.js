// 人の横の動き（純粋関数）。群衆は人ごとに周期と位相の違う波で左右にふらつく（crowdWander）。
// 犯人は進路＋揺れ（sim.js の culpritSway）へゆっくり寄る（driftX）。
import { SIDESTEP } from './constants.js';

/** 犯人がプレイヤーの進路へ横に寄る速さ [m/s]（よける速さ SIDESTEP.speed よりずっと遅い） */
const CULPRIT_DRIFT = 0.25;

/** 群衆のふらつき：ゆっくりの波（周期 約 6〜16 秒）と速い波（約 3.5〜6 秒）を 7:3 で重ねる [rad/s] */
const WANDER_SLOW = Object.freeze({ min: 0.4, span: 0.6, share: 0.7 });
const WANDER_FAST = Object.freeze({ min: 1.1, span: 0.7, share: 0.3 });

/**
 * 人とシードから決まる 0〜1 の値（乱数の列を使わないので、他の乱数の結果を変えない）
 * @param {number} id @param {number} seed @param {number} salt
 */
function hash01(id, seed, salt) {
  const h = Math.sin(id * 12.9898 + seed * 78.233 + salt * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

/**
 * 群衆の 1 人の、ふらついた後の横位置。人ごとに周期と位相の違う 2 つの波を重ね、その時間の変化分だけ動かす。
 * 動きは時刻 t の関数の差なので、ふらつきだけなら元の位置から amp×2 より離れない（通路の外には出さない）。
 * @param {import('./types.js').Person} p
 * @param {{ seed: number, t: number, dt: number }} when シードと、移動前の時刻 t・進める時間 dt [s]
 * @param {number} amp 幅 [m]（tunables.crowdWander）
 */
export function wanderX(p, when, amp) {
  const { seed, t, dt } = when;
  if (!(amp > 0)) return p.x;
  /** @param {number} time */
  const wave = (time) =>
    [WANDER_SLOW, WANDER_FAST].reduce((sum, w, k) => {
      const omega = w.min + hash01(p.id, seed, k) * w.span;
      const phase = hash01(p.id, seed, k + 2) * 2 * Math.PI;
      return sum + w.share * Math.sin(omega * time + phase);
    }, 0);
  const x = p.x + amp * (wave(t + dt) - wave(t));
  return Math.min(SIDESTEP.maxX, Math.max(SIDESTEP.minX, x));
}

/**
 * 犯人の横位置を、プレイヤーの進路＋揺れ（aimX）へ CULPRIT_DRIFT の速さで寄せる。
 * 通路の端へ逃げても、跡は少し遅れて自分の進路へ寄ってくる（端で立ち止まる必勝法を防ぐ）。
 * @param {number} x 今の横位置 [m]
 * @param {number} aimX 寄せる先 [m]
 * @param {number} dt [s]
 */
export function driftX(x, aimX, dt) {
  const target = Math.min(Math.max(aimX, SIDESTEP.minX), SIDESTEP.maxX);
  const gap = target - x;
  return x + Math.sign(gap) * Math.min(Math.abs(gap), CULPRIT_DRIFT * dt);
}
