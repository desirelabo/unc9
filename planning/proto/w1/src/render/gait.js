// 歩きの位相（純粋な計算）。歩いた距離から、左右どちらの脚を振り出しているかと、足を上げる強さを決める。
// 群衆と犯人は同じ規則（id と進んだ距離だけで決まり、kind は見ない）。止まっているあいだは進まないので、位相も止まる。
import { hash01 } from '../core/body.js';

/** 一歩ぶん（左右 1 回ずつ）の距離 [m]。歩幅 0.7m の 2 歩 */
export const STRIDE = 1.4;
/** 足を上げる強さの段数（0 を含めて 0〜LEVELS の LEVELS+1 段）。絵の種類の数を決める */
export const GAIT_LEVELS = 3;
/** これより遅い人は歩きの絵にしない（止まって見えるのに片足が浮くのを避ける） [m/s] */
const MIN_WALK_SPEED = 0.2;

/**
 * 歩きの 1 コマ。travel は進んだ距離 [m]（横断する人は横の位置）。sign は左右反転（+1：左脚を振り出す向き、−1：右脚）、
 * level は足を上げる強さの段（0〜GAIT_LEVELS）。両足が着く瞬間が level 0、遊脚が最も高い瞬間が GAIT_LEVELS。
 * @param {{ id: number }} p
 * @param {number} seed
 * @param {number} travel
 * @returns {{ level: number, sign: 1 | -1 }}
 */
export function gaitFrame(p, seed, travel) {
  const phase = travel / STRIDE + hash01(p.id, seed, 77);
  const s = Math.sin(2 * Math.PI * phase);
  const level = Math.round(Math.abs(s) * GAIT_LEVELS);
  return { level, sign: s < 0 && level > 0 ? -1 : 1 };
}

/**
 * 歩きの絵にするか。立ち姿（かがみ 0）で、止まる割合が小さく、前へ進んでいるとき
 * @param {{ stage: number, stop: number }} pose @param {number} speed 前進速度 [m/s]
 */
export const isWalking = (pose, speed) =>
  pose.stage === 0 && pose.stop < 0.3 && Math.abs(speed) >= MIN_WALK_SPEED;
