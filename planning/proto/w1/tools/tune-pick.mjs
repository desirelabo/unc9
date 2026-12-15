// 模擬プレイヤーの「指名」と「待ち」の方針（tune-bot.mjs から呼ぶ）。実プレイと同じ入口（tapAt・speedTo）だけを使う。
//  - 待ち（wait）：犯人を見つけたあと追い越したら、速さレバーを下限へ下げて、抜き返されるのを待つ。抜き返されたら元に戻す。
//  - 指名（designate）：指名の時間に入ったら、見つけた犯人が見えていればその人をタップして確定する。
//    時間切れ直前まで見つからなければ、見えている人から当てずっぽうに 1 人（実プレイの最後の悪あがき）。
import { BRAKE } from '../src/core/constants.js';
import { toCamera } from '../src/core/course.js';
import { LOCK_BUTTON, canDesignate } from '../src/core/designate.js';
import { sizeScaleOf } from '../src/core/person-size.js';
import { bodyRect } from '../src/core/visibility.js';

/** 時間切れの何秒前から、見つからなくても当てずっぽうに指名するか [s] */
const GUESS_SECONDS = 2;

/** 画面で人の胴体の中心（タップする点）。映らなければ null @param {import('../src/core/types.js').WorldState} s @param {import('../src/core/types.js').Person} p */
function tapPoint(s, p) {
  const c = toCamera(s.course, { s: s.player.z, x: s.player.x }, p.z, p.x);
  const r = bodyRect(c.x, c.dz, sizeScaleOf(s.seed, p.id));
  return r ? { sx: (r.l + r.r) / 2, sy: (r.t + r.b) / 2 } : null;
}

/**
 * 速さレバーの Action。見つけた犯人を追い越して後ろにいる間は下限、それ以外は 1（変わらないときは null）。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {boolean} found 犯人を見つけているか
 * @returns {import('../src/core/types.js').Action | null}
 */
export function waitAction(s, found) {
  const culprit = s.people.find((p) => p.kind === 'culprit');
  const behind = found && culprit !== undefined && culprit.z < s.player.z;
  const level = behind ? BRAKE.min : 1;
  return s.player.speedLevel === level ? null : { type: 'speedTo', level };
}

/** @param {import('../src/core/types.js').WorldState} s @param {import('../src/core/types.js').Person} p @returns {import('../src/core/types.js').Action[]} */
function tapOn(s, p) {
  const at = p ? tapPoint(s, p) : null;
  return at ? [{ type: 'tapAt', ...at }] : [];
}

/** 確定ボタンを押す Action */
const lockTap = () => [
  { type: 'tapAt', sx: LOCK_BUTTON.x + LOCK_BUTTON.w / 2, sy: LOCK_BUTTON.y + LOCK_BUTTON.h / 2 },
];

/**
 * 指名と確定の Action（指名できる間だけ）。見つけた犯人が見えていれば、その人を指名して確定する。
 * 見つからないまま時間切れ直前になったら、見えている人から当てずっぽうに 1 人。
 * @param {import('../src/core/types.js').WorldState} s
 * @param {import('../src/core/types.js').Tunables} t
 * @param {{ found: boolean, seenPeople: Set<number>, rnd: () => number }} brain
 * @returns {import('../src/core/types.js').Action[]}
 */
export function designateActions(s, t, brain) {
  if (!canDesignate(s, t)) return [];
  const culprit = s.people.find((p) => p.kind === 'culprit');
  const sure = brain.found && culprit !== undefined && brain.seenPeople.has(culprit.id);
  const late = s.time >= t.roundSeconds - GUESS_SECONDS;
  const { pick } = s.player;
  if (sure) return pick === culprit.id ? lockTap() : tapOn(s, culprit);
  if (!late) return [];
  if (pick >= 0) return lockTap();
  const ids = [...brain.seenPeople];
  return ids.length > 0
    ? tapOn(
        s,
        s.people.find((q) => q.id === ids[Math.floor(brain.rnd() * ids.length)]),
      )
    : [];
}
