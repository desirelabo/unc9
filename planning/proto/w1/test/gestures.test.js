// スワイプの向きの判定（classifyDrag）とキー操作を確かめる
import { describe, expect, it } from 'vitest';
import { attachKeys, classifyDrag } from '../src/input/gestures.js';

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

describe('attachKeys（矢印キー）', () => {
  it('← → で sidestep、↑ ↓ で nudgeFocus を送り、解除すると送らない', () => {
    const target = new EventTarget();
    const sent = [];
    const detach = attachKeys(target, (a) => sent.push(a));
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a']) {
      target.dispatchEvent(Object.assign(new Event('keydown'), { key }));
    }
    expect(sent).toEqual([
      { type: 'sidestep', dir: -1 },
      { type: 'sidestep', dir: 1 },
      { type: 'nudgeFocus', delta: 0.5 },
      { type: 'nudgeFocus', delta: -0.5 },
    ]);
    detach();
    target.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowLeft' }));
    expect(sent).toHaveLength(4);
  });
});
