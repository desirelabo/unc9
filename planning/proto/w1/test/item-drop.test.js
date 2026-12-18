// 本物のアイテムを人の足元に出す（core/item-drop.js）と、落ちる弧（render/items/item-arc.js・culprit-trail-view.js）の検査
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES, ITEM_KINDS } from '../src/core/constants.js';
import { DROP_RANGE, dropItem } from '../src/core/item-drop.js';
import { advance } from '../src/core/sim.js';
import { createInitialState, createRng } from '../src/core/state.js';
import * as item from '../src/render/items/item.js';
import { DROP_SECONDS, dropOffset } from '../src/render/items/item-arc.js';
import { drawTrail } from '../src/render/items/culprit-trail-view.js';

vi.mock('../src/render/items/item.js', async (orig) => ({ ...(await orig()), drawItem: vi.fn() }));

const P = { z: 10 };
const person = (id, dz, x = 0, kind = 'crowd') => ({ id, kind, x, z: P.z + dz });

describe('dropItem（落とし主の選び方）', () => {
  it('落とし主は前方 6〜14m の人で、アイテムはその足元（x, z）に置かれる', () => {
    const people = [person(1, 3, -1), person(2, 7, 0.4), person(3, 13.5, -0.7), person(4, 20, 1)];
    const inRange = new Set(people.slice(1, 3).map((p) => `${p.x}:${p.z}`));
    for (let seed = 1; seed <= 100; seed++) {
      const it = dropItem(P, people, 5, createRng(seed));
      expect(inRange.has(`${it.x}:${it.z}`)).toBe(true);
      expect(it).toMatchObject({ bornAt: 5, fake: false });
      expect(ITEM_KINDS).toContain(it.kind);
    }
  });

  it('範囲の端（6m・14m ちょうど）の人も対象になる', () => {
    const people = [person(1, DROP_RANGE.min), person(2, DROP_RANGE.max)];
    const zs = new Set();
    for (let seed = 1; seed <= 50; seed++) zs.add(dropItem(P, people, 0, createRng(seed)).z);
    expect(zs.size).toBe(2);
  });

  it('犯人も選ばれ、人数で一様（犯人 1 人＋群衆 3 人なら約 1/4）', () => {
    const people = [person(1, 7, -1.5, 'culprit'), person(2, 8, -0.5), person(3, 9, 0.5), person(4, 10, 1.5)];
    const counts = new Map();
    const n = 4000;
    for (let seed = 1; seed <= n; seed++) {
      const it = dropItem(P, people, 0, createRng(seed));
      counts.set(it.x, (counts.get(it.x) ?? 0) + 1);
    }
    expect(counts.size).toBe(4);
    for (const c of counts.values()) expect(Math.abs(c / n - 0.25)).toBeLessThan(0.04);
  });

  it('種類の分布は、犯人でも群衆でも同じ（落とし主で変わらない）', () => {
    const kinds = (who) => {
      const c = {};
      for (let seed = 1; seed <= 3000; seed++) {
        const it = dropItem(P, [who], 0, createRng(seed));
        c[it.kind] = (c[it.kind] ?? 0) + 1;
      }
      return c;
    };
    const a = kinds(person(1, 8, 0, 'culprit'));
    const b = kinds(person(2, 8, 0, 'crowd'));
    for (const k of ITEM_KINDS) expect(Math.abs(a[k] - b[k])).toBeLessThan(150);
  });

  it('該当する人がいなければ、前方 8〜12m のランダムな位置に戻る', () => {
    for (const people of [[], [person(1, 3), person(2, 15), person(3, -4)]]) {
      for (let seed = 1; seed <= 30; seed++) {
        const it = dropItem(P, people, 0, createRng(seed));
        expect(it.z - P.z).toBeGreaterThanOrEqual(8);
        expect(it.z - P.z).toBeLessThanOrEqual(12);
      }
    }
  });

  it('advance：出現した本物はそのフレームの人の足元にあり、多数のシードで犯人も落とし主になる', () => {
    const drops = [];
    for (let seed = 1; seed <= 40; seed++) {
      let s = createInitialState(seed, DEFAULT_TUNABLES);
      for (let i = 0; i < 240; i++) {
        const next = advance(s, 0.25, DEFAULT_TUNABLES);
        const fresh = next.trail.filter((t) => t.fake === false && !s.trail.includes(t));
        for (const t of fresh) drops.push(next.people.find((p) => p.x === t.x && p.z === t.z));
        s = next;
      }
    }
    const onFoot = drops.filter(Boolean);
    const culprit = onFoot.filter((p) => p.kind === 'culprit');
    expect(drops.length).toBeGreaterThan(100);
    expect(onFoot.length / drops.length).toBeGreaterThan(0.9); // 置き直し（遠すぎる人）の境目だけは外れうる
    expect(culprit.length).toBeGreaterThan(0);
    expect(culprit.length / drops.length).toBeLessThan(0.5); // 犯人 1 人に偏らない（群衆は 20 人超）
  });
});

describe('落ちる弧（dropOffset・drawTrail）', () => {
  it('bornAt 直後は上（dy 負）にあり、0.3 秒後は足元（0, 0）で、途中は単調に降りる', () => {
    expect(dropOffset(0, 50).dy).toBeLessThan(-10);
    expect(dropOffset(DROP_SECONDS, 50)).toEqual({ dx: 0, dy: -0 });
    expect(dropOffset(5, 50).dy).toBeCloseTo(0, 9);
    let prev = -Infinity;
    for (let a = 0; a <= DROP_SECONDS; a += 0.03) {
      const { dy } = dropOffset(a, 50);
      expect(dy).toBeGreaterThanOrEqual(prev);
      prev = dy;
    }
  });

  it('本物の描画位置は、bornAt 直後は足元より上、0.3 秒後は足元。偽物は動かない', () => {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    const at = (fake, time) => {
      item.drawItem.mockClear();
      const stamp = { x: 0, z: base.player.z + 3, bornAt: 2, kind: ITEM_KINDS[0], fake };
      const ctx = { save() {}, restore() {}, translate() {}, scale() {}, getTransform: () => ({ a: 1 }) };
      drawTrail(ctx, { ...base, time, trail: [stamp] }, DEFAULT_TUNABLES);
      return item.drawItem.mock.calls[0][1].s;
    };
    const landed = at(false, 2 + DROP_SECONDS);
    const falling = at(false, 2);
    expect(falling.sy).toBeLessThan(landed.sy);
    expect(falling.sx).toBeGreaterThan(landed.sx);
    expect(at(true, 2)).toEqual(at(true, 2 + DROP_SECONDS));
    expect(landed.sy).toBeCloseTo(at(false, 9).sy, 9);
  });
});
