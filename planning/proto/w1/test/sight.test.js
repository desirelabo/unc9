// 見通し（壁に遮られず見えるか）の判定を確認する。
// 直線と、右へ 90° 折れる連絡通路（半径 2.6m の円弧）で、曲がり角の先が隠れることを見る。
import { describe, expect, it } from 'vitest';
import { CORRIDOR } from '../src/core/constants.js';
import { lineOfSight } from '../src/core/sight.js';

/** 直線だけのコース（ホーム） */
const EMPTY = { segments: [] };
/** 直線の連絡通路（両側が壁） */
const CORRIDOR_LINE = { segments: [{ kind: 'straight', length: 30, zone: 'corridor' }] };

const R = 2.6;
const L90 = (Math.PI * R) / 2;
/** 手前 4m の連絡通路、右へ 90° の角（半径 2.6m）、その先 10m の連絡通路 */
const BEND = {
  segments: [
    { kind: 'straight', length: 4, zone: 'corridor' },
    { kind: 'arc', length: L90, turn: Math.PI / 2, zone: 'corridor' },
    { kind: 'straight', length: 10, zone: 'corridor' },
  ],
};
/** 角の終点の弧長（角を曲がり終えた位置） */
const CORNER_END = 4 + L90;

describe('lineOfSight（直線）', () => {
  it('ホームの直線では、壁の内側どうしは常に見える', () => {
    const eye = { s: 0, x: 0 };
    for (const s of [0.5, 3, 10, 25]) {
      for (const x of [-1.5, -0.4, 0, 2, 4.5]) {
        expect(lineOfSight(EMPTY, eye, s, x)).toBe(true);
      }
    }
  });

  it('連絡通路の直線でも、壁の内側どうしは見える（目が左寄りでも）', () => {
    const eye = { s: 1, x: -1.2 };
    expect(lineOfSight(CORRIDOR_LINE, eye, 20, 1.8)).toBe(true);
    expect(lineOfSight(CORRIDOR_LINE, eye, 6, -1.6)).toBe(true);
  });

  it('連絡通路で、点が右の壁の外（x > CORRIDOR.rightX）にあれば見えない', () => {
    expect(lineOfSight(CORRIDOR_LINE, { s: 0, x: 0 }, 10, CORRIDOR.rightX + 0.2)).toBe(false);
  });
});

describe('lineOfSight（右へ 90° の角）', () => {
  it('曲がる前の 3m 先の点は見える', () => {
    expect(lineOfSight(BEND, { s: 0, x: 0 }, 3, 0)).toBe(true);
  });

  it('角を曲がった 6m 先の点は、壁に遮られて見えない', () => {
    expect(lineOfSight(BEND, { s: 0, x: 0 }, CORNER_END + 6, 0)).toBe(false);
  });

  it('目が角を曲がった後なら、同じ通路の先の点は見える', () => {
    const eye = { s: CORNER_END + 1, x: 0 };
    expect(lineOfSight(BEND, eye, CORNER_END + 5, 0)).toBe(true);
  });
});
