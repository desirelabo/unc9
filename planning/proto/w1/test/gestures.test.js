// スワイプの向きの判定（classifyDrag）、速さレバーの動き（leverScaled）、横の追従、キー操作を確かめる
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachGestures,
  attachKeys,
  DRAG_PX_PER_M,
  classifyDrag,
  toScreenPoint,
} from '../src/input/gestures.js';
import { leverScaled } from '../src/input/press.js';
import { BRAKE, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { fakePointerCanvas, pointer } from './helpers/fake-dom.js';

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

describe('leverScaled（縦の動きを速さレバーの変化に変える）', () => {
  it('上へ動かす（dy が負）と速く、下へ動かすと遅くなる。全長 BRAKE.fullPx で端から端', () => {
    expect(leverScaled(0.6, -40)).toBeGreaterThan(0.6);
    expect(leverScaled(0.6, 40)).toBeLessThan(0.6);
    expect(leverScaled(BRAKE.min, -BRAKE.fullPx)).toBeCloseTo(1);
    expect(leverScaled(1, BRAKE.fullPx)).toBeCloseTo(BRAKE.min);
  });
  it('動かさなければ変わらない', () => {
    expect(leverScaled(0.7, 0)).toBeCloseTo(0.7);
  });
  it('大きく動かしても BRAKE.min〜1 を超えない', () => {
    expect(leverScaled(0.6, -100000)).toBe(1);
    expect(leverScaled(0.6, 100000)).toBeCloseTo(BRAKE.min);
  });
});

describe('attachKeys（矢印キー）', () => {
  /** @param {string} type @param {string} key @param {boolean} [repeat] */
  const key = (type, key, repeat = false) => Object.assign(new Event(type), { key, repeat });

  /** 偽のターゲットと送信記録を用意する */
  function setup() {
    const target = new EventTarget();
    const sent = [];
    const state = { player: { speedLevel: 0.6 } };
    const detach = attachKeys(
      target,
      (a) => sent.push(a),
      () => state,
    );
    return { target, sent, detach };
  }

  it('↑ ↓ で速さレバーを leverScaled どおりに speedTo し、← → では sidestep を送らない', () => {
    const { target, sent, detach } = setup();
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a']) {
      target.dispatchEvent(key('keydown', k));
    }
    expect(sent.some((a) => a.type === 'sidestep')).toBe(false);
    const lv = sent.filter((a) => a.type === 'speedTo');
    expect(lv).toHaveLength(2);
    expect(lv[0].level).toBeCloseTo(leverScaled(0.6, -40));
    expect(lv[0].level).toBeGreaterThan(0.6);
    expect(lv[1].level).toBeCloseTo(leverScaled(0.6, 40));
    expect(lv[1].level).toBeLessThan(0.6);
    detach();
  });

  it('(f) 押すと steer で向きを送り、離すと 0 を送る（左右それぞれ）', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'ArrowRight'));
    target.dispatchEvent(key('keyup', 'ArrowRight'));
    target.dispatchEvent(key('keydown', 'ArrowLeft'));
    target.dispatchEvent(key('keyup', 'ArrowLeft'));
    expect(sent).toEqual([
      { type: 'steer', dir: 1 },
      { type: 'steer', dir: 0 },
      { type: 'steer', dir: -1 },
      { type: 'steer', dir: 0 },
    ]);
    detach();
  });

  it('(f) keydown の repeat は無視する（キーリピートで何も送らない）', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'ArrowRight'));
    for (let i = 0; i < 5; i++) target.dispatchEvent(key('keydown', 'ArrowRight', true));
    expect(sent).toEqual([{ type: 'steer', dir: 1 }]);
    detach();
  });

  it('(f) 左右を両方押して片方離すと、まだ押している側の向きが残る', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'ArrowLeft'));
    target.dispatchEvent(key('keydown', 'ArrowRight'));
    target.dispatchEvent(key('keyup', 'ArrowRight'));
    expect(sent.at(-1)).toEqual({ type: 'steer', dir: -1 });
    target.dispatchEvent(key('keyup', 'ArrowLeft'));
    expect(sent.at(-1)).toEqual({ type: 'steer', dir: 0 });
    detach();
  });

  it('(f) 今の向きでない側のキーを離しても、向きは変えない', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'ArrowLeft'));
    target.dispatchEvent(key('keydown', 'ArrowRight'));
    const n = sent.length;
    target.dispatchEvent(key('keyup', 'ArrowLeft'));
    expect(sent).toHaveLength(n);
    detach();
  });

  it('(f) ウィンドウがぼけたら（blur）、押していても 0 を送る', () => {
    const { target, sent, detach } = setup();
    target.dispatchEvent(key('keydown', 'ArrowRight'));
    target.dispatchEvent(new Event('blur'));
    expect(sent.at(-1)).toEqual({ type: 'steer', dir: 0 });
    detach();
  });

  it('解除すると送らない', () => {
    const { target, sent, detach } = setup();
    detach();
    target.dispatchEvent(key('keydown', 'ArrowLeft'));
    target.dispatchEvent(key('keydown', 'ArrowUp'));
    expect(sent).toHaveLength(0);
  });
});

