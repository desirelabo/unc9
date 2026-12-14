// 手前の人に隠れている人の判定（hiddenIds）と、指名（personAt）で隠れた人を選べないことを確かめる
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { personAt } from '../src/core/designate.js';
import { createInitialState } from '../src/core/state.js';
import { bodyRect, hiddenIds } from '../src/core/visibility.js';
import { project } from '../src/core/perspective.js';

const item = (id, x, dz, zoom = 1) => ({ id, dz, rect: bodyRect(x, dz, zoom) });

describe('hiddenIds', () => {
  it('真後ろで小さく重なる人は隠れ、横にずれた人・手前の人は隠れない', () => {
    const hidden = hiddenIds([item(1, 0, 3), item(2, 0, 9), item(3, 2, 9)]);
    expect(hidden.has(2)).toBe(true);
    expect(hidden.has(1)).toBe(false);
    expect(hidden.has(3)).toBe(false);
  });

  it('隠れた人は後ろの人を覆わない（手前から順に、隠れていない人だけが覆う）', () => {
    // 2 は 1 に隠れる。2 は 3 を覆うが、隠れた 2 は数えないので、1 が 3 を覆う分だけで決まる
    const only1 = hiddenIds([item(1, 0, 3), item(3, 0, 12)]).has(3);
    const via2 = hiddenIds([item(1, 0, 3), item(2, 0, 6), item(3, 0, 12)]).has(3);
    expect(via2).toBe(only1);
  });

  it('人の大きさの倍率（zoom）で長方形が変わる', () => {
    const a = bodyRect(0, 5, 1);
    const b = bodyRect(0, 5, 1.14);
    expect(b.b - b.t).toBeGreaterThan(a.b - a.t);
  });
});

describe('personAt（隠れた人は選べない）', () => {
  /** 犯人 1 人と群衆 1 人だけを、プレイヤーの正面に置く */
  function scene(nearDz, farDz) {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    const [culprit, crowd] = [
      base.people.find((p) => p.kind === 'culprit'),
      base.people.find((p) => p.kind === 'crowd'),
    ];
    const at = (p, dz) => ({ ...p, x: base.player.x, z: base.player.z + dz });
    return { ...base, people: [at(crowd, nearDz), at(culprit, farDz)], crowd, culprit };
  }

  it('真後ろに隠れた犯人は、その人の位置をタップしても選べない（手前の人が取る）', () => {
    const s = scene(3, 9);
    const f = project(0, 9);
    const id = personAt(s, f.sx, f.sy - 20);
    expect(id).toBe(s.crowd.id);
    expect(id).not.toBe(s.culprit.id);
  });

  it('隠れていない犯人は選べる', () => {
    const base = scene(3, 9);
    const s = { ...base, people: base.people.map((p) => (p.kind === 'culprit' ? { ...p, x: 2.5 } : p)) };
    const c = project(2.5 - s.player.x, 9);
    expect(personAt(s, c.sx, c.sy - 20)).toBe(s.culprit.id);
  });
});
