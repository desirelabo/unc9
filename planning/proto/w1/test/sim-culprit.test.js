// 犯人の振る舞い（core/sim.js）：制限時間の終わりに CATCH_GAP へ届く速さ、見抜きの累計、自分の進路へ寄ってくる横の動き。
import { describe, expect, it } from 'vitest';
import { CATCH_GAP, CLUE, DEFAULT_TUNABLES, SIDESTEP } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

describe('犯人の接近（制限時間の終わりに CATCH_GAP へ届く）', () => {
  const dt = 1 / 30;
  const steps = Math.round(DEFAULT_TUNABLES.roundSeconds / dt); // 止まり（bodyChaos）は 0 にして犯人の速さだけを見る

  it('制限時間まで進めると、犯人との距離が CATCH_GAP ±0.2m になる', () => {
    let s = createInitialState(7);
    for (let i = 0; i < steps; i++)
      s = advance(s, dt, { ...DEFAULT_TUNABLES, bodyChaos: 0, printStride: 1e9 });
    const gap = culpritOf(s).z - s.player.z;
    expect(s.time).toBeCloseTo(DEFAULT_TUNABLES.roundSeconds, 6);
    expect(Math.abs(gap - CATCH_GAP)).toBeLessThanOrEqual(0.2);
  });

  it('途中で犯人は後ろへ抜けず、置き直されず、距離は急には変わらない（前半は 14m ほどを保ち、後半に縮む）', () => {
    let s = createInitialState(7);
    const id = culpritOf(s).id;
    let prevGap = culpritOf(s).z - s.player.z;
    for (let i = 0; i < steps; i++) {
      s = advance(s, dt, { ...DEFAULT_TUNABLES, bodyChaos: 0, printStride: 1e9 });
      const gap = culpritOf(s).z - s.player.z;
      expect(culpritOf(s).id).toBe(id);
      expect(gap).toBeGreaterThan(CATCH_GAP - 1e-6);
      expect(Math.abs(gap - prevGap)).toBeLessThan(0.05);
      prevGap = gap;
    }
  });

  it('残り時間がほぼ 0 でも暴れない：追い越された犯人は前へ押し出されず後ろのまま、遠い犯人は計画より遅く歩く', () => {
    const base = createInitialState(8, { ...DEFAULT_TUNABLES, roundSeconds: 0.1 });
    const behind = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: -1 } : p)) };
    const fast = advance(behind, 0.01, { ...DEFAULT_TUNABLES, roundSeconds: 0.1 });
    expect(culpritOf(fast).z - fast.player.z).toBeLessThan(0);

    const far = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: 50 } : p)) };
    const stopped = advance(far, 0.01, { ...DEFAULT_TUNABLES, roundSeconds: 0.01 });
    // 計画（早歩き 1.15）より 0.5 遅い速さまで。基準の速さ（1.0）で歩くより遅く、後ろへは戻らない
    expect(culpritOf(stopped).z - 50).toBeGreaterThanOrEqual(0);
    expect(culpritOf(stopped).z - 50).toBeLessThan(0.01);
  });

  it('犯人は遠ざかっても前方へ置き直されない（群衆だけが置き直し対象）', () => {
    const base = createInitialState(8);
    const far = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, z: 20 } : p)) };
    const next = advance(far, dt, DEFAULT_TUNABLES);
    expect(culpritOf(next).z).toBeGreaterThan(15);
  });
});

describe('見抜きの累計（犯人の足元にピントが自動で合う）', () => {
  // テスト内の調整値は固定する（DEFAULT_TUNABLES の数値に依存しない）
  const T = { ...DEFAULT_TUNABLES, crowdCount: 1, blurStrength: 5, roundSeconds: 60 };
  const dt = 0.1;
  /** 犯人を1人だけ置き、プレイヤーは原点・焦点 focus で待つ状態 */
  const withCulprit = (culpritZ, focus) => {
    const b = createInitialState(12, T);
    return {
      ...b,
      people: [{ id: 0, kind: 'culprit', x: 0, z: culpritZ, speed: 0 }],
      trail: [],
      player: { ...b.player, x: 0, z: 0, targetX: 0, focus, clue: 0 },
    };
  };

  it('焦点を犯人の距離に合わせて進めると clue が増える', () => {
    const next = advance(withCulprit(3, 3), dt, T);
    expect(next.player.clue).toBeCloseTo(dt, 9);
  });

  it('ピントは自動：いちばん近い前の人（ここでは犯人）に合う', () => {
    const next = advance(withCulprit(3, 12), dt, T);
    expect(next.player.focus).toBeCloseTo(3, 0);
  });

  it('犯人が CLUE.range より遠いと clue は増えない', () => {
    const next = advance(withCulprit(CLUE.range + 1, CLUE.range + 1), dt, T);
    expect(next.player.clue).toBe(0);
  });
});

describe('犯人は自分の進路へ寄ってくる', () => {
  it('通路の端へ逃げても、犯人の横位置は少しずつ自分の進路へ近づく', () => {
    const t = { ...DEFAULT_TUNABLES, crowdCount: 5, culpritSway: 0 };
    const s0 = createInitialState(1, t);
    let s = { ...s0, player: { ...s0.player, x: SIDESTEP.maxX, targetX: SIDESTEP.maxX } };
    const gap0 = Math.abs(s.people.find((p) => p.kind === 'culprit').x - SIDESTEP.maxX);
    for (let i = 0; i < 300; i++) s = advance(s, 1 / 30, t);
    const gap1 = Math.abs(s.people.find((p) => p.kind === 'culprit').x - SIDESTEP.maxX);
    expect(gap1).toBeLessThan(Math.max(0.05, gap0 - 1));
  });
});
