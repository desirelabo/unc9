// 結果画面（白地か黒地に字）。状態を読むだけで、描くだけの層。
// 3 段で描く：配置（resultLayout が描画リストを作る）→ 描画（drawItems）→ 偽物の絵（drawFakeIn を配置の slot に）。
import { DEFAULT_TUNABLES } from '../core/constants.js';
import { canRestart } from '../core/rules.js';
import { mimicKindOf } from '../core/state.js';
import { FAKE_HINT, drawFakeIn } from './result-fake.js';
import { resultLayout } from './ui-layout.js';
import { drawItems } from './ui-draw.js';

/** やり直しのボタンは、配置の描画リストの最後の 2 項目（地の四角と、その上の字）。受付の前はこの 2 つを外す */
const BUTTON_ITEM_COUNT = 2;

/**
 * 結果画面を描く。やり直しを受け付けるまではボタンを出さない。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Readonly<import('../core/types.js').WorldState>} state
 */
export function drawResult(ctx, state) {
  const kind = mimicKindOf(state.seed);
  const items = resultLayout(modelOf(state, kind));
  ctx.save();
  ctx.filter = 'none'; // 前の描画の ぼかし を引きずらない
  drawItems(ctx, canRestart(state) ? items : items.slice(0, -BUTTON_ITEM_COUNT));
  const slot = items.find(isFakeSlot);
  if (slot) drawFakeIn(ctx, kind, slot);
  ctx.restore();
}

/**
 * 配置の入力（結果の状態から）。itemGoal は既定の調整値（drawResult は調整値を受け取らない）
 * @param {Readonly<import('../core/types.js').WorldState>} state
 * @param {import('../core/types.js').ItemKind} fakeKind このラウンドの偽物の種類
 * @returns {import('./ui-layout-result.js').ResultModel}
 */
function modelOf(state, fakeKind) {
  return /** @type {import('./ui-layout-result.js').ResultModel} */ ({
    reason: state.score.reason,
    round: state.score.round,
    points: state.score.points,
    items: state.score.items,
    itemGoal: DEFAULT_TUNABLES.itemGoal,
    fakeHint: FAKE_HINT[fakeKind],
  });
}

/**
 * 配置の偽物の場所（名前が 'fake' の slot）か
 * @param {import('./ui-draw.js').DrawItem} item
 * @returns {item is Extract<import('./ui-draw.js').DrawItem, { kind: 'slot' }>}
 */
function isFakeSlot(item) {
  return item.kind === 'slot' && item.name === 'fake';
}
