// 顔の組み立て（福笑い）の描画：確定後の小カード（Q）と結果画面の顔（R）、動きを減らす設定
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { CANCEL_SECONDS, LOCK_BUTTON } from '../src/core/designate.js';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { designateLayout } from '../src/render/designate/designate-view.js';
import { MONTAGE_CARD, lockCardItems, lockProgress } from '../src/render/designate/montage.js';
import { reduceMotion, setReduceMotion } from '../src/render/shared/motion-pref.js';
import {
  culpritIdOf,
  faceProgress,
  resultElapsed,
  resultFaceItems,
} from '../src/render/result/result-faces.js';
import { resultLayout } from '../src/render/ui/ui-layout.js';
import { BANNER, MOTION } from '../src/render/ui/ui-tokens.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 90, designateSeconds: 30, stepLimit: 3, crowdCount: 6 };
const base = startRound(3, T);
const lockedAt = (dt, pick = 2) => ({
  ...base,
  time: 70 + dt,
  player: { ...base.player, pick, locked: true, lockedAt: 70 },
});
const BASE_MODEL = { round: 2, points: 40, items: 1, itemGoal: 3, fakeHint: 'x' };
const finite = (items) =>
  items.every((it) =>
    ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'w', 'h', 'r'].every((k) => !(k in it) || Number.isFinite(it[k])),
  );
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

afterEach(() => setReduceMotion(false));

describe('Q：確定後の小カード', () => {
  it('確定していない・取り消した後は出ない', () => {
    const open = { ...base, time: 70, player: { ...base.player, pick: 2 } };
    expect(lockCardItems(open)).toEqual([]);
    expect(
      lockCardItems({ ...lockedAt(1), player: { ...lockedAt(1).player, locked: false, lockedAt: -1 } }),
    ).toEqual([]);
    expect(lockProgress(open)).toBe(-1);
  });

  it('確定後は進み具合が増え、CANCEL_SECONDS で 1。描画も増える', () => {
    const ps = [0, 1, 2.5, CANCEL_SECONDS].map((dt) => lockProgress(lockedAt(dt)));
    expect(ps[0]).toBe(0);
    expect(ps[1]).toBeCloseTo(1 / CANCEL_SECONDS);
    expect(ps[1]).toBeLessThan(ps[2]);
    expect(ps[3]).toBe(1);
    expect(lockCardItems(lockedAt(CANCEL_SECONDS)).length).toBeGreaterThan(lockCardItems(lockedAt(0)).length);
  });

  it('案内帯・確定／取り消しボタンと重ならず、座標は有限。designateLayout に含まれる', () => {
    const items = lockCardItems(lockedAt(3));
    expect(finite(items)).toBe(true);
    expect(overlap(MONTAGE_CARD, BANNER)).toBe(false);
    expect(overlap(MONTAGE_CARD, LOCK_BUTTON)).toBe(false);
    const rects = items.filter((it) => it.kind === 'rect' || it.kind === 'circle');
    expect(rects.every((it) => (it.y ?? 0) < LOCK_BUTTON.y)).toBe(true);
    const layout = designateLayout(lockedAt(3), T);
    expect(layout.length).toBeGreaterThan(items.length);
    expect(
      designateLayout({ ...lockedAt(3), player: { ...lockedAt(3).player, locked: false } }, T).length,
    ).toBeLessThan(layout.length);
  });

  it('顔は指名した人だけ（別の人にすると形が変わる）', () => {
    expect(JSON.stringify(lockCardItems(lockedAt(5, 2)))).not.toBe(
      JSON.stringify(lockCardItems(lockedAt(5, 4))),
    );
  });
});

describe('動きを減らす設定', () => {
  it('true なら確定直後でも即 1、結果の顔も即完成', () => {
    expect(reduceMotion()).toBe(false);
    setReduceMotion(true);
    expect(lockProgress(lockedAt(0))).toBe(1);
    expect(faceProgress(0, 1, 2)).toBe(1);
    setReduceMotion(false);
    expect(faceProgress(0, 0, 1)).toBe(0);
  });
});

