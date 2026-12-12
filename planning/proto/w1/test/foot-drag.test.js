// 【T65】画面の領域で縦ドラッグの意味を分ける。上 3/4（ゲーム画面）は足の前後、下 1/4（操作域）はピント。
// W/S キーで足の前後。指を離す・キーを離すと足は基準（0）へ戻る。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachGestures, DRAG_PX_PER_M } from '../src/input/gestures.js';
import { attachFootKeys, FOOT_DRAG_PX_PER_M } from '../src/input/press.js';
import { FOCUS, FOOT, THUMB_ZONE_TOP } from '../src/core/constants.js';

/** 押す・動かす・離すを模した偽のキャンバス（実際の描画はしない）。rect は縮小後の大きさ */
function fakeCanvas(rect = { left: 0, top: 0, width: 390, height: 844 }) {
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => rect;
  canvas.setPointerCapture = () => {};
  return canvas;
}
/** @param {string} type @param {number} x @param {number} y */
const pointer = (type, x, y) =>
  Object.assign(new Event(type), { button: 0, pointerId: 1, clientX: x, clientY: y });

/** 偽のキーイベント。repeat は長押しの繰り返し */
const key = (type, k, repeat = false) => Object.assign(new Event(type), { key: k, repeat });

/** 押したまま指を (x, y) まで動かす */
const move = (canvas, x, y) => canvas.dispatchEvent(pointer('pointermove', x, y));

describe('足の前後（ゲーム画面の縦ドラッグ）と焦点（操作域の縦ドラッグ）', () => {
  /** @returns {{ canvas: EventTarget, sent: any[], detach: () => void }} */
  function setup() {
    vi.stubGlobal('window', new EventTarget());
    const canvas = fakeCanvas();
    const sent = [];
    const detach = attachGestures(
      canvas,
      (a) => sent.push(a),
      () => ({ phase: 'playing', player: { focus: 2, targetX: 0.3, footTarget: 0 } }),
    );
    return { canvas, sent, detach };
  }
  afterEach(() => vi.unstubAllGlobals());

  const footSent = (sent) => sent.filter((a) => a.type === 'footTo');
  const focusSent = (sent) => sent.filter((a) => a.type === 'setFocus');

  it('(a) ゲーム画面で上へ 75px ドラッグすると、足を前へ 0.25m（footTo 0.25）送る', () => {
    const { canvas, sent, detach } = setup();
    const y0 = 500;
    canvas.dispatchEvent(pointer('pointerdown', 100, y0));
    move(canvas, 100, y0 - 75);
    expect(footSent(sent).at(-1).offset).toBeCloseTo(0.25, 9);
    expect(focusSent(sent)).toHaveLength(0);
    detach();
  });

  it('(b) 指を離すと、足の前後を基準へ戻す（footTo 0）', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    move(canvas, 100, 425);
    canvas.dispatchEvent(pointer('pointerup', 100, 425));
    expect(sent.at(-1)).toEqual({ type: 'footTo', offset: 0 });
    detach();
  });

  it('(b) pointercancel でも、足の前後を基準へ戻す（footTo 0）', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    move(canvas, 100, 425);
    canvas.dispatchEvent(pointer('pointercancel', 100, 425));
    expect(sent.at(-1)).toEqual({ type: 'footTo', offset: 0 });
    detach();
  });

  it('(b) 足を動かさなかった押し（タップ）では、離しても footTo を送らない', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    canvas.dispatchEvent(pointer('pointerup', 100, 500));
    expect(footSent(sent)).toHaveLength(0);
    detach();
  });

  it('(c) 操作域（下 1/4）で上へ FOCUS.ringPxPerEfold px ドラッグすると、焦点が e 倍（setFocus）になる', () => {
    const { canvas, sent, detach } = setup();
    const y0 = THUMB_ZONE_TOP + 100;
    canvas.dispatchEvent(pointer('pointerdown', 100, y0));
    move(canvas, 100, y0 - FOCUS.ringPxPerEfold);
    expect(focusSent(sent).at(-1).focus).toBeCloseTo(2 * Math.E, 9);
    expect(footSent(sent)).toHaveLength(0);
    detach();
  });

  it('(d) ゲーム画面の縦ドラッグでは焦点は変わらない', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    move(canvas, 100, 300);
    expect(focusSent(sent)).toHaveLength(0);
    detach();
  });

  it('(d) 操作域の縦ドラッグでは footTo を送らない（離したときの footTo 0 も送らない）', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, THUMB_ZONE_TOP + 100));
    move(canvas, 100, THUMB_ZONE_TOP - 50);
    canvas.dispatchEvent(pointer('pointerup', 100, THUMB_ZONE_TOP - 50));
    expect(footSent(sent)).toHaveLength(0);
    detach();
  });

  it('(e) 横ドラッグは、ゲーム画面でも操作域でも moveTo になる', () => {
    for (const y0 of [500, THUMB_ZONE_TOP + 100]) {
      const { canvas, sent, detach } = setup();
      canvas.dispatchEvent(pointer('pointerdown', 100, y0));
      move(canvas, 100 + DRAG_PX_PER_M, y0);
      expect(sent.at(-1)).toEqual({ type: 'moveTo', x: 0.3 + 1 });
      expect(footSent(sent)).toHaveLength(0);
      detach();
    }
  });

  it('足の前後は FOOT_DRAG_PX_PER_M（300px で 1m）で動き、押し始めの足の位置から続く', () => {
    vi.stubGlobal('window', new EventTarget());
    const canvas = fakeCanvas();
    const sent = [];
    const detach = attachGestures(
      canvas,
      (a) => sent.push(a),
      () => ({ phase: 'playing', player: { focus: 2, targetX: 0, footTarget: 0.1 } }),
    );
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    move(canvas, 100, 500 - FOOT_DRAG_PX_PER_M / 2);
    expect(footSent(sent).at(-1).offset).toBeCloseTo(0.1 + 0.5, 9);
    detach();
    vi.unstubAllGlobals();
  });
});

describe('attachFootKeys（W・S キーで足の前後）', () => {
  /** @returns {{ target: EventTarget, sent: any[], detach: () => void }} */
  function setup() {
    const target = new EventTarget();
    const sent = [];
    const detach = attachFootKeys(target, (a) => sent.push(a));
    return { target, sent, detach };
  }

  it('(f) W（または w）を押すと footTo +FOOT.range、S（または s）で −FOOT.range', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'w'));
    expect(sent.at(-1)).toEqual({ type: 'footTo', offset: FOOT.range });
    target.dispatchEvent(key('keyup', 'w'));
    target.dispatchEvent(key('keydown', 'S'));
    expect(sent.at(-1)).toEqual({ type: 'footTo', offset: -FOOT.range });
    detach();
  });

  it('(f) 離すと footTo 0 を送る', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'W'));
    target.dispatchEvent(key('keyup', 'W'));
    expect(sent.at(-1)).toEqual({ type: 'footTo', offset: 0 });
    detach();
  });

  it('(f) keydown の repeat は無視する（長押しで何も送らない）', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 's'));
    for (let i = 0; i < 5; i++) target.dispatchEvent(key('keydown', 's', true));
    expect(sent).toEqual([{ type: 'footTo', offset: -FOOT.range }]);
    detach();
  });

  it('(f) W・S 以外のキーでは送らない。解除すると送らない', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'a'));
    target.dispatchEvent(key('keydown', 'ArrowUp'));
    expect(sent).toHaveLength(0);
    detach();
    target.dispatchEvent(key('keydown', 'w'));
    expect(sent).toHaveLength(0);
  });
});
