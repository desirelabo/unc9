// 通路の壁の案内板（素数の紋章・星形 {p/q}）の性質を確認する。描画（draw）は呼ばず、星の頂点と板の位置だけを見る。
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/state.js';
import { signItems, starFor, starPoints } from '../src/render/wall-signs.js';

/** 直線のホーム（区間が空。既定の STRAIGHT_COURSE と同じ） */
const STRAIGHT = { segments: [] };

/** 素数の判定（小さい数だけなので試し割りで足りる） */
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** 最大公約数（ユークリッドの互除法） */
function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

describe('starFor（seed から星形を選ぶ）', () => {
  it('seed で 4 種のどれかを返し、p は素数、q と p は互いに素、1 < q < p/2', () => {
    const allowed = [
      { p: 5, q: 2 },
      { p: 7, q: 3 },
      { p: 11, q: 4 },
      { p: 13, q: 5 },
    ];
    for (let seed = 0; seed < 40; seed++) {
      const star = starFor(seed);
      expect(allowed).toContainEqual(star);
      expect(isPrime(star.p)).toBe(true);
      expect(gcd(star.p, star.q)).toBe(1);
      expect(star.q > 1 && star.q < star.p / 2).toBe(true);
    }
  });

  it('隣の seed では星形が変わる（遊ぶたびに p が変わる）', () => {
    expect(starFor(1)).not.toEqual(starFor(2));
  });

  it('同じ seed なら同じ星形を返す（再現できる）', () => {
    expect(starFor(7)).toEqual(starFor(7));
  });
});

describe('starPoints（星形の頂点の列）', () => {
  it('p+1 点で、最初と最後が同じ点', () => {
    const pts = starPoints(7, 3, { x: 0, y: 0 }, 1);
    expect(pts.length).toBe(8);
    expect(pts[0]).toEqual(pts[pts.length - 1]);
  });

  it('全部の点が中心から半径 r にある', () => {
    const pts = starPoints(11, 4, { x: 2, y: -3 }, 5);
    for (const pt of pts) {
      expect(Math.hypot(pt.x - 2, pt.y + 3)).toBeCloseTo(5, 9);
    }
  });

  it('上向きの頂点（中心より上）から始まる', () => {
    const [first] = starPoints(5, 2, { x: 0, y: 0 }, 1);
    expect(first.x).toBeCloseTo(0, 9);
    expect(first.y).toBeCloseTo(-1, 9);
  });

  it('{7/3} はすべての頂点をちょうど 1 回ずつ通る（一筆書き）', () => {
    const p = 7;
    const q = 3;
    const vertices = starPoints(p, 1, { x: 0, y: 0 }, 1).slice(0, p);
    const path = starPoints(p, q, { x: 0, y: 0 }, 1).slice(0, p);
    const visited = path.map((pt) => vertices.findIndex((v) => Math.hypot(v.x - pt.x, v.y - pt.y) < 1e-9));
    expect(visited.every((i) => i >= 0)).toBe(true);
    expect(new Set(visited).size).toBe(p);
  });
});

describe('signItems（通路の壁の案内板）', () => {
  it('板の位置は 15m おき（s ≡ 7 mod 15）で、目の前 2〜30m に入るものだけ', () => {
    const state = {
      ...createInitialState(1, undefined, STRAIGHT),
      player: { ...createInitialState(1).player, z: 0.5 },
    };
    const items = signItems(state);
    const dzs = items.map((it) => it.dz).sort((a, b) => a - b);
    expect(dzs.length).toBe(2);
    expect(dzs[0]).toBeCloseTo(7 - 0.5 - 0.5 + 0.01, 6);
    expect(dzs[1]).toBeCloseTo(22 - 0.5 - 0.5 + 0.01, 6);
    for (const dz of dzs) {
      expect(dz).toBeGreaterThanOrEqual(2);
      expect(dz).toBeLessThanOrEqual(30);
    }
  });

  it('直線のコースでは、板の dz が s − 目の位置に一致する', () => {
    const base = createInitialState(3, undefined, STRAIGHT);
    const state = { ...base, player: { ...base.player, z: 1.25 } };
    const dzs = signItems(state).map((it) => it.dz);
    expect(dzs.length).toBeGreaterThan(0);
    for (const dz of dzs) {
      const s = dz + 1.25 + 0.5 - 0.01;
      expect(Math.abs((s - 7) / 15 - Math.round((s - 7) / 15))).toBeLessThan(1e-6);
    }
  });

  it('板の dz は、板を含む壁の帯より小さく、0.5m 手前の人より大きい（描く順番：帯→板→手前の人）', () => {
    const base = createInitialState(3, undefined, STRAIGHT);
    const eye = { s: 0.5, x: base.player.x };
    const state = { ...base, player: { ...base.player, z: eye.s } };
    const [board] = signItems(state);
    // 板の中心 s=7 を含む帯：0.5m 刻みの帯の手前端は 7.0（dz 6.5）
    const bandDz = 7.0 - eye.s;
    // 0.5m 手前（s=6.5）の人の dz
    const personDz = 6.5 - eye.s;
    expect(board.dz).toBeLessThan(bandDz);
    expect(board.dz).toBeGreaterThan(personDz);
  });
});