describe('R：結果画面の顔', () => {
  const slotsOf = (verdict) =>
    resultLayout({ ...BASE_MODEL, reason: verdict === 'correct' ? 'spotted' : 'escaped', verdict });
  const faces = (verdict, elapsed, pickId = 2, culpritId = 5) =>
    resultFaceItems({ seed: 3, pickId, culpritId, verdict, slots: slotsOf(verdict), elapsed });
  const heads = (items) => items.filter((it) => it.kind === 'rect' && it.fill === 'plate' && it.h > 40);

  it('ハズレで 2 つ・当たりと指名なしで 1 つ（顔の場所の数）', () => {
    expect(heads(faces('wrong', 2))).toHaveLength(2);
    expect(heads(faces('correct', 2, 5, 5))).toHaveLength(1);
    expect(heads(faces('none', 2, -1))).toHaveLength(1);
    expect(faces(undefined, 2)).toEqual([]);
    expect(faces('wrong', 2, 2, -1)).toEqual([]);
  });

  it('犯人の顔は犯人の番号から（指名した人の番号を変えても変わらない）、有限な座標', () => {
    const a = faces('none', 2, -1, 5);
    expect(JSON.stringify(a)).toBe(JSON.stringify(faces('none', 2, 9, 5)));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(faces('none', 2, -1, 6)));
    expect(finite(faces('wrong', 1))).toBe(true);
  });

  it('組み立ては経過秒で進み、1.6 秒前後で全員完成（同じ入力で同じ形）', () => {
    const total = MOTION.montageResult / 1000;
    expect(faces('wrong', 0.2).length).toBeLessThan(faces('wrong', 1).length);
    expect(JSON.stringify(faces('wrong', total))).toBe(JSON.stringify(faces('wrong', total + 5)));
    expect(JSON.stringify(faces('wrong', 1))).toBe(JSON.stringify(faces('wrong', 1)));
    expect(faceProgress(total, 1, 2)).toBeCloseTo(1);
  });

  it('reduceMotion なら経過 0 でも完成形', () => {
    const done = JSON.stringify(faces('wrong', 9));
    setReduceMotion(true);
    expect(JSON.stringify(faces('wrong', 0))).toBe(done);
  });

  it('経過秒：最初に描いてから数え、間が空くか key が変われば数え直す', () => {
    expect(resultElapsed('a', 1000)).toBe(0);
    expect(resultElapsed('a', 1500)).toBeCloseTo(0.5);
    expect(resultElapsed('b', 1600)).toBe(0);
    expect(resultElapsed('b', 1600 + MOTION.montageResult + 1)).toBe(0);
  });
});

describe('kind は犯人の特定にしか使わない', () => {
  it('culpritIdOf は kind が culprit の人の番号', () => {
    expect(
      culpritIdOf([
        { id: 1, kind: 'bystander' },
        { id: 4, kind: 'culprit' },
      ]),
    ).toBe(4);
    expect(culpritIdOf([{ id: 1, kind: 'x' }])).toBe(-1);
  });
  it('顔を作る描画ファイルは kind を読まない（result-faces.js は culpritIdOf の 1 か所だけ）', () => {
    const src = (f) => readFileSync(new URL(`../src/render/${f}`, import.meta.url), 'utf8');
    expect(src('designate/montage.js')).not.toMatch(/\.kind\b/);
    expect(src('result/result-faces.js').match(/\bp\.kind\b/g) ?? []).toHaveLength(1);
  });

  it('経過が無限大（種明かしのあと）なら顔は完成済み（0 に戻らない）', () => {
    expect(faceProgress(Infinity, 0, 1)).toBe(1);
    expect(faceProgress(Infinity, 1, 2)).toBe(1);
  });
});
