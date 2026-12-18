// 結果の「種明かし」：ゲーム終了の瞬間の画面（人の配置・視点・ピント）のまま、人波が割れて、指名した人と本物の犯人の顔が頭の位置で確定していく。
// 別画面に切り替えず、drawScene を拡大・平行移動した ctx で描き、顔はその変換後の頭の位置に重ねる（顔は拡大しても鮮明）。経過秒は state.time − score.endedAt。
// 状態は読むだけ。閃光・揺れは無い。動きを減らす設定では、避けきった配置と顔の完成形をそのまま見せる。
import { expressionFor, faceOf } from '../../core/face.js';
import { faceItems } from '../face/face-parts.js';
import { motionProgress, reduceMotion } from '../shared/motion-pref.js';
import { verdictOf } from './result.js';
import { culpritIdOf } from './result-faces.js';
import { IDENTITY, T, revealHead, seg, viewAt } from './reveal-camera.js';
import { revealState } from './reveal-state.js';
import { drawScene } from '../scene.js';
import { drawItems } from '../ui/ui-draw.js';
import { rc as box, scrim, tx as label } from '../ui/ui-parts.js';
import { tipLayout } from '../ui/ui-layout-tips.js';
import { GRID } from '../ui/ui-tokens.js';

/** 顔の半径は頭の円の半径の何倍か（髪が頭の円を覆うくらい） */
const FACE_FIT = 1.35;
/** 顔の札の大きさ。結果カードに切り替える直前の暗幕の長さ [s]（2 段） */
const TAG = Object.freeze({ w: GRID * 28, h: GRID * 6, gap: GRID * 2 });
const VEIL_SECONDS = 0.15;

/**
 * 種明かしをするか（指名の正誤が出る結果だけ）。しない（踏みすぎ・指名の仕組みなし・犯人なし・プレイ中）は null
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 * @returns {{ pickId: number, culpritId: number, verdict: 'correct' | 'wrong' | 'none' } | null}
 */
export function revealPlan(state, tunables) {
  if (state.phase !== 'result') return null;
  const verdict = verdictOf(state, tunables);
  return verdict ? { pickId: state.player.pick, culpritId: culpritIdOf(state.people), verdict } : null;
}

/** 結果が出てからの経過秒（state.time − endedAt） @param {Readonly<import('../../core/types.js').WorldState>} state */
export const revealTime = (state) =>
  state.score.endedAt < 0 ? 0 : Math.max(0, state.time - state.score.endedAt);

/** 種明かしの長さ [s]（動きを減らす設定なら短く、完成形を見せるだけ。ただし 1 面はヒント 3 枚を見せるため通常と同じ） @param {Readonly<import('../../core/types.js').WorldState>} [state] */
export const revealDuration = (state) => (reduceMotion() && state?.score.round !== 1 ? T.endReduced : T.end);

/**
 * 種明かしの最中か（この間は結果カードを出さない）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 */
export const revealActive = (state, tunables) =>
  revealPlan(state, tunables) !== null && revealTime(state) < revealDuration(state);

/**
 * 種明かしが終わって結果カードを出してよいか（種明かしが無い結果は常に true）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 */
export const revealDone = (state, tunables) => state.phase === 'result' && !revealActive(state, tunables);

/**
 * 顔の一覧（指名した人 → 犯人の順）：番号・表情の結果・組み立ての進み具合・札
 * @param {NonNullable<ReturnType<typeof revealPlan>>} plan @param {number} t
 */
export function revealFaces(plan, t) {
  const miss = plan.verdict === 'wrong';
  const culpritOutcome = plan.verdict === 'correct' ? 'hit' : 'culprit-miss';
  const culprit = {
    id: plan.culpritId,
    outcome: culpritOutcome,
    progress: motionProgress(seg(t, miss ? T.culpritFace : T.hitFace)),
    started: reduceMotion() || t >= (miss ? T.culpritFace[0] : T.hitZoom[0]),
    tag: plan.verdict === 'correct' ? '犯人（一致）' : '本当の犯人',
  };
  if (!miss) return [culprit];
  const picked = {
    id: plan.pickId,
    outcome: 'picked-miss',
    progress: motionProgress(seg(t, T.pickFace)),
    started: reduceMotion() || t >= T.pickZoom[0],
    tag: '指名した人',
  };
  return [picked, culprit];
}

