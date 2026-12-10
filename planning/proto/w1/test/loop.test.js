// ゲームループの固定時間ステップを、偽の時計と偽のフレーム予約で検証する。
import { describe, expect, it } from 'vitest';
import { FIXED_STEP, MAX_STEPS_PER_FRAME, startLoop } from '../src/app/loop.js';

/** 偽の時計と、手動で発火させるフレーム予約を作る。frame(ms) で時計を進めて 1 フレーム回す */
function fakeEnv() {
  let t = 0;
  let nextId = 1;
  let pending = null;
  return {
    now: () => t,
    requestFrame: (cb) => {
      pending = { id: nextId++, cb };
      return pending.id;
    },
    cancelFrame: (id) => {
      if (pending && pending.id === id) pending = null;
    },
    hasPending: () => pending !== null,
    /** @param {number} ms */
    frame(ms) {
      t += ms;
      const p = pending;
      pending = null;
      if (p) p.cb();
    },
  };
}

/** @returns {{ steps: number[], renders: number }} */
function counters() {
  return { steps: [], renders: 0 };
}

describe('startLoop（固定時間ステップ）', () => {
  it('偽の時計で 0.1 秒進めると、step は 1/60 秒刻みで 6 回呼ばれる', () => {
    const env = fakeEnv();
    const c = counters();
    startLoop({
      step: (dt) => c.steps.push(dt),
      render: () => c.renders++,
      now: env.now,
      requestFrame: env.requestFrame,
      cancelFrame: env.cancelFrame,
    });
    // 10 フレームに分けて合計 0.1 秒
    for (let i = 0; i < 10; i++) env.frame(10);
    expect(c.steps).toHaveLength(6);
    for (const dt of c.steps) expect(dt).toBeCloseTo(FIXED_STEP, 12);
    expect(c.renders).toBe(10);
  });

  it('描画の速さによらず、1 秒で step はちょうど 60 回（60fps でも 30fps でも）', () => {
    for (const frameMs of [1000 / 60, 1000 / 30]) {
      const env = fakeEnv();
      const c = counters();
      startLoop({
        step: (dt) => c.steps.push(dt),
        render: () => c.renders++,
        now: env.now,
        requestFrame: env.requestFrame,
        cancelFrame: env.cancelFrame,
      });
      for (let i = 0; i < Math.round(1000 / frameMs); i++) env.frame(frameMs);
      expect(c.steps).toHaveLength(60);
    }
  });

  it('1 フレームで呼ぶ step は上限 5 回まで。溜まった分は取り戻さない', () => {
    const env = fakeEnv();
    const c = counters();
    startLoop({
      step: (dt) => c.steps.push(dt),
      render: () => c.renders++,
      now: env.now,
      requestFrame: env.requestFrame,
      cancelFrame: env.cancelFrame,
    });
    // タブ復帰を模す：500ms 空いた
    env.frame(500);
    expect(MAX_STEPS_PER_FRAME).toBe(5);
    expect(c.steps).toHaveLength(MAX_STEPS_PER_FRAME);
    // 直後の 1 フレーム（約 1/60 秒）では 1 回だけ。溜まった分は呼ばれない
    env.frame(1000 / 60);
    expect(c.steps).toHaveLength(MAX_STEPS_PER_FRAME + 1);
    expect(c.renders).toBe(2);
  });

  it('stop() の後はフレームを予約せず、step も render も呼ばれない', () => {
    const env = fakeEnv();
    const c = counters();
    const loop = startLoop({
      step: (dt) => c.steps.push(dt),
      render: () => c.renders++,
      now: env.now,
      requestFrame: env.requestFrame,
      cancelFrame: env.cancelFrame,
    });
    env.frame(20);
    loop.stop();
    expect(env.hasPending()).toBe(false);
    const before = { steps: c.steps.length, renders: c.renders };
    env.frame(100);
    expect({ steps: c.steps.length, renders: c.renders }).toEqual(before);
  });
});
