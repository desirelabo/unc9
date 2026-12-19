// 掲示板のほかの画面の部品：指名の印と板・返事・案内・手応え・速さの目盛り・結果。どれも状態を書き換えない。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAKE, DEFAULT_TUNABLES as T, PERSON_BODY, SCREEN, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { LOCK_BUTTON } from '../src/core/designate.js';
import { REVEAL_SECONDS, startRound } from '../src/core/rules.js';
import { deepFreeze } from '../src/core/state.js';
import { BOARD_BOX, boardTilt } from '../src/render/board/board-view.js';
import { gaugeGrid, speedLabel } from '../src/render/board/speed-gauge.js';
import { lockPlate, missReply, pickMark } from '../src/render/designate/designate-view.js';
import { FX_SECONDS, ageWithin, drawFx } from '../src/render/effects/fx.js';
import { projectOnCourse } from '../src/render/people/people.js';
import { sizeScaleOf } from '../src/render/people/person-variant.js';
import { arrowSpots } from '../src/render/player/floor-arrows.js';
import { drawResult, nextPlate, verdictOf } from '../src/render/result/result.js';
import { TIP_BOX, tipAt } from '../src/render/result/reveal-tips.js';
import { setReduceMotion } from '../src/render/shared/motion-pref.js';
import { tutorialAlpha } from '../src/render/ui/tutorial.js';
import { UI_COLOR } from '../src/render/ui/ui-tokens.js';
import { proxyRecorder } from './helpers/fake-ctx.js';

vi.mock('../src/render/board/board-view.js', async (load) => ({
  ...(await load()),
  drawEndingBoard: vi.fn(),
}));
afterEach(() => setReduceMotion(false));

const open = T.roundSeconds - T.designateSeconds;
const at = (time, player = {}, over = {}) => {
  const s = startRound(3, T);
  return deepFreeze({ ...s, time, ...over, player: { ...s.player, ...player } });
};
const seenPerson = (s) => s.people.find((p) => projectOnCourse(s, p.z, p.x));

describe('指名', () => {
  it('印は足元と頭の高さ（遠近 × 体の大きさ）に付く。指名なしは null', () => {
    const base = at(open + 4);
    expect(pickMark(base)).toBeNull();
    const p = seenPerson(base);
    const it = projectOnCourse(base, p.z, p.x);
    const m = pickMark(at(open + 4, { pick: p.id }));
    expect(m).toMatchObject({ x: it.s.sx, foot: it.s.sy, part: 1 });
    expect(m.foot - m.head).toBeCloseTo(PERSON_BODY.height * it.s.scale * sizeScaleOf(base.seed, p.id), 6);
  });

  it('確定すると、判定までの残りだけ輪の弧が残る', () => {
    const p = seenPerson(at(0));
    const s = (age) => at(open + 4 + age, { pick: p.id, locked: true, lockedAt: open + 4 });
    expect(pickMark(s(2.5)).part).toBeCloseTo(0.5, 6);
  });

  it('板：指名前は無し、指名すると光る「この人です」、確定後 5 秒は「取り消す」、過ぎると無し', () => {
    expect(lockPlate(at(open + 4))).toBeNull();
    expect(lockPlate(at(open + 4, { pick: 1 }))).toEqual({ text: 'この人です', lit: true });
    const locked = (age) => lockPlate(at(open + age, { pick: 1, locked: true, lockedAt: open }));
    expect(locked(3)).toEqual({ text: '取り消す', lit: false });
    expect(locked(5.1)).toBeNull();
  });

  it('板は 48px 以上で、操作域・画面の外・掲示板にかからない（U-S2・U-S3）', () => {
    const { x, y, w, h } = LOCK_BUTTON;
    expect(Math.min(w, h)).toBeGreaterThanOrEqual(48);
    expect(y + h).toBeLessThanOrEqual(THUMB_ZONE_TOP);
    expect(x + w).toBeLessThanOrEqual(SCREEN.width);
    expect(y).toBeGreaterThan(BOARD_BOX.y + BOARD_BOX.h);
  });

  it('選べないタップへの返事は 1 秒だけ。確定後は出さない', () => {
    const miss = (age, why, o = {}) =>
      missReply(at(50 + age, { tapMiss: { at: 50, sx: 5, sy: 300, why }, ...o }));
    expect(miss(0.1, 'none').text).toBe('誰もいない');
    expect(miss(0.9, 'hidden').text).toBe('隠れている');
    expect(miss(1.1, 'none')).toBeNull();
    expect(miss(0.1, 'none', { locked: true })).toBeNull();
    expect(miss(0.1, 'none').x).toBeGreaterThanOrEqual(50); // 端でも字が切れない
  });
});

