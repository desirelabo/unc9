// スワイプの向きの判定（classifyDrag）、焦点の動き（focusAfterDrag）、キー操作を確かめる
import { describe, expect, it } from 'vitest';
import { attachKeys, classifyDrag, focusAfterDrag } from '../src/input/gestures.js';
import { FOCUS } from '../src/core/constants.js';

describe('classifyDrag（押して離すまでの動きの分類）', () => {
  it('右に 30px 以上で縦より大きければ right', () => {
    expect(classifyDrag(40, 10)).toBe('right');
  });
  it('左に 30px 以上で縦より大きければ left', () => {
    expect(classifyDrag(-40, -10)).toBe('left');
  });
  it('横が 30px 未満なら right/left にならない', () => {
    expect(classifyDrag(29, 0)).toBe('focus');
    expect(classifyDrag(-29, 0)).toBe('focus');
  });
  it('縦が大きければ focus', () => {
    expect(classifyDrag(50, 80)).toBe('focus');
    expect(classifyDrag(0, -60)).toBe('focus');
  });
  it('ほとんど動かなければ tap', () => {
    expect(classifyDrag(2, 3)).toBe('tap');
  });
});

describe('focusAfterDrag（縦の動きを焦点の変化に変える。1/距離 の比例）', () => {
  it('同じ 40px でも、焦点 1m 付近の変化は焦点 8m 付近の変化より小さい（上下どちらも）', () => {
    const nearUp = Math.abs(focusAfterDrag(1, -40) - 1);
    const farUp = Math.abs(focusAfterDrag(8, -40) - 8);
    const nearDown = Math.abs(focusAfterDrag(1, 40) - 1);
    const farDown = Math.abs(focusAfterDrag(8, 40) - 8);
    expect(nearUp).toBeLessThan(farUp);
    expect(nearDown).toBeLessThan(farDown);
  });
  it('上へ動かす（dy が負）と遠くなり、下へ動かすと近くなる', () => {
    expect(focusAfterDrag(2, -40)).toBeGreaterThan(2);
    expect(focusAfterDrag(2, 40)).toBeLessThan(2);
  });
  it('動かさなければ焦点は変わらない', () => {
    expect(focusAfterDrag(3, 0)).toBeCloseTo(3);
  });
  it('大きく動かしても FOCUS の範囲を超えない', () => {
    expect(focusAfterDrag(2, -100000)).toBeCloseTo(FOCUS.max);
    expect(focusAfterDrag(2, 100000)).toBeCloseTo(FOCUS.min);
    expect(focusAfterDrag(FOCUS.max, -1)).toBeLessThanOrEqual(FOCUS.max + 1e-9);
    expect(focusAfterDrag(FOCUS.min, 1)).toBeGreaterThanOrEqual(FOCUS.min - 1e-9);
  });
});

describe('attachKeys（矢印キー）', () => {
  it('← → で sidestep、↑ ↓ で焦点を focusAfterDrag どおりに setFocus し、解除すると送らない', () => {
    const target = new EventTarget();
    const sent = [];
    const state = { player: { focus: 2 } };
    const detach = attachKeys(
      target,
      (a) => sent.push(a),
      () => state,
    );
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a']) {
      target.dispatchEvent(Object.assign(new Event('keydown'), { key }));
    }
    expect(sent).toHaveLength(4);
    expect(sent[0]).toEqual({ type: 'sidestep', dir: -1 });
    expect(sent[1]).toEqual({ type: 'sidestep', dir: 1 });
    expect(sent[2].type).toBe('setFocus');
    expect(sent[2].focus).toBeCloseTo(focusAfterDrag(2, -40));
    expect(sent[2].focus).toBeGreaterThan(2);
    expect(sent[3].type).toBe('setFocus');
    expect(sent[3].focus).toBeCloseTo(focusAfterDrag(2, 40));
    expect(sent[3].focus).toBeLessThan(2);
    detach();
    target.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowLeft' }));
    expect(sent).toHaveLength(4);
  });
});
