// 人の体の振る舞い（純粋関数）。歩きながら、ときどき立ち止まる・膝を曲げて腰を落とす・左右にゆっくり傾く。
// 群衆と犯人は同じ規則で動く（犯人だけの手がかりにしない）。乱数の列は使わず、人の id・シード・時刻だけで決まる。
// sim.js は stop で前進を止め、描画（people.js）は crouch・lean・breath で姿勢を変える。

/** 1 つの振る舞いの長さ [s]：人ごとに min〜min+span の間で決まる */
const BEAT = Object.freeze({ min: 2.5, span: 2.5 });
/** 振る舞いの割合：bodyChaos 1 のとき、歩く以外（止まる・かがむ・傾く）になる確率 */
const ACTION_SHARE = 0.6;
/** 呼吸の速さ [Hz]（人ごとに min〜min+span） */
const BREATH = Object.freeze({ min: 0.6, span: 0.4 });
/** 下地のゆっくりした左右の傾き：速さ [rad/s] と大きさ（bodyChaos 1 のとき） */
const SLOW_LEAN = Object.freeze({ omega: 0.9, amp: 0.25 });

/**
 * 人とシードと番号から決まる 0〜1 の値
 * @param {number} id @param {number} seed @param {number} salt
 */
export function hash01(id, seed, salt) {
  const h = Math.sin(id * 91.345 + seed * 47.853 + salt * 12.989) * 24634.6345;
  return h - Math.floor(h);
}

/**
 * 1 つの振る舞いの区間で、何をするか（0 歩く・1 止まる・2 かがむ・3 傾く）と、その強さの山（0→1→0）
 * @param {number} id @param {number} seed @param {number} t @param {number} chaos
 */
function beatAt(id, seed, t, chaos) {
  const len = BEAT.min + BEAT.span * hash01(id, seed, 1);
  const shifted = t + len * hash01(id, seed, 2);
  const k = Math.floor(shifted / len);
  const phase = shifted / len - k;
  const roll = hash01(id, seed, 100 + k);
  const share = Math.min(0.9, ACTION_SHARE * chaos);
  const kind = roll < share ? 1 + Math.floor((roll / share) * 3) : 0;
  const env = Math.sin(Math.PI * phase) ** 2;
  const side = hash01(id, seed, 200 + k) < 0.5 ? -1 : 1;
  return { kind, env, side, k };
}

/**
 * 人の今の姿勢。stop：前進を止める割合（0 歩く〜1 止まる）、crouch：膝を曲げて腰を落とす割合（0〜1）、
 * lean：左右の傾き（−1〜1、右が正）、breath：呼吸の位相（−1〜1）、
 * act：立ち止まっているあいだの微小な行動（0 なし・1 振り返る・2 スマホを見る・3 髪に触れる。止まる区間ごとに全員が同じ確率で 1〜3 から選ぶ）。bodyChaos 0 なら、呼吸以外はすべて 0。
 * @param {{ id: number }} p
 * @param {{ seed: number, t: number }} when
 * @param {number} chaos bodyChaos（0〜1.5）
 * @returns {{ stop: number, crouch: number, lean: number, breath: number, act: number }}
 */
export function bodyPose(p, when, chaos) {
  const { seed, t } = when;
  const breathHz = BREATH.min + BREATH.span * hash01(p.id, seed, 3);
  const breath = Math.sin(2 * Math.PI * breathHz * t + 6.283 * hash01(p.id, seed, 4));
  if (chaos <= 0) return { stop: 0, crouch: 0, lean: 0, breath, act: 0 };
  const b = beatAt(p.id, seed, t, chaos);
  const slow = SLOW_LEAN.amp * chaos * Math.sin(SLOW_LEAN.omega * t + 6.283 * hash01(p.id, seed, 5));
  const lean = Math.max(-1, Math.min(1, slow + (b.kind === 3 ? b.side * b.env : 0)));
  const act = b.kind === 1 ? 1 + Math.floor(hash01(p.id, seed, 400 + b.k) * 3) : 0;
  return { stop: b.kind === 1 ? b.env : 0, crouch: b.kind === 2 ? b.env : 0, lean, breath, act };
}