/** 指を押して、点 (x, y) まで動かす（離さない） */
function moveTo(canvas, x, y) {
  canvas.dispatchEvent(pointer('pointermove', x, y));
}

describe('attachGestures（横の追従・軸の固定）', () => {
  /** @returns {{ canvas: EventTarget, sent: any[], detach: () => void }} */
  function setup(rect) {
    vi.stubGlobal('window', new EventTarget());
    const canvas = fakePointerCanvas(rect);
    const sent = [];
    const detach = attachGestures(
      canvas,
      (a) => sent.push(a),
      () => ({ phase: 'playing', player: { speedLevel: 0.6, targetX: 0.3 } }),
    );
    return { canvas, sent, detach };
  }
  afterEach(() => vi.unstubAllGlobals());

  /** 送った moveTo の最後の横位置 */
  const lastX = (sent) => sent.filter((a) => a.type === 'moveTo').at(-1)?.x;

  it('横に動かしている間、指の動いた量（DRAG_PX_PER_M px で 1m）だけ目標位置が追従する', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    moveTo(canvas, 105, 500);
    expect(sent).toHaveLength(0);
    moveTo(canvas, 100 + DRAG_PX_PER_M / 2, 500);
    expect(lastX(sent)).toBeCloseTo(0.3 + 0.5, 9);
    moveTo(canvas, 100 + DRAG_PX_PER_M * 1.5, 500);
    expect(lastX(sent)).toBeCloseTo(0.3 + 1.5, 9);
    moveTo(canvas, 100 - DRAG_PX_PER_M, 500);
    expect(lastX(sent)).toBeCloseTo(0.3 - 1, 9);
    expect(sent.every((a) => a.type === 'moveTo')).toBe(true);
    detach();
  });

  it('離したあとは何も送らない（離した位置で止まる）', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, 500));
    moveTo(canvas, 160, 500);
    const n = sent.length;
    canvas.dispatchEvent(pointer('pointerup', 160, 500));
    expect(sent).toHaveLength(n);
    detach();
  });

  it('操作域（下 1/4）で最初に縦へ動いたら焦点の軸に固定し、あとから横へ大きく動いてもよけは出ない', () => {
    const { canvas, sent, detach } = setup();
    canvas.dispatchEvent(pointer('pointerdown', 100, THUMB_ZONE_TOP + 100));
    moveTo(canvas, 100, THUMB_ZONE_TOP + 112);
    moveTo(canvas, 160, THUMB_ZONE_TOP + 112);
    expect(sent.some((a) => a.type === 'moveTo')).toBe(false);
    expect(sent.every((a) => a.type === 'speedTo')).toBe(true);
    detach();
  });

  it('縮小された画面（rect が半分）でも、押した位置は 390×844 の座標に直ってから使われる', () => {
    const { canvas, sent, detach } = setup({ left: 100, top: 50, width: 195, height: 422 });
    canvas.dispatchEvent(pointer('pointerdown', 200, 300));
    moveTo(canvas, 200 + DRAG_PX_PER_M / 4, 300);
    expect(lastX(sent)).toBeCloseTo(0.3 + 0.5, 9);
    detach();
  });
});

describe('toScreenPoint（縮小された画面の座標を 390×844 に直す）', () => {
  it('縮小率 1/2 の rect では、画面上の差が 2 倍になる', () => {
    expect(toScreenPoint(200, 300, { left: 100, top: 50, width: 195, height: 422 })).toEqual({
      sx: 200,
      sy: 500,
    });
  });
  it('縮小していなければ、そのまま（rect の左上を引くだけ）', () => {
    expect(toScreenPoint(30, 40, { left: 10, top: 5, width: 390, height: 844 })).toEqual({
      sx: 20,
      sy: 35,
    });
  });
});
