// 指名モード（残り designateSeconds 秒から）：画面の人をタップして犯人を指名し、「確定」ボタンで確定する。判定は時間が 0 になった時点。
// 純粋関数だけ。状態は書き換えず、新しい状態を返す。勝敗は時間切れの時点で指名した人が犯人かどうかだけで決まる。
import { THUMB_ZONE_TOP } from './constants.js';
import { toCamera } from './course.js';
import { sizeScaleOf } from './person-size.js';
import { project } from './perspective.js';
import { bodyRect, hiddenIds, paintRect } from './visibility.js';

/** 確定ボタンの位置（画面の座標。ゲーム画面の右下・操作域の上）。描画と当たり判定で共通 */
export const LOCK_BUTTON = Object.freeze({ x: 250, y: THUMB_ZONE_TOP - 74, w: 130, h: 60 });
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
 * 判定の時刻か：時間切れ、または確定してから CANCEL_SECONDS 秒たった（取り消さなかった）。確定は「すぐ判定」の早押し。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds'>} t
 * @returns {boolean}
 */
export function isJudgeTime(state, t) {
  const { locked, lockedAt } = state.player;
  return state.time >= t.roundSeconds || (locked && state.time - lockedAt >= CANCEL_SECONDS);
}

/**
 * 犯人を見抜いたことになっているか（判定の時刻に指名中の人が犯人）。
 * 確定していなくても、指名中の人がいれば時間切れで確定扱いにする。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {Pick<import('./types.js').Tunables, 'roundSeconds'>} t
 * @returns {boolean}
 */
export function isSpotted(state, t) {
  const culprit = state.people.find((p) => p.kind === 'culprit');
  return isJudgeTime(state, t) && culprit !== undefined && state.player.pick === culprit.id;
}

/**
 * 画面の点（sx, sy）にいる人の id（いなければ -1）。手前の人に隠れた人（visibility.js の hiddenIds）は選べず、他の人を隠すこともない。
 * まず絵の外形（paintRect：胴体の矩形を横へ PAINT_PAD 広げたもの。人の大きさの倍率つき）に点が入る人のうち最手前、なければ余裕（HIT_SLACK）を足し最小 44px 四方に広げた判定に入る最手前。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {number} sx
 * @param {number} sy
 * @returns {number}
 */
export function personAt(state, sx, sy) {
  const seen = visiblePeople(state);
  const hidden = hiddenIds(seen);
  let body = { id: -1, dz: Infinity };
  let hit = { id: -1, dz: Infinity };
  for (const p of seen) {
    if (hidden.has(p.id)) continue;
    if (inBody(p.paint, sx, sy) && p.dz < body.dz) body = p;
    if (inHit(p, sx, sy) && p.dz < hit.dz) hit = p;
  }
  return body.id >= 0 ? body.id : hit.id;
}

/**
 * タップした点が、手前の人に隠れた人（選べない人）の体に入っているか。手前の人が代わりに選ばれたときも、狙った人は選べなかったと分かるように使う。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {number} sx
 * @param {number} sy
 * @returns {boolean}
 */
function tappedHidden(state, sx, sy) {
  const seen = visiblePeople(state);
  const hidden = hiddenIds(seen);
  return seen.some((p) => hidden.has(p.id) && (inBody(p.paint, sx, sy) || inHit(p, sx, sy)));
}

/** 画面に映る人（前方距離・胴体の長方形・投影つき） @param {Readonly<import('./types.js').WorldState>} state */
function visiblePeople(state) {
  const eye = { s: state.player.z, x: state.player.x };
  const seen = [];
  for (const p of state.people) {
    const c = toCamera(state.course, eye, p.z, p.x);
    const s = project(c.x, c.dz);
    const zoom = sizeScaleOf(state.seed, p.id);
    const rect = s && bodyRect(c.x, c.dz, zoom);
    const paint = s && paintRect(c.x, c.dz, zoom);
    if (s && rect && paint) seen.push({ id: p.id, dz: c.dz, rect, paint, s });
  }
  return seen;
}

/** 点が絵の外形の長方形に入るか @param {import('./visibility.js').Rect} r @param {number} sx @param {number} sy */
const inBody = (r, sx, sy) => sx >= r.l && sx <= r.r && sy >= r.t && sy <= r.b;

/**
 * 余裕（HIT_SLACK）を足し、最小 44px 四方に広げた判定に点が入るか。
 * @param {{ rect: import('./visibility.js').Rect, paint: import('./visibility.js').Rect, s: { sx: number } }} p @param {number} sx @param {number} sy
 */
function inHit({ rect, s }, sx, sy) {
  const halfW = Math.max((rect.r - rect.l) / 2 + HIT_SLACK, HIT_MIN_HALF);
  const halfH = Math.max((rect.b - rect.t) / 2 + HIT_SLACK, HIT_MIN_HALF);
  return Math.abs(sx - s.sx) <= halfW && Math.abs(sy - (rect.t + rect.b) / 2) <= halfH;
}

/**
 * 人をタップしたときの、プレイヤーの変更分：選べたら pick。選べなかった、または狙った人が手前に隠れていた（手前の人が代わりに選ばれた）ときは、返事の印 tapMiss。
 * @param {Readonly<import('./types.js').WorldState>} state
 * @param {{ sx: number, sy: number }} tap
 * @returns {Partial<import('./types.js').Player>}
 */
function tapOutcome(state, tap) {
  const id = personAt(state, tap.sx, tap.sy);
  const why = /** @type {'hidden' | 'none'} */ (tappedHidden(state, tap.sx, tap.sy) ? 'hidden' : 'none');
  const miss = { tapMiss: { at: state.time, sx: tap.sx, sy: tap.sy, why } };
  if (id < 0) return miss;
  return why === 'hidden' ? { pick: id, ...miss } : { pick: id };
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
  return { ...state, player: { ...state.player, ...tapOutcome(state, tap) } };
}
