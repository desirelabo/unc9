import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import {
  CANCEL_SECONDS,
  LOCK_BUTTON,
  canCancel,
  canDesignate,
  inDesignateWindow,
  isSpotted,
  personAt,
} from '../src/core/designate.js';
import { SIZE_SCALES, sizeScaleOf } from '../src/core/person-size.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';
import { paintHalfWidth } from '../src/core/visibility.js';
import { projectOnCourse } from '../src/render/people/people.js';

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

    it('近い人の判定は、絵の外形（胴体＋PAINT_PAD、人の大きさの倍率つき）か、胴体＋余裕 14px の広いほう', () => {
      const near = mk(3, 2);
      const s = withPeople(near);
      const it = projectOnCourse(s, near.z, near.x);
      const k = it.s.scale * sizeScaleOf(s.seed, near.id);
      const halfW = Math.max(paintHalfWidth(it.s.scale, sizeScaleOf(s.seed, near.id)), 42 * k + 14);
      const midY = it.s.sy - (330 * k) / 2;
      expect(halfW).toBeGreaterThan(22);
      expect(personAt(s, it.s.sx + halfW - 1, midY)).toBe(3);
      expect(personAt(s, it.s.sx + halfW + 1, midY)).toBe(-1);
      expect(personAt(s, it.s.sx, it.s.sy + 13)).toBe(3);
      expect(personAt(s, it.s.sx, it.s.sy + 15)).toBe(-1);
    });

    it('大きい人の判定の上端は、小さい人は中くらいより低く、大きい人は高い（人の大きさの倍率）', () => {
      const s0 = withPeople(mk(3, 2));
      const ids = [...Array(200).keys()];
      const small = ids.find((id) => sizeScaleOf(s0.seed, id) === SIZE_SCALES[0]);
      const large = ids.find((id) => sizeScaleOf(s0.seed, id) === SIZE_SCALES[2]);
      const topHit = (id) => {
        const p = mk(id, 2);
        const s = withPeople(p);
        const it = projectOnCourse(s, p.z, p.x);
        const y = it.s.sy - (330 * it.s.scale + 14); // 中くらいの人の判定の上端
        return personAt(s, it.s.sx, y) === id;
      };
      expect(topHit(large)).toBe(true);
      expect(topHit(small)).toBe(false);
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

describe('確定の取り消し（確定から 5 秒だけ）', () => {
  const { x, y } = LOCK_BUTTON;
  const press = (s) => update(s, [{ type: 'tapAt', sx: x + 5, sy: y + 5 }], 0, T);
  const locked = () => press({ ...at(70), player: { ...at(70).player, pick: 1 } });

  it('確定すると lockedAt が入り、猶予の間はボタンで取り消せて、指名は残る', () => {
    const s = locked();
    expect(CANCEL_SECONDS).toBe(5);
    expect(s.player.lockedAt).toBe(70);
    expect(canCancel({ ...s, time: 74.9 })).toBe(true);
    const back = press({ ...s, time: 74.9 });
    expect(back.player).toMatchObject({ locked: false, lockedAt: -1, pick: 1 });
  });

  it('猶予が過ぎたら取り消せず確定のまま。猶予の間でもボタン以外のタップでは指名は変わらない', () => {
    const s = locked();
    expect(canCancel({ ...s, time: 75 })).toBe(false);
    expect(press({ ...s, time: 75 }).player.locked).toBe(true);
    const other = update({ ...s, time: 72 }, [{ type: 'tapAt', sx: 195, sy: 400 }], 0, T);
    expect(other.player).toMatchObject({ locked: true, pick: 1 });
  });

  it('取り消したあとは、指名を替えて確定し直せる', () => {
    const back = press({ ...locked(), time: 71 });
    const again = press({ ...back, player: { ...back.player, pick: 2 } });
    expect(again.player).toMatchObject({ locked: true, pick: 2, lockedAt: 71 });
  });
});

describe('見抜きの累計（clue）は勝敗に使わない', () => {
  it('時間切れで指名がなければ、clue が満ちていても見抜いていない', () => {
    const base = startRound(3, T);
    const s = update({ ...base, time: 89.99, player: { ...base.player, clue: 999 } }, [], 0.02, T);
    expect(isSpotted(s, T)).toBe(false);
    expect(s.score).toMatchObject({ caught: false, reason: 'escaped' });
  });
});
