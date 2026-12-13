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
});
