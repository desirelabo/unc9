import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { LOCK_BUTTON, canDesignate, inDesignateWindow, isSpotted, personAt } from '../src/core/designate.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';
import { projectOnCourse } from '../src/render/people.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 90, designateSeconds: 30, stepLimit: 99, crowdCount: 6 };
const at = (time) => ({ ...startRound(3, T), time });
const culpritOf = (s) => s.people.find((p) => p.kind === 'culprit');

describe('指名モード', () => {
  it('残り 30 秒（60 秒）から指名できる。それ以前と、designateSeconds 0 では指名できない', () => {
    expect(inDesignateWindow(at(59), T)).toBe(false);
    expect(inDesignateWindow(at(60), T)).toBe(true);
    expect(canDesignate(at(70), T)).toBe(true);
    expect(canDesignate(at(70), { ...T, designateSeconds: 0 })).toBe(false);
  });

  it('人をタップすると指名でき、指名のないまま確定ボタンを押しても確定しない', () => {
    let s = at(65);
    const { x, y } = LOCK_BUTTON;
    s = update(s, [{ type: 'tapAt', sx: x + 5, sy: y + 5 }], 0, T);
    expect(s.player.locked).toBe(false);
    const c = culpritOf(s);
    const it = projectOnCourse(s, c.z, c.x);
    const tap = { type: 'tapAt', sx: it.s.sx, sy: it.s.sy - 40 * it.s.scale };
    expect(personAt(s, tap.sx, tap.sy)).toBeGreaterThanOrEqual(0);
    s = update(s, [tap], 0, T);
    expect(s.player.pick).toBeGreaterThanOrEqual(0);
  });

  it('確定すると指名を変えられない。確定は時間が 0 になるまで判定されない', () => {
    let s = { ...at(70), player: { ...at(70).player, pick: 1 } };
    const { x, y } = LOCK_BUTTON;
    s = update(s, [{ type: 'tapAt', sx: x + 5, sy: y + 5 }], 0, T);
    expect(s.player.locked).toBe(true);
    s = update(s, [{ type: 'tapAt', sx: 195, sy: 400 }], 0.0001, T);
    expect(s.player.pick).toBe(1);
    expect(s.phase).toBe('playing');
  });

  it('時間切れの時点で、指名が犯人ならクリア（次へ）、違う・指名なしなら失敗（逃げられた）', () => {
    const base = at(89.99);
    const c = culpritOf(base);
    const hit = update({ ...base, player: { ...base.player, pick: c.id, locked: true } }, [], 0.02, T);
    expect(hit.phase).toBe('result');
    expect(hit.score.caught).toBe(true);
    const other = base.people.find((p) => p.kind !== 'culprit');
    const miss = update({ ...base, player: { ...base.player, pick: other.id, locked: true } }, [], 0.02, T);
    expect(miss.score).toMatchObject({ caught: false, reason: 'escaped' });
    const none = update(base, [], 0.02, T);
    expect(none.score).toMatchObject({ caught: false, reason: 'escaped' });
  });

  it('指名モードでは、見抜きの累計が満ちても途中では終わらない（時間切れまで続く）', () => {
    const base = at(40);
    const s = update({ ...base, player: { ...base.player, clue: 999 } }, [], 0.02, T);
    expect(s.phase).toBe('playing');
    expect(isSpotted(s, T)).toBe(false);
  });

  describe('タップ判定の最小の大きさ', () => {
    const base = at(65);
    const mk = (id, z, x = 0) => ({ ...base.people[0], id, z: base.player.z + z, x: base.player.x + x });
    const withPeople = (...people) => ({ ...base, people });
    const centerOf = (s, p) => {
      const it = projectOnCourse(s, p.z, p.x);
      return { sx: it.s.sx, sy: it.s.sy - (330 * it.s.scale) / 2, scale: it.s.scale };
    };

    it('遠い人は、胴体の中心から横に 20px でも当たり、30px では当たらない', () => {
      const far = mk(7, 60);
      const s = withPeople(far);
      const c = centerOf(s, far);
      expect(42 * c.scale + 14).toBeLessThan(20);
      expect(personAt(s, c.sx + 20, c.sy)).toBe(7);
      expect(personAt(s, c.sx - 20, c.sy)).toBe(7);
      expect(personAt(s, c.sx, c.sy + 20)).toBe(7);
      expect(personAt(s, c.sx + 30, c.sy)).toBe(-1);
      expect(personAt(s, c.sx, c.sy + 30)).toBe(-1);
    });

    it('近い人の判定は今までと同じ（胴体 + 余裕 14px）', () => {
      const near = mk(3, 2);
      const s = withPeople(near);
      const it = projectOnCourse(s, near.z, near.x);
      const halfW = 42 * it.s.scale + 14;
      const midY = it.s.sy - (330 * it.s.scale) / 2;
      expect(halfW).toBeGreaterThan(22);
      expect(personAt(s, it.s.sx + halfW - 1, midY)).toBe(3);
      expect(personAt(s, it.s.sx + halfW + 1, midY)).toBe(-1);
      expect(personAt(s, it.s.sx, it.s.sy + 13)).toBe(3);
      expect(personAt(s, it.s.sx, it.s.sy + 15)).toBe(-1);
    });

    it('判定が重なったら、いちばん手前の人を選ぶ', () => {
      const far = mk(1, 60);
      const nearer = mk(2, 55, 0.3);
      const s = withPeople(far, nearer);
      const a = centerOf(s, far);
      const b = centerOf(s, nearer);
      const sx = (a.sx + b.sx) / 2;
      const sy = (a.sy + b.sy) / 2;
      expect(Math.abs(sx - a.sx)).toBeLessThan(22);
      expect(Math.abs(sx - b.sx)).toBeLessThan(22);
      expect(personAt(s, sx, sy)).toBe(2);
      expect(personAt(withPeople(nearer, far), sx, sy)).toBe(2);
    });
  });
});
