// 結果画面（白地か黒地に字）。状態を読むだけで、描くだけの層。
// 3 段で描く：配置（resultLayout が描画リストを作る）→ 描画（drawItems）→ 偽物の絵（drawFakeIn を配置の slot に）。
import { DEFAULT_TUNABLES } from '../../core/constants.js';
import { restartWait } from '../../core/rules.js';
import { mimicKindOf } from '../../core/state.js';
import { FAKE_HINT, drawFakeIn, drawSoleIn } from './result-fake.js';
import { UI_COLOR } from '../ui/ui-tokens.js';
import { resultLayout } from '../ui/ui-layout.js';
import { drawItems } from '../ui/ui-draw.js';
import { culpritIdOf, resultElapsed, resultFaceItems } from './result-faces.js';

/**
 * 結果画面を描く。やり直しを受け付けるまでは、ボタンを中抜きの「あと N 秒」で出す（押せないと分かる）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} [tunables] 省略時は既定の調整値（指名の有無の判断に使う）
 * @param {number | null} [nowMs] 今の時刻 [ms]（顔の組み立ての経過に使う。省略時は performance.now()。null なら顔は完成済みで出す＝種明かしのあと二重に組み立てない）
 */
export function drawResult(ctx, state, tunables = DEFAULT_TUNABLES, nowMs = performance.now()) {
  const kind = mimicKindOf(state.seed);
  const items = resultLayout({ ...modelOf(state, kind, tunables), wait: restartWait(state) });
  ctx.save();
  ctx.filter = 'none'; // 前の描画の ぼかし を引きずらない
  drawItems(ctx, items);
  drawFaces(ctx, state, items, nowMs);
  const slot = items.find(isFakeSlot);
  if (slot) drawFakeIn(ctx, kind, slot);
  const sole = items.find((it) => it.kind === 'slot' && it.name === 'sole');
  if (sole && sole.kind === 'slot') {
    // 次へ進む結果（見抜いた）は白地に黒、それ以外は黒地に白（配置の配色と同じ）
    const next = state.score.reason === 'spotted';
    drawSoleIn(
      ctx,
      sole,
      next ? { fg: UI_COLOR.ink, bg: UI_COLOR.paper } : { fg: UI_COLOR.paper, bg: UI_COLOR.ink },
    );
  }
  ctx.restore();
}

/**
 * 指名した人と犯人の顔（配置の face-* の slot に）。verdict が無いときは何も描かない
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../ui/ui-draw.js').DrawItem[]} items 配置の描画リスト
 * @param {number | null} nowMs 顔の組み立ての時刻（null なら完成済み）
 */
function drawFaces(ctx, state, items, nowMs) {
  const slots = items.filter((it) => it.kind === 'slot' && it.name.startsWith('face-'));
  if (slots.length === 0) return;
  const id = `${state.seed}:${state.score.round}:${state.score.points}:${state.player.pick}`;
  const verdict = slots.length === 2 ? 'wrong' : state.player.pick < 0 ? 'none' : 'correct';
  drawItems(
    ctx,
    resultFaceItems({
      seed: state.seed,
      round: state.score.round,
      pickId: state.player.pick,
      culpritId: culpritIdOf(state.people),
      verdict,
      slots,
      elapsed: nowMs === null ? Infinity : resultElapsed(id, nowMs),
    }),
  );
}

/**
 * 配置の入力（結果の状態から）。itemGoal は既定の調整値（drawResult は調整値を受け取らない）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {import('../../core/types.js').ItemKind} fakeKind このラウンドの偽物の種類
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 * @returns {import('../ui/ui-layout-result.js').ResultModel}
 */
function modelOf(state, fakeKind, tunables) {
  return /** @type {import('../ui/ui-layout-result.js').ResultModel} */ ({
    reason: state.score.reason,
    round: state.score.round,
    points: state.score.points,
    bonus: state.score.bonus ?? 0,
    items: state.score.items,
    itemGoal: DEFAULT_TUNABLES.itemGoal,
    fakeHint: FAKE_HINT[fakeKind],
    verdict: verdictOf(state, tunables),
  });
}

/**
 * 指名の正誤。指名なし（designateSeconds が 0）・踏みすぎ・犯人が見つからないときは undefined（従来の表示）。
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'designateSeconds'>} tunables
 * @returns {import('../ui/ui-layout-result.js').Verdict | undefined}
 */
export function verdictOf(state, tunables) {
  if (!(tunables.designateSeconds > 0) || state.score.reason === 'stepped') return undefined;
  const culprit = state.people.find((p) => p.kind === 'culprit');
  if (!culprit) return undefined;
  if (state.player.pick < 0) return 'none';
  return state.player.pick === culprit.id ? 'correct' : 'wrong';
}

/**
 * 配置の偽物の場所（名前が 'fake' の slot）か
 * @param {import('../ui/ui-draw.js').DrawItem} item
 * @returns {item is Extract<import('../ui/ui-draw.js').DrawItem, { kind: 'slot' }>}
 */
function isFakeSlot(item) {
  return item.kind === 'slot' && item.name === 'fake';
}
