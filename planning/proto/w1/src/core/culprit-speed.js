// 犯人の速さの決め方（純粋関数）。sim.js の行数を抑えるため分けてある。
import { CATCH_GAP } from './constants.js';
import { clamp } from './math.js';

/** 最初の、犯人と「基準の速さで歩くプレイヤー」との距離の目安 [m]。最速（1.5 倍）で歩いても、前半のうちは追いつけない遠さ（ライブウンコ10・AIS-27 の案 C） */
export const START_GAP = 14;
/** START_GAP を決める制限時間 [s]。これより短いラウンドでは、開始距離を時間に比例して縮める（短い試験や調整で犯人が届かなくならないように） */
const GAP_FULL_SECONDS = 60;

/** 制限時間に合わせた開始距離 [m]。 @param {number} roundSeconds */
export const startGapFor = (roundSeconds) => START_GAP * clamp(roundSeconds / GAP_FULL_SECONDS, 0.25, 1);

/** 計画の前半の速さ [m/s]（基準よりやや速い早歩き）。後半の速さは、基準の速さのプレイヤーが制限時間ちょうどに CATCH_GAP へ届くよう逆算する */
const FAST_SPEED = 1.15;
/** 早歩きから後半の速さへ、コサインで滑らかに落とす区間（制限時間に対する割合）。急に止まったように見せない */
const EASE_FROM = 20 / 60;
const EASE_TO = 36 / 60;
/** 計画の距離からのずれを、何秒で取り戻すか [s]。残り時間が長くても補正が弱くならないよう、残り時間には比例させない */
const RECOVER_SECONDS = 10;
/** bodyPose で歩けない割合の見込み：歩く以外になる確率（0.6×bodyChaos、上限 0.9）の 1/3 が「止まる」で、止まりの強さの平均は 1/2 */
const STOP_SHARE = 0.6;
const STOP_SHARE_MAX = 0.9;
/** 計画からのずれを取り戻すために、計画の速さから増減してよい速さ [m/s]（大きく離れても立ち止まったり走ったりしない） */
const MAX_CORRECTION = 0.5;

/** 早歩き（1）から後半（0）への切り替えの重み。u は 0〜1（制限時間に対する時刻の割合） @param {number} u */
const weight = (u) => {
  if (u <= EASE_FROM) return 1;
  if (u >= EASE_TO) return 0;
  return 0.5 * (1 + Math.cos((Math.PI * (u - EASE_FROM)) / (EASE_TO - EASE_FROM)));
};

/** weight の 0 から u までの積分（割合の単位）。 @param {number} u */
const weightIntegral = (u) => {
  const w = EASE_TO - EASE_FROM;
  if (u <= EASE_FROM) return u;
  if (u >= EASE_TO) return EASE_FROM + w / 2;
  return EASE_FROM + (u - EASE_FROM) / 2 + (w / (2 * Math.PI)) * Math.sin((Math.PI * (u - EASE_FROM)) / w);
};

/**
 * 計画の犯人の速さ [m/s] と、基準の速さのプレイヤーとの距離 [m]。
 * 後半の速さは、制限時間ちょうどに距離が CATCH_GAP になるように決める。
 * @param {number} time @param {number} total 制限時間 [s] @param {number} base 基準の速さ [m/s]
 * @returns {{ speed: number, gap: number }}
 */
function plan(time, total, base) {
  const gap0 = startGapFor(total);
  const whole = weightIntegral(1) * total;
  // 制限時間が短くて届かない場合も、後ろへ歩かせない（0 以上、早歩き以下）
  const slow = clamp((base * total + CATCH_GAP - gap0 - FAST_SPEED * whole) / (total - whole), 0, FAST_SPEED);
  const u = clamp(time / total, 0, 1);
  const eased = weightIntegral(u) * total;
  return {
    speed: slow + (FAST_SPEED - slow) * weight(u),
    gap: gap0 + slow * time + (FAST_SPEED - slow) * eased - base * time,
  };
}

/**
 * 犯人の速さ [m/s]。犯人と基準の速さで歩くプレイヤーとの距離が、START_GAP から制限時間いっぱいかけて
 * 「早歩き → 後半はゆっくり」の計画（plan）に沿って CATCH_GAP まで縮むように決める。計画からのずれは RECOVER_SECONDS で取り戻す。
 * 立ち止まる分（bodyChaos）は、歩いている間の速さを上げて見込む。
 * @param {{ dz: number, time: number, roundSeconds: number, base: number, maxFactor: number, chaos: number }} q
 *   dz：犯人と基準の速さで歩くプレイヤーとの距離 [m]、time：経過時間 [s]、base：基準の速さ [m/s]、
 *   maxFactor：速さの上限（基準の何倍まで）、chaos：bodyChaos
 * @returns {number}
 */
export function culpritPace(q) {
  const p = plan(q.time, Math.max(q.roundSeconds, 1e-6), q.base);
  const fix = clamp((q.dz - p.gap) / RECOVER_SECONDS, -MAX_CORRECTION, MAX_CORRECTION);
  const closing = q.base - p.speed + fix;
  const walking = 1 - Math.min(STOP_SHARE_MAX, STOP_SHARE * Math.max(q.chaos, 0)) / 6;
  const v = (q.base - closing) / Math.max(walking, 0.1);
  return clamp(v, 0, q.base * q.maxFactor);
}
