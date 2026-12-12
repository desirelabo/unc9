// 共通の約束事（型・座標系・状態の扱い）が守られていることを確認する
import { describe, expect, it } from 'vitest';
import { CAMERA, DEFAULT_TUNABLES, FOCUS, FOOT, SIDESTEP, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { footDepth, footStep } from '../src/core/foot.js';
import { depthAtScreenY, project } from '../src/core/perspective.js';
import { createInitialState, createRng, deepFreeze } from '../src/core/state.js';
import { update } from '../src/core/update.js';

describe('透視投影', () => {
  it('1m 先の床は操作域の上端に来る', () => {
    expect(project(0, 1)?.sy).toBe(THUMB_ZONE_TOP);
  });
  it('奥ほど地平線に近づき、小さくなる', () => {
    const a = project(1, 2),
      b = project(1, 8);
    expect(a && b && b.sy < a.sy && b.scale < a.scale).toBe(true);
    expect(b && b.sy > CAMERA.horizonY).toBe(true);
  });
  it('手前すぎる点は null', () => {
    expect(project(0, CAMERA.near / 2)).toBeNull();
  });
  it('画面の y から奥行きを逆算できる', () => {
    const p = project(0, 3.5);
    expect(p && depthAtScreenY(p.sy)).toBeCloseTo(3.5, 6);
  });
});

describe('初期状態', () => {
  it('同じシードなら同じ状態（再現できる）', () => {
    expect(createInitialState(42)).toEqual(createInitialState(42));
  });
  it('犯人はちょうど1人、人数は設定どおり', () => {
    const s = createInitialState(7);
    expect(s.people).toHaveLength(DEFAULT_TUNABLES.crowdCount);
    expect(s.people.filter((p) => p.kind === 'culprit')).toHaveLength(1);
  });
  it('乱数は 0 以上 1 未満', () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) expect(r()).toBeGreaterThanOrEqual(0);
  });
});

describe('状態の更新（update）', () => {
  it('凍結した状態を渡しても例外にならない（引数を書き換えない）', () => {
    const s = deepFreeze(createInitialState(1));
    expect(() => update(s, [{ type: 'nudgeFocus', delta: 1 }], 1 / 60, DEFAULT_TUNABLES)).not.toThrow();
  });
  it('焦点は範囲内に収まる', () => {
    const s = createInitialState(1);
    expect(update(s, [{ type: 'setFocus', focus: 999 }], 0, DEFAULT_TUNABLES).player.focus).toBe(FOCUS.max);
    expect(update(s, [{ type: 'setFocus', focus: -5 }], 0, DEFAULT_TUNABLES).player.focus).toBe(FOCUS.min);
  });
  it('結果画面では世界は止まり、時刻だけが進む（やり直しの受付に使う）', () => {
    const s = { ...createInitialState(1), phase: /** @type {const} */ ('result') };
    const next = update(s, [], 1, DEFAULT_TUNABLES);
    expect(next.time).toBe(1);
    expect(next.people).toBe(s.people);
    expect(next.player).toBe(s.player);
  });
});

describe('よける操作（sidestep）', () => {
  it('半歩ずつ目標位置が動き、範囲の外には出ない', () => {
    let s = createInitialState(1);
    s = update(s, [{ type: 'sidestep', dir: 1 }], 0, DEFAULT_TUNABLES);
    expect(s.player.targetX).toBe(SIDESTEP.step);
    const many = Array.from({ length: 20 }, () => /** @type {const} */ ({ type: 'sidestep', dir: -1 }));
    s = update(s, many, 0, DEFAULT_TUNABLES);
    expect(s.player.targetX).toBe(SIDESTEP.minX);
  });

  it('moveTo は目標位置をその横位置にする（範囲の外は端に収める）', () => {
    let s = createInitialState(1);
    s = update(s, [{ type: 'moveTo', x: 1.2 }], 0, DEFAULT_TUNABLES);
    expect(s.player.targetX).toBe(1.2);
    s = update(s, [{ type: 'moveTo', x: 99 }], 0, DEFAULT_TUNABLES);
    expect(s.player.targetX).toBe(SIDESTEP.maxX);
    s = update(s, [{ type: 'moveTo', x: -99 }], 0, DEFAULT_TUNABLES);
    expect(s.player.targetX).toBe(SIDESTEP.minX);
  });

  it('横へ 1m 動くのに 0.3 秒かからず、行き過ぎない（指に遅れずついてくる）', () => {
    let s = createInitialState(1);
    const x0 = s.player.x;
    s = update(s, [{ type: 'moveTo', x: x0 + 1 }], 0, DEFAULT_TUNABLES);
    let max = x0;
    // アプリと同じ 1/60 秒刻みで進める（main.js の固定刻み）
    for (let i = 0; i < 18; i++) {
      s = update(s, [], 1 / 60, DEFAULT_TUNABLES);
      max = Math.max(max, s.player.x);
    }
    expect(s.player.x).toBeCloseTo(x0 + 1, 2);
    expect(max).toBeLessThanOrEqual(x0 + 1 + 0.02);
  });

  it('steer は押している向きを覚えるだけ（0 で離したことになる）', () => {
    let s = createInitialState(1);
    s = update(s, [{ type: 'steer', dir: 1 }], 0, DEFAULT_TUNABLES);
    expect(s.player.steer).toBe(1);
    s = update(s, [{ type: 'steer', dir: 0 }], 0, DEFAULT_TUNABLES);
    expect(s.player.steer).toBe(0);
  });
});

describe('足の前後（footTo）', () => {
  it('初期状態の足は基準の位置', () => {
    const p = createInitialState(1).player;
    expect(p.footOffset).toBe(0);
    expect(p.footTarget).toBe(0);
  });
  it('footTo は ±FOOT.range に収めて行き先だけを決める', () => {
    const s = createInitialState(1);
    const a = update(s, [{ type: 'footTo', offset: 9 }], 0, DEFAULT_TUNABLES);
    expect(a.player.footTarget).toBe(FOOT.range);
    const b = update(s, [{ type: 'footTo', offset: -9 }], 0, DEFAULT_TUNABLES);
    expect(b.player.footTarget).toBe(-FOOT.range);
  });
  it('footDepth は目の前 FOOT.ahead ＋ずれ、footStep は FOOT.speed を超えず行き過ぎない', () => {
    expect(footDepth({ footOffset: 0.1 })).toBeCloseTo(FOOT.ahead + 0.1, 9);
    expect(footDepth({})).toBe(FOOT.ahead);
    expect(footStep({ footOffset: 0, footTarget: 1 }, 0.1)).toBeCloseTo(FOOT.speed * 0.1, 9);
    expect(footStep({ footOffset: 0.2, footTarget: 0.21 }, 0.1)).toBeCloseTo(0.21, 9);
  });
});
