// 横断歩行者の世界への接続（src/core/crossers-sim.js と sim.js）：出現・横断・消去、crossRate 0 の不変、犯人にならない、指標に混ざらない
import { describe, expect, it } from 'vitest';
import { crossersBetween } from '../src/core/crossers.js';
import { OPENING, nearestOpening, openingCenters } from '../src/core/crossers-sim.js';
import { CORRIDOR, DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';
import { clampTunable, formatTunables, parseTunables } from '../src/core/tunables.js';
import { peopleItems } from '../src/render/people/people.js';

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

describe('横道の口と横断者の位置合わせ', () => {
  it('出現した横断者の奥行きは、必ずその側の口の中心に一致する', () => {
    const log = run(5, 60, T);
    const born = new Map();
    for (const s of log) for (const c of s.crossers ?? []) if (!born.has(c.id)) born.set(c.id, c);
    expect(born.size).toBeGreaterThan(5);
    for (const c of born.values()) {
      const centers = openingCenters(5, c.side, c.z + 1);
      expect(centers.some((z) => Math.abs(z - c.z) < 1e-9)).toBe(true);
    }
  });

  it('口の間隔は 12〜20m に収まり、同じ seed なら同じ配置、seed や左右が違えば別の配置', () => {
    for (const side of /** @type {const} */ ([-1, 1])) {
      const zs = openingCenters(9, side, 600);
      expect(zs.length).toBeGreaterThan(25);
      const gaps = zs.map((z, i) => z - (i === 0 ? 0 : zs[i - 1]));
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(OPENING.gapMin);
        expect(g).toBeLessThanOrEqual(OPENING.gapMax);
      }
      expect(openingCenters(9, side, 600)).toEqual(zs);
    }
    expect(openingCenters(9, -1, 600)).not.toEqual(openingCenters(10, -1, 600));
    expect(openingCenters(9, -1, 600)).not.toEqual(openingCenters(9, 1, 600));
  });

  it('nearestOpening は minZ 以上で目標に最も近い口を返す', () => {
    const zs = openingCenters(3, -1, 200);
    const target = (zs[4] + zs[5]) / 2 + 0.1;
    expect(nearestOpening(3, -1, target, 0)).toBe(zs[5]);
    expect(nearestOpening(3, -1, zs[1], zs[2])).toBe(zs[2]);
  });

  it('丸めで出現数は変わらない（通路の一本道では、出現イベントの数と同じだけ横断者が出る）', () => {
    const seconds = 60;
    const events = crossersBetween(0, seconds, 5, { rate: T.crossRate }).length;
    const log = run(5, seconds, T);
    const ids = new Set();
    for (const s of log) for (const c of s.crossers ?? []) ids.add(c.id);
    expect(ids.size).toBe(events);
  });
});
