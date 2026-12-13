// 状態（WorldState）と調整値（Tunables）から、プレイ中 HUD の入力（HudModel）を作る純粋関数。
// 描画の層（ui-layout-hud.js の hudLayout）へ渡す値だけを決める。状態は読むだけで、書き換えない。
import { CAMERA, CLUE, FOOT, PERSON_BODY } from '../core/constants.js';
import { toCamera } from '../core/course.js';
import { focusHint } from '../core/focus-hint.js';
import { project } from '../core/perspective.js';
import { lineOfSight } from '../core/sight.js';

/** 点数の数え上がり：拾ってから、表示の数字が前の値から今の値へ数え上がる時間 [s] */
const COUNT_SECONDS = 0.4;

/**
 * 表示する点数。拾ってから COUNT_SECONDS の間は、前の値（点数 − 拾った点数）から今の値へ数え上げる。
 * 状態は書き換えない（描画だけで決める）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ value: number, counting: boolean }}
 */
export function countUp(state) {
  const { time, player, score } = state;
  const age = time - player.pickedAt;
  const counting = player.pickedAt >= 0 && age >= 0 && age < COUNT_SECONDS;
  if (!counting) return { value: score.points, counting: false };
  const before = score.points - player.pickedPoints;
  const value = Math.round(before + (player.pickedPoints * age) / COUNT_SECONDS);
  return { value, counting: true };
}

/**
 * 見抜きの割合（0〜1）。clue が clueSeconds に達したら 1。clueSeconds が 0 以下なら 1。
 * @param {number} clue 犯人にピントを合わせ続けた累計 [s]
 * @param {number} clueSeconds 見抜くのに必要な累計 [s]
 * @returns {number}
 */
export function clueRatio(clue, clueSeconds) {
  if (clueSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, clue / clueSeconds));
}

/**
 * 足の前後のずれを −1〜+1 に丸めた値（足の可動域 FOOT.range を 1 とする）
 * @param {number} footOffset [m]
 * @returns {number}
 */
function footRatio(footOffset) {
  return Math.max(-1, Math.min(1, footOffset / FOOT.range));
}

/** 手前の人にこの割合以上覆われた犯人は隠れている（tools/tune-vis.mjs の HIDDEN_RATIO と同じ値） */
const HIDDEN_RATIO = 0.6;

/**
 * 人の胴体の画面上の長方形（tools/tune-vis.mjs の bodyRect と同じ考え方）。画面の手前すぎると null。
 * @param {number} x カメラ基準の横位置 [m]
 * @param {number} dz 目からの前方距離 [m]
 * @returns {{ l: number, r: number, t: number, b: number } | null}
 */
function bodyRect(x, dz) {
  const f = project(x, dz);
  if (!f) return null;
  const w = PERSON_BODY.halfWidth * f.scale;
  return { l: f.sx - w, r: f.sx + w, t: f.sy - PERSON_BODY.height * f.scale, b: f.sy };
}

/** 2 つの長方形の重なりの面積 @param {{ l: number, r: number, t: number, b: number }} a @param {{ l: number, r: number, t: number, b: number }} b @returns {number} */
function overlap(a, b) {
  const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
  const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * 犯人より手前にいて、見えている人が、犯人の胴体の長方形を覆う面積の合計。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Person} culprit
 * @param {number} culpritDz 犯人までの前方距離 [m]
 * @param {{ l: number, r: number, t: number, b: number }} rect 犯人の胴体の長方形
 * @returns {number}
 */
function coveredBy(state, culprit, culpritDz, rect) {
  const { player, people, course } = state;
  const eye = { s: player.z, x: player.x };
  let covered = 0;
  for (const p of people) {
    if (p === culprit) continue;
    const c = toCamera(course, eye, p.z, p.x);
    const r = c.dz >= CAMERA.near && c.dz < culpritDz ? bodyRect(c.x, c.dz) : null;
    if (r && lineOfSight(course, eye, p.z, p.x)) covered += overlap(rect, r);
  }
  return covered;
}

/**
 * 画面で見えている犯人までの前方距離 [m]。壁に遮られている・手前の人に覆われている・CLUE.range より遠い・
 * 近すぎるときは null（プレイヤーが知らないはずの距離を漏らさない）。
 * 注意：これはヒント表示だけの判定。見抜き（sim.js の clueGain）は壁や手前の人の覆いを見ず、距離とピントのずれだけで決める（仕様。
 * 隠れていてもピントが合えば見抜きは進む）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {number | null}
 */
function visibleCulpritDz(state) {
  const { player, people, course } = state;
  const eye = { s: player.z, x: player.x };
  const culprit = people.find((p) => p.kind === 'culprit');
  if (!culprit) return null;
  const cam = toCamera(course, eye, culprit.z, culprit.x);
  if (cam.dz < CAMERA.near || cam.dz > CLUE.range) return null;
  const rect = bodyRect(cam.x, cam.dz);
  if (!rect || !lineOfSight(course, eye, culprit.z, culprit.x)) return null;
  const covered = coveredBy(state, culprit, cam.dz, rect);
  const area = (rect.r - rect.l) * (rect.b - rect.t);
  return covered < HIDDEN_RATIO * area ? cam.dz : null;
}

/**
 * ピントの合い具合ヒント（band・direction）。見えている犯人の距離だけを focusHint に渡し、
 * 見えない・遠いときは dz を null にして none にする。状態は読むだけで書き換えない。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @returns {{ band: import('../core/focus-hint.js').FocusBand, direction: import('../core/focus-hint.js').FocusDirection }}
 */
function hintOf(state) {
  const { band, direction } = focusHint({ dz: visibleCulpritDz(state), focus: state.player.focus });
  return { band, direction };
}

/**
 * プレイ中 HUD の入力を作る。hudLayout の m に渡す値（残り秒は小数のまま。切り上げは配置の層）。
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').Tunables} tunables
 * @returns {import('./ui-layout-hud.js').HudModel}
 */
export function buildHudModel(state, tunables) {
  const { player, score } = state;
  return {
    round: score.round,
    secondsLeft: Math.max(0, tunables.roundSeconds - state.time),
    stepsLeft: Math.max(0, tunables.stepLimit - player.stepped),
    stepLimit: tunables.stepLimit,
    points: countUp(state).value,
    items: score.items,
    itemGoal: tunables.itemGoal,
    boosted: score.items >= tunables.itemGoal,
    clue: clueRatio(player.clue, tunables.clueSeconds),
    footOffset: footRatio(player.footOffset),
    focus: player.focus,
    hint: hintOf(state),
  };
}