describe('案内・手応え・目盛り', () => {
  it('操作の案内は 1 面の最初の 4.5 秒だけ', () => {
    expect([0, 4.25, 5].map((t) => tutorialAlpha(at(t)))).toEqual([1, 0.5, 0]);
    const s = at(1);
    expect(tutorialAlpha({ ...s, score: { ...s.score, round: 2 } })).toBe(0);
  });

  it('手応えは起きてから決まった時間だけ描く', () => {
    expect([ageWithin(5, -1, 1), ageWithin(5, 5.1, 1), ageWithin(5, 4, 1)]).toEqual([-1, -1, -1]);
    const calls = (time, p) => {
      const r = proxyRecorder();
      drawFx(r.ctx, at(time, p));
      return r.calls.length;
    };
    expect(calls(10, {})).toBe(0);
    expect(calls(10.1, { steppedAt: 10 })).toBeGreaterThan(0);
    expect(calls(10 + FX_SECONDS.splash + 0.01, { steppedAt: 10 })).toBe(0);
    expect(calls(10.1, { pickedAt: 10, pickedPoints: 15 })).toBeGreaterThan(0);
    expect(calls(10 + FX_SECONDS.pick + 0.01, { pickedAt: 10 })).toBe(0);
  });

  it('目盛りは速いほど光る点が多く、長さは指の距離と同じ。0 は「停止」', () => {
    const sum = (v) => gaugeGrid(v).grid.cells.reduce((a, b) => a + b, 0);
    expect(sum(1)).toBeGreaterThan(sum(0.5));
    expect(sum(0.5)).toBeGreaterThan(sum(0));
    expect(Math.abs(gaugeGrid(1).grid.rows * 3.8 - BRAKE.fullPx)).toBeLessThanOrEqual(3.8);
    expect([0, 0.5, 1].map(speedLabel)).toEqual(['停止', '50', '100']);
  });

  it('床の矢印は床に固定（歩くと近づく）で、止まれば動かない', () => {
    const [a, b] = [arrowSpots(10), arrowSpots(10.1)];
    expect(a.slice(1).every((z) => b.includes(z) || a.includes(z))).toBe(true);
    for (const z of a) expect(Math.abs(z / 0.8 - Math.round(z / 0.8))).toBeLessThan(1e-9);
    expect(arrowSpots(10)).toEqual(a);
  });

  it('掲示板の揺れは小さく、踏んで 1.4 秒で収まる。動きを減らす設定では揺れない', () => {
    const tilt = (age) => Math.abs(boardTilt(at(20 + age, { steppedAt: 20 })));
    for (let t = 0; t < 3; t += 0.05) expect(tilt(t)).toBeLessThan(0.03);
    expect(tilt(1.5)).toBeLessThanOrEqual(0.004);
    setReduceMotion(true);
    expect(tilt(0.1)).toBe(0);
  });
});

describe('結果', () => {
  const ended = (reason, pickOf, age = 20) => {
    const s = startRound(1, T);
    const culprit = s.people.find((p) => p.kind === 'culprit').id;
    const score = { ...s.score, reason, endedAt: 60, points: 30 };
    return deepFreeze({
      ...s,
      phase: 'result',
      time: 60 + age,
      score,
      player: { ...s.player, pick: pickOf(culprit) },
    });
  };
  const [hit, miss, none] = [(id) => id, (id) => (id ? 0 : 1), () => -1];

  it('指名の正誤を判定する。踏みすぎは対象外', () => {
    expect(verdictOf(ended('spotted', hit), T)).toBe('correct');
    expect(verdictOf(ended('escaped', miss), T)).toBe('wrong');
    expect(verdictOf(ended('escaped', none), T)).toBe('none');
    expect(verdictOf(ended('stepped', miss), T)).toBeUndefined();
  });

  it('U-S4 押せない間は消えた板で「あと N 秒」、押せるようになると光る', () => {
    expect(nextPlate(ended('spotted', hit, REVEAL_SECONDS + 0.1))).toEqual({ text: 'あと 1 秒', lit: false });
    expect(nextPlate(ended('spotted', hit))).toEqual({ text: '次の面へ', lit: true });
    expect(nextPlate(ended('escaped', miss))).toEqual({ text: 'もう一度', lit: true });
  });

  it.each([
    ['spotted', hit, 'paper'],
    ['escaped', miss, 'ink'],
    ['escaped', none, 'ink'],
    ['stepped', none, 'ink'],
  ])('%s：凍結した状態でも描け、地は %s。数はすべて有限', (reason, pick, bg) => {
    const { calls, ctx } = proxyRecorder({ recordSets: true });
    drawResult(ctx, ended(reason, pick), T, 5);
    expect(calls.find(([n, k]) => n === 'set' && k === 'fillStyle')[2]).toBe(UI_COLOR[bg]);
    expect(calls.flat().some((v) => v === 'NaN' || v === 'Infinity')).toBe(false);
  });

  it('U-S9・U-S10 ヒントは 1 面だけ 1 秒ごとに 3 枚、画面の下の帯に出る', () => {
    expect(new Set([0.1, 1.1, 2.1].map((t) => tipAt(t, 1))).size).toBe(3);
    expect([tipAt(3.1, 1), tipAt(0.1, 2)]).toEqual([null, null]);
    expect(TIP_BOX.y).toBeGreaterThanOrEqual(THUMB_ZONE_TOP);
  });
});
