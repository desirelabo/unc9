// 指名モード（残り designateSeconds 秒から）：画面の人をタップして犯人を指名し、「確定」ボタンで確定する。判定は時間が 0 になった時点。
// 純粋関数だけ。状態は書き換えず、新しい状態を返す。designateSeconds が 0 なら指名はなく、見抜きの累計（clue）で即クリアする従来のルール。
import { PERSON_BODY, THUMB_ZONE_TOP } from './constants.js';
import { toCamera } from './course.js';
import { sizeScaleOf } from './person-size.js';
import { project } from './perspective.js';

/** 確定ボタンの位置（画面の座標。ゲーム画面の下端・操作域の上）。描画と当たり判定で共通 */
export const LOCK_BUTTON = Object.freeze({ x: 85, y: THUMB_ZONE_TOP - 64, w: 220, h: 52 });
/** 人をタップしたとみなす余裕 [px]（細い胴体でも当てやすいように） */
const HIT_SLACK = 14;
/** タップ判定の最小の大きさの半分 [px]（幅・高さとも 44px。遠い人でも指で押せるように） */
const HIT_MIN_HALF = 22;
/** 確定してから取り消せる秒数 [s]（ユーザーが決めた値）。過ぎたら確定のまま */
export const CANCEL_SECONDS = 5;

/**
 * 今、指名できるか（プレイ中・指名モードの時間帯・未確定）。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds' | 'designateSeconds'>} t
 * @returns {boolean}
 */
export function canDesignate(state, t) {
  return inDesignateWindow(state, t) && !state.player.locked && state.time < t.roundSeconds;
}

/**
 * 確定を取り消せるか（確定済みで、確定から CANCEL_SECONDS 秒以内。プレイ中だけ）。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @returns {boolean}
 */
export function canCancel(state) {
  const { locked, lockedAt } = state.player;
  return state.phase === 'playing' && locked && state.time - lockedAt < CANCEL_SECONDS;
}

/**
 * 指名モードの時間帯か（残り designateSeconds 秒以内。designateSeconds が 0 なら常に false）。確定後も true。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds' | 'designateSeconds'>} t
 * @returns {boolean}
 */
export function inDesignateWindow(state, t) {
  return (
    state.phase === 'playing' && t.designateSeconds > 0 && state.time >= t.roundSeconds - t.designateSeconds
  );
}

/**
 * 犯人を見抜いたことになっているか。指名ありなら「時間切れの時点で指名した人が犯人」、なしなら見抜きの累計が足りたとき。
 * 確定していなくても、指名中の人がいれば時間切れで確定扱いにする。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds' | 'designateSeconds' | 'clueSeconds'>} t
 * @returns {boolean}
 */
export function isSpotted(state, t) {
  if (!(t.designateSeconds > 0)) return state.player.clue >= t.clueSeconds;
  const culprit = state.people.find((p) => p.kind === 'culprit');
  return state.time >= t.roundSeconds && culprit !== undefined && state.player.pick === culprit.id;
}

/**
 * 画面の点（sx, sy）にいる人のうち、いちばん手前の人の id（いなければ -1）。胴体の矩形（足元から PERSON_BODY.height）に余裕を足し、最小 44px 四方に広げた判定で測る。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {number} sx
 * @param {number} sy
 * @returns {number}
 */
export function personAt(state, sx, sy) {
  let best = -1;
  let bestDz = Infinity;
  for (const p of state.people) {
    const c = toCamera(state.course, { s: state.player.z, x: state.player.x }, p.z, p.x);
    const s = project(c.x, c.dz);
    if (!s) continue;
    // 人の大きさ（小・中・大）は描画と同じ倍率で掛ける（大きい人の頭・傘まで当たる）
    const k = s.scale * sizeScaleOf(state.seed, p.id);
    const bodyH = PERSON_BODY.height * k;
    // 余裕を足した判定が最小の大きさより小さければ、胴体の中心はそのまま最小の大きさに広げる
    const halfW = Math.max(PERSON_BODY.halfWidth * k + HIT_SLACK, HIT_MIN_HALF);
    const halfH = Math.max(bodyH / 2 + HIT_SLACK, HIT_MIN_HALF);
    const inside = Math.abs(sx - s.sx) <= halfW && Math.abs(sy - (s.sy - bodyH / 2)) <= halfH;
    if (inside && c.dz < bestDz) {
      best = p.id;
      bestDz = c.dz;
    }
  }
  return best;
}

/**
 * 画面のタップの反映。確定ボタン（指名があるときだけ）なら確定、人なら指名を替える。確定から CANCEL_SECONDS 秒以内はボタンが取り消しになる（ほかのタップは無視）。指名できない間は何もしない。
 * @param {import('./types.js').WorldState} state
 * @param {{ sx: number, sy: number }} tap
 * @param {import('./types.js').Tunables} t
 * @returns {import('./types.js').WorldState}
 */
export function tapDesignate(state, tap, t) {
  const { x, y, w, h } = LOCK_BUTTON;
  const onButton = tap.sx >= x && tap.sx <= x + w && tap.sy >= y && tap.sy <= y + h;
  if (canCancel(state)) {
    return onButton ? { ...state, player: { ...state.player, locked: false, lockedAt: -1 } } : state;
  }
  if (!canDesignate(state, t)) return state;
  if (onButton) {
    return state.player.pick >= 0
      ? { ...state, player: { ...state.player, locked: true, lockedAt: state.time } }
      : state;
  }
  const id = personAt(state, tap.sx, tap.sy);
  return id < 0 ? state : { ...state, player: { ...state.player, pick: id } };
}
