// 犯人の速さの決め方（純粋関数）。sim.js の行数を抑えるため分けてある。
import { CATCH_GAP } from './constants.js';

/** 最初の、犯人と「基準の速さで歩くプレイヤー」との距離の目安 [m]（ここから制限時間いっぱいかけて CATCH_GAP へ縮める） */
export const START_GAP = 4;
/** 計画の距離からのずれを、何秒で取り戻すか [s]。残り時間が長くても補正が弱くならないよう、残り時間には比例させない */
const RECOVER_SECONDS = 10;
/** bodyPose で歩けない割合の見込み：歩く以外になる確率（0.6×bodyChaos、上限 0.9）の 1/3 が「止まる」で、止まりの強さの平均は 1/2 */
const STOP_SHARE = 0.6;
const STOP_SHARE_MAX = 0.9;
/** 計画からのずれを取り戻すために、基準の速さから増減してよい速さ [m/s]（大きく離れても立ち止まったり走ったりしない） */
const MAX_CORRECTION = 0.5;

/**
 * 犯人の速さ [m/s]。犯人と基準の速さで歩くプレイヤーとの距離が、START_GAP から制限時間いっぱいかけて
 * 一定の割合で CATCH_GAP まで縮む「計画」に沿うように決める。計画からのずれは RECOVER_SECONDS で取り戻す。
 * 立ち止まる分（bodyChaos）は、歩いている間の速さを上げて見込む。
 * @param {{ dz: number, time: number, roundSeconds: number, base: number, maxFactor: number, chaos: number }} q
 *   dz：犯人と基準の速さで歩くプレイヤーとの距離 [m]、time：経過時間 [s]、base：基準の速さ [m/s]、
 *   maxFactor：速さの上限（基準の何倍まで）、chaos：bodyChaos
 * @returns {number}
 */
export function culpritPace(q) {
  const total = Math.max(q.roundSeconds, 1e-6);
  const planned = CATCH_GAP + (START_GAP - CATCH_GAP) * Math.max(1 - q.time / total, 0);
  const fix = Math.min(Math.max((q.dz - planned) / RECOVER_SECONDS, -MAX_CORRECTION), MAX_CORRECTION);
  const closing = (START_GAP - CATCH_GAP) / total + fix;
  const walking = 1 - Math.min(STOP_SHARE_MAX, STOP_SHARE * Math.max(q.chaos, 0)) / 6;
  const v = (q.base - closing) / Math.max(walking, 0.1);
  return Math.min(Math.max(v, 0), q.base * q.maxFactor);
}