/**
 * 顔 1 つ（福笑い）と札を、変換後の頭の位置に描く。頭の円の中心・半径は view で画面に写したもの
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {{ head: { x: number, y: number, r: number }, view: import('./reveal-camera.js').View }} at 頭の位置と、画面の変換
 * @param {ReturnType<typeof revealFaces>[number]} f
 */
function drawFace(ctx, state, { head, view }, f) {
  const [cx, cy, R] = [view.k * head.x + view.tx, view.k * head.y + view.ty, view.k * head.r * FACE_FIT];
  if (!(R >= 1) || !Number.isFinite(cx + cy)) return;
  const side = R * 2.7;
  const items = faceItems(
    faceOf(state.seed, f.id),
    expressionFor(state.seed, f.id, /** @type {'picked-miss' | 'hit' | 'culprit-miss'} */ (f.outcome)),
    { x: cx - side / 2, y: cy - side / 2, w: side, h: side },
    f.progress,
  );
  if (f.progress >= 1) {
    const [tx, ty] = [cx - TAG.w / 2, cy + R * 1.5 + TAG.gap];
    items.push(box([tx, ty], [TAG.w, TAG.h], { fill: 'ink' }));
    items.push(label(cx, ty + TAG.h / 2, f.tag, { font: 'labelBold', color: 'paper', align: 'center' }));
  }
  drawItems(ctx, items);
}

/**
 * 時刻 t の画面の変換（動きを減らす設定・終わったあとは変換なし）
 * @param {NonNullable<ReturnType<typeof revealPlan>>} plan @param {number} t
 * @param {Map<number, { x: number, y: number, r: number }>} heads
 */
function viewOf(plan, t, heads) {
  if (reduceMotion() || t >= revealDuration()) return IDENTITY;
  const pick = plan.verdict === 'wrong' ? (heads.get(plan.pickId) ?? null) : null;
  return viewAt(t, pick, heads.get(plan.culpritId) ?? null);
}

/**
 * 種明かしの画面（結果の間は drawScene の代わりにこれを呼ぶ）。種明かしが無い結果・終わったあとは、終了時の画面のまま（drawScene と同じ）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').Tunables} tunables
 */
export function drawReveal(ctx, state, tunables) {
  const plan = revealPlan(state, tunables);
  if (!plan || plan.culpritId < 0) return drawScene(ctx, state, tunables);
  const t = revealTime(state);
  const parted = revealState(state, t);
  const heads = new Map(revealFaces(plan, t).map((f) => [f.id, revealHead(parted, tunables, f.id)]));
  const view = viewOf(plan, t, heads);
  ctx.save();
  ctx.translate(view.tx, view.ty);
  ctx.scale(view.k, view.k);
  drawScene(ctx, parted, tunables);
  ctx.restore();
  for (const f of revealFaces(plan, t)) {
    const head = heads.get(f.id);
    if (head && f.started) drawFace(ctx, parted, { head, view }, f);
  }
  drawTips(ctx, state, t);
  drawVeil(ctx, state, t);
}

/**
 * 1 面の結果の種明かし（動きを減らす設定でない）のあいだだけ、下帯にヒントを 1 秒ごとに 1 枚出す（2 面以降は出さない）。動きを減らす設定でも出す（フェードインだけ止める）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state @param {number} t
 */
function drawTips(ctx, state, t) {
  if (state.score.round !== 1) return;
  const items = tipLayout(t, reduceMotion());
  if (items.length > 0) drawItems(ctx, items);
}

/**
 * 結果カードへ切り替える直前、カードの地の色を 2 段で重ねてなじませる（0.15 秒ずつ。点滅にならない）
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state @param {number} t
 */
function drawVeil(ctx, state, t) {
  const left = revealDuration(state) - t;
  if (left <= 0 || left > VEIL_SECONDS * 2) return;
  drawItems(
    ctx,
    scrim(state.score.reason === 'spotted' ? 'light' : 'dark', left > VEIL_SECONDS ? 'half' : 'mid'),
  );
}
