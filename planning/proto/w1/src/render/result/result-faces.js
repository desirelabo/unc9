// 結果画面の顔（福笑い）：指名した人と本物の犯人を、配置の slot（face-picked・face-culprit）に組み立てる。
// ハズレ＝2 人（困った・悲しい／ニヤリ）、当たり＝犯人 1 人（驚き・ニヤリ）、指名なし＝犯人だけ。顔は seed と人の番号だけから作る（kind は犯人を探すためにだけ読む）。
// 進み具合は純関数（経過秒を引数に取る）。最初に描いた時刻からの経過は resultElapsed が持つ（決定論でなくてよい）。
import { expressionFor, faceOf } from '../../core/face.js';
import { cachedFaceItems } from '../face/face-cache.js';
import { motionProgress } from '../shared/motion-pref.js';
import { rc as box } from '../ui/ui-parts.js';
import { GRID, MOTION } from '../ui/ui-tokens.js';

/** @typedef {import('../ui/ui-draw.js').DrawItem} DrawItem */
/** @typedef {Extract<DrawItem, { kind: 'slot' }>} Slot */

const MS = 1000;
/** 顔の枠の上の余白 [px]（髪が札にかからないように、顔を下げる） */
const PAD_TOP = GRID * 6;
/** 描かれていない間がこれを超えたら、次に描いたときを最初とみなす [ms] */
const RESET_MS = MOTION.montageResult;
/** @type {{ key: string, at: number, last: number }} */
let seen = { key: '', at: 0, last: 0 };

/**
 * 結果画面を最初に描いてからの経過秒。key が変わるか、しばらく描かれなかったら 0 から数え直す
 * @param {string} key @param {number} nowMs
 * @returns {number}
 */
export function resultElapsed(key, nowMs) {
  if (key !== seen.key || nowMs - seen.last > RESET_MS) seen = { key, at: nowMs, last: nowMs };
  seen.last = nowMs;
  return Math.max(0, (nowMs - seen.at) / MS);
}

/**
 * i 番目（0 から）の顔の進み具合。n 人が MOTION.montageResult で全員そろうよう、MOTION.montageStagger ずつ遅らせる。動きを減らす設定なら 1
 * @param {number} elapsed 経過秒 @param {number} i @param {number} n
 * @returns {number}
 */
export function faceProgress(elapsed, i, n) {
  const stagger = MOTION.montageStagger / MS;
  const span = Math.max(MOTION.montageResult / MS - stagger * (n - 1), Number.EPSILON);
  const raw = (elapsed - stagger * i) / span;
  return motionProgress(raw === Infinity ? 1 : raw); // Infinity ＝完成済み（種明かしのあと）
}

/**
 * 犯人の人物の番号（いなければ -1）。kind を使うのはここだけ
 * @param {readonly { id: number, kind: string }[]} people
 * @returns {number}
 */
export const culpritIdOf = (people) => people.find((p) => p.kind === 'culprit')?.id ?? -1;

/** 上に余白を足した顔の枠 @param {Slot} s */
const padTop = (s) => ({ x: s.x, y: s.y + PAD_TOP, w: s.w, h: s.h - PAD_TOP });

/**
 * 結果の顔の描画リスト。slots に face-* が無ければ（verdict なしの結果）空
 * @param {{ seed: number, round?: number, pickId: number, culpritId: number, verdict: 'correct' | 'wrong' | 'none' | undefined, slots: readonly DrawItem[], elapsed: number }} a
 * @returns {DrawItem[]}
 */
export function resultFaceItems({ seed, round = 0, pickId, culpritId, verdict, slots, elapsed }) {
  if (!verdict || culpritId < 0) return [];
  const missed = verdict === 'wrong';
  const plan = [
    ...(missed ? [{ name: 'face-picked', id: pickId, outcome: /** @type {const} */ ('picked-miss') }] : []),
    {
      name: 'face-culprit',
      id: culpritId,
      outcome: verdict === 'correct' ? /** @type {const} */ ('hit') : /** @type {const} */ ('culprit-miss'),
    },
  ];
  return plan.flatMap((f, i) => {
    const slot = /** @type {Slot | undefined} */ (slots.find((s) => s.kind === 'slot' && s.name === f.name));
    if (!slot) return [];
    const progress = faceProgress(elapsed, i, plan.length);
    const expression = expressionFor(seed, f.id, f.outcome);
    return [
      box([slot.x, slot.y], [slot.w, slot.h], { fill: 'plate' }),
      ...cachedFaceItems(
        { round: `${seed}:${round}`, seed, id: f.id, expression },
        faceOf(seed, f.id),
        padTop(slot),
        progress,
      ),
    ];
  });
}
