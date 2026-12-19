// 微小な行動（act）による頭と腕の形（純粋な計算）。person-form.js の部品に差し替える。
import { capsule as cap, ellipse as ell } from './person-sdf.js';

/**
 * 微小な行動（act）による頭と腕の差。1 振り返る（頭を横へ向ける）・2 スマホを見る（うつむき、肘を張る）・3 髪に触れる（片腕を頭へ）。
 * どれも立ち姿の下半身のまま（立ち止まっているあいだの行動）。左右は描くときの反転で入れ替わる。
 * @param {number} act 0〜3
 * @param {number} H 総身長
 */
export function actMods(act, H) {
  return {
    headDx: act === 1 ? -0.022 * H : act === 3 ? -0.006 * H : 0,
    headDy: act === 2 ? 0.032 * H : 0,
    headRx: act === 1 ? 0.064 * H : 0.058 * H,
    headRy: act === 2 ? 0.058 * H : 0.066 * H,
    turn: act === 1 ? 1 : 0, // 顔が見える向き（髪の薄れ）。0〜1
  };
}

/**
 * 行動で形が変わる腕（なければ null）。スマホは両肘を前へ張る（後ろ姿では肘が外へ出て、前腕は胴の陰）。髪に触れるは右腕を頭へ。
 * @param {number} s -1 か 1 @param {{ H: number, sx: number }} m @param {number} shY @param {number} act
 */
export function actArm(s, m, shY, act) {
  const { H, sx } = m;
  if (act === 2) {
    const ex = s * (sx + 0.05 * H);
    return [
      cap([s * sx * 0.92, shY], [ex, shY + 0.15 * H], [0.044 * H, 0.036 * H]),
      cap([ex, shY + 0.15 * H], [s * 0.05 * H, shY + 0.2 * H], [0.036 * H, 0.029 * H]),
    ];
  }
  if (act === 3 && s > 0) {
    const ex = sx + 0.075 * H;
    return [
      cap([sx * 0.92, shY], [ex, shY - 0.01 * H], [0.044 * H, 0.036 * H]),
      cap([ex, shY - 0.01 * H], [0.07 * H, shY - 0.1 * H], [0.036 * H, 0.029 * H]),
      ell(0.066 * H, shY - 0.115 * H, 0.024 * H, 0.03 * H),
    ];
  }
  return null;
}
