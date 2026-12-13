// 横断歩行者の世界への接続（src/core/crossing.js と sim.js）：出現・横断・消去、crossRate 0 の不変、犯人にならない、指標に混ざらない
import { describe, expect, it } from 'vitest';
import { CORRIDOR, DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';
import { clampTunable, formatTunables, parseTunables } from '../src/core/tunables.js';
import { peopleItems } from '../src/render/people.js';

const DT = 1 / 30;
const CORRIDOR_COURSE = { segments: [{ kind: 'straight', length: 1000, zone: 'corridor' }] };
const T = { ...DEFAULT_TUNABLES, crossRate: 0.3, stepLimit: 99 };

/** @param {number} seed @param {number} seconds @param {typeof T} t @param {any} course */
function run(seed, seconds, t, course = CORRIDOR_COURSE) {
  let s = createInitialState(seed, t, course);
  const log = [];
  for (let i = 0; i < seconds / DT; i++) {
    s = advance(s, DT, t);
    log.push(s);
  }
  return log;
}

describe('横断歩行者の出現と消去', () => {
  const log = run(5, 60, T);
  const seen = new Map();
  for (const s of log) for (const c of s.crossers ?? []) seen.set(c.id, [...(seen.get(c.id) ?? []), c]);

  it('出現し、壁から出て反対の壁を越えたら消える', () => {
    expect(seen.size).toBeGreaterThan(5);
    const last = log.at(-1).crossers ?? [];
    const finished = [...seen.entries()].filter(([id]) => !last.some((c) => c.id === id));
    expect(finished.length).toBeGreaterThan(0);
    for (const [, trace] of finished) {
      const first = trace[0];
      expect(Math.abs(first.x - (first.side < 0 ? CORRIDOR.leftX : CORRIDOR.rightX))).toBeLessThan(2);
      expect(first.vx * first.side).toBeLessThan(0);
    }
  });

  it('壁の外へ出た横断者は残らない', () => {
    for (const s of log)
      for (const c of s.crossers ?? []) {
        expect(c.x).toBeGreaterThanOrEqual(CORRIDOR.leftX - 0.5 - 1.5);
        expect(c.x).toBeLessThanOrEqual(CORRIDOR.rightX + 0.5 + 1.5);
      }
  });

  it('犯人にならず、people と crowdCount に混ざらない', () => {
    for (const s of log) {
      expect(s.people.length).toBe(T.crowdCount);
      expect(s.people.filter((p) => p.kind === 'culprit').length).toBe(1);
      for (const c of s.crossers ?? []) {
        expect(c.kind).toBe('crowd');
        expect(s.people.some((p) => p.id === c.id)).toBe(false);
      }
    }
  });

  it('描画項目に横断者が加わる（人の絵で描く）', () => {
    const s = log.find((x) => (x.crossers ?? []).some((c) => c.z - x.player.z > 1 && c.z - x.player.z < 12));
    expect(s).toBeDefined();
    const without = peopleItems({ ...s, crossers: [] }, T).length;
    expect(peopleItems(s, T).length).toBeGreaterThan(without);
  });

  it('ホーム（線路側が壁でない区間）には出ない', () => {
    const platform = run(5, 60, T, STRAIGHT_COURSE);
    expect(platform.every((s) => (s.crossers ?? []).length === 0)).toBe(true);
  });
});

describe('crossRate 0（既定）は今までと同一', () => {
  it('既定は 0 で、状態に crossers の項目が増えない', () => {
    expect(DEFAULT_TUNABLES.crossRate).toBe(0);
    for (const s of run(3, 20, DEFAULT_TUNABLES)) expect('crossers' in s).toBe(false);
  });

  it('crossRate が正でも people の動きは 0 のときと同じ（横断者は押し合いに入らない）', () => {
    const a = run(7, 30, { ...DEFAULT_TUNABLES, crossRate: 0 }).map((s) => s.people);
    const b = run(7, 30, { ...DEFAULT_TUNABLES, crossRate: 0.3 }).map((s) => s.people);
    expect(b).toEqual(a);
  });
});

describe('crossRate の調整値', () => {
  it('範囲 0〜0.3・刻み 0.01 で丸め、文字列と相互変換できる', () => {
    expect(clampTunable('crossRate', 0.5)).toBe(0.3);
    expect(clampTunable('crossRate', -1)).toBe(0);
    expect(clampTunable('crossRate', 0.054)).toBe(0.05);
    const t = { ...DEFAULT_TUNABLES, crossRate: 0.07 };
    expect(parseTunables(formatTunables(t)).crossRate).toBe(0.07);
  });
});
