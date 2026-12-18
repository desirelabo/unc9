// 操作域の縦ドラッグ（速さレバー）：どこを押しても下限まで下げられること、縮小表示・斜めの動き・開始カウント中でも効くこと。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachGestures } from '../src/input/gestures.js';
import { BRAKE, DEFAULT_TUNABLES, SCREEN, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { prepare } from '../src/core/update.js';
import { fakePointerCanvas, pointer } from './helpers/fake-dom.js';

/** 画面下端の手前（ホームバーの上）。ここまでなぞれば必ず下限になる */
const NEAR_BOTTOM = SCREEN.height - 5;

/** @param {number} speedLevel @param {object} [rect] */
function setup(speedLevel, rect) {
  vi.stubGlobal('window', new EventTarget());
  const canvas = fakePointerCanvas(rect);
  const state = { phase: 'playing', player: { speedLevel, targetX: 0, footTarget: 0 } };
  const sent = [];
  const send = (a) => {
    sent.push(a);
    if (a.type === 'speedTo') state.player.speedLevel = a.level;
  };
  const detach = attachGestures(canvas, send, () => state);
  const go = (type, x, y) => canvas.dispatchEvent(pointer(type, x, y));
  return { canvas, sent, detach, go, level: () => state.player.speedLevel };
}
afterEach(() => vi.unstubAllGlobals());

describe('速さレバーのドラッグ', () => {
  it.each([640, 700, 740, 780, 791])('最大の速さから、y=%i を押して下端までなぞると下限まで下がる', (y0) => {
    const { go, level, detach } = setup(1);
    go('pointerdown', 300, y0);
    for (let i = 1; i <= 10; i++) go('pointermove', 300, y0 + ((NEAR_BOTTOM - y0) * i) / 10);
    expect(level()).toBeCloseTo(BRAKE.min, 9);
    detach();
  });

  it('押しただけ・少し動かしただけでは、速さが飛ばない', () => {
    const { go, level, detach } = setup(1);
    go('pointerdown', 300, 780);
    expect(level()).toBe(1);
    go('pointermove', 300, 791);
    expect(level()).toBeGreaterThan(0.7);
    detach();
  });

  it('下限を越えてなぞったあと、上へ戻すとすぐ速くなる（空振りの区間がない）', () => {
    const { go, level, detach } = setup(1);
    go('pointerdown', 300, 640);
    go('pointermove', 300, NEAR_BOTTOM);
    expect(level()).toBeCloseTo(BRAKE.min, 9);
    go('pointermove', 300, NEAR_BOTTOM - BRAKE.fullPx / 2);
    expect(level()).toBeCloseTo(0.55, 9);
    detach();
  });

  it('縮小された画面でも、同じ見た目の距離で同じだけ下がる', () => {
    const full = setup(1);
    full.go('pointerdown', 300, 660);
    full.go('pointermove', 300, 720);
    const want = full.level();
    full.detach();
    const half = setup(1, { left: 0, top: 0, width: 195, height: 422 });
    half.go('pointerdown', 150, 330);
    half.go('pointermove', 150, 360);
    expect(half.level()).toBeCloseTo(want, 9);
    half.detach();
  });

  it('親指の弧で少し横にずれても、操作域ではレバーとして扱う', () => {
    const { go, sent, detach } = setup(1);
    go('pointerdown', 300, THUMB_ZONE_TOP + 60);
    go('pointermove', 288, THUMB_ZONE_TOP + 69);
    expect(sent.map((a) => a.type)).toEqual(['speedTo']);
    detach();
  });
});

describe('開始カウント中の操作（prepare）', () => {
  it('速さレバーと足の行き先だけを反映し、時間・位置・乱数の種は動かさない', () => {
    const s = startRound(1, DEFAULT_TUNABLES);
    const next = prepare(s, [
      { type: 'speedTo', level: 0.3 },
      { type: 'footTo', offset: -0.2 },
      { type: 'moveTo', x: 1 },
      { type: 'tapAt', sx: 10, sy: 10 },
    ]);
    expect(next).toEqual({ ...s, player: { ...s.player, speedLevel: 0.3, footTarget: -0.2 } });
  });
});

describe('長押し・連打で文字の選択や拡大を起こさない', () => {
  it('canvas の touchstart と contextmenu の既定の動作を止める', () => {
    const { canvas, detach } = setup(1);
    for (const type of ['touchstart', 'contextmenu']) {
      const e = new Event(type, { cancelable: true });
      canvas.dispatchEvent(e);
      expect(e.defaultPrevented, type).toBe(true);
    }
    detach();
    const after = new Event('touchstart', { cancelable: true });
    canvas.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });
});
