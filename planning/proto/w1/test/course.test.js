// コースの座標変換（直線と円弧）の性質を確認する。
// 世界座標 (X, Y)：X が横（右が正）、Y が前。進行方向の角度 φ は 0 が前、右（時計回り）が正。
import { describe, expect, it } from 'vitest';
import {
  advanceAlong,
  curvatureAt,
  headingAt,
  toCamera,
  toWorld,
  wallsAt,
  zoneAt,
} from '../src/core/course.js';
import { CORRIDOR, DEFAULT_TUNABLES, PLATFORM } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const EPS = 1e-9;
const R = 10;
const L90 = (Math.PI * R) / 2;

/** 右へ 90° 曲がる半径 10m の円弧（長さ π·R/2） */
const RIGHT_90 = { segments: [{ kind: 'arc', length: L90, turn: Math.PI / 2 }] };
/** 左へ 90° 曲がる半径 10m の円弧 */
const LEFT_90 = { segments: [{ kind: 'arc', length: L90, turn: -Math.PI / 2 }] };
/** 直線だけのコース（segments が空） */
const EMPTY = { segments: [] };

/** 2つの数（または点の成分）が誤差 tol 以内で等しいか */
function near(a, b, tol = EPS) {
  return Math.abs(a - b) <= tol;
}

/** 点 p（{X, Y}）が (X, Y) と誤差 tol 以内で一致するか */
function pointNear(p, X, Y, tol = EPS) {
  return near(p.X, X, tol) && near(p.Y, Y, tol);
}

describe('toCamera（直線）', () => {
  it('segments が空なら、x − eye.x と s − eye.s に一致する', () => {
    const eye = { s: 3, x: 0.4 };
    for (const [s, x] of [
      [3, 0.4],
      [7.5, -1.2],
      [-2, 2],
      [40, 0],
    ]) {
      const c = toCamera(EMPTY, eye, s, x);
      expect(near(c.x, x - eye.x)).toBe(true);
      expect(near(c.dz, s - eye.s)).toBe(true);
    }
  });

  it('segments が空なら、toWorld は (x, s) をそのまま返し、向きは 0', () => {
    expect(pointNear(toWorld(EMPTY, 12, -0.5), -0.5, 12)).toBe(true);
    expect(near(headingAt(EMPTY, 12), 0)).toBe(true);
  });
});

describe('toWorld と headingAt（右へ 90° の円弧）', () => {
  it('終点は (10, 10)、向きは π/2', () => {
    expect(pointNear(toWorld(RIGHT_90, L90, 0), 10, 10)).toBe(true);
    expect(near(headingAt(RIGHT_90, L90), Math.PI / 2)).toBe(true);
  });

  it('途中（弧長 π·R/4）の中心線は (R(1−cos45°), R·sin45°) で、向きは π/4', () => {
    const s = L90 / 2;
    const c = Math.cos(Math.PI / 4);
    const si = Math.sin(Math.PI / 4);
    expect(pointNear(toWorld(RIGHT_90, s, 0), R * (1 - c), R * si)).toBe(true);
    expect(near(headingAt(RIGHT_90, s), Math.PI / 4)).toBe(true);
  });

  it('始点は原点、向きは 0', () => {
    expect(pointNear(toWorld(RIGHT_90, 0, 0), 0, 0)).toBe(true);
    expect(near(headingAt(RIGHT_90, 0), 0)).toBe(true);
  });

  it('終点の先（区間の外）は、終点の向きの直線が続く', () => {
    expect(pointNear(toWorld(RIGHT_90, L90 + 3, 0), 13, 10)).toBe(true);
    expect(near(headingAt(RIGHT_90, L90 + 3), Math.PI / 2)).toBe(true);
  });

  it('始点より手前（s < 0）は、始点の向きの直線が続く', () => {
    expect(pointNear(toWorld(RIGHT_90, -2, 0), 0, -2)).toBe(true);
    expect(near(headingAt(RIGHT_90, -2), 0)).toBe(true);
  });
});

describe('toWorld（区間の境目での連続性）', () => {
  const MIXED = {
    segments: [
      { kind: 'straight', length: 5 },
      { kind: 'arc', length: L90, turn: Math.PI / 2 },
      { kind: 'straight', length: 3 },
      { kind: 'arc', length: 4, turn: -Math.PI / 3 },
    ],
  };
  const total = 5 + L90 + 3 + 4;

  it('区間の境目の前後で、同じ x の点が 1e-6 以内で連続する', () => {
    const boundaries = [5, 5 + L90, 5 + L90 + 3];
    for (const b of boundaries) {
      for (const x of [-1, 0, 2]) {
        const before = toWorld(MIXED, b - 1e-9, x);
        const after = toWorld(MIXED, b + 1e-9, x);
        expect(near(before.X, after.X, 1e-6)).toBe(true);
        expect(near(before.Y, after.Y, 1e-6)).toBe(true);
      }
    }
  });

  it('コースの終わりの前後でも連続する', () => {
    const before = toWorld(MIXED, total - 1e-9, 1);
    const after = toWorld(MIXED, total + 1e-9, 1);
    expect(near(before.X, after.X, 1e-6)).toBe(true);
    expect(near(before.Y, after.Y, 1e-6)).toBe(true);
  });

  it('中心線からの横ずれ x は、進行方向の右法線 N(φ)=(cosφ, −sinφ) に沿う', () => {
    const s = 5 + L90 / 2;
    const phi = headingAt(MIXED, s);
    const center = toWorld(MIXED, s, 0);
    const p = toWorld(MIXED, s, 2);
    expect(near(p.X - center.X, 2 * Math.cos(phi))).toBe(true);
    expect(near(p.Y - center.Y, -2 * Math.sin(phi))).toBe(true);
  });
});

describe('toCamera（円弧の上での向き基準）', () => {
  it('目が円弧の終点（向き π/2）にいるとき、その先 2m は dz=2・x=0 に見える', () => {
    const eye = { s: L90, x: 0 };
    const c = toCamera(RIGHT_90, eye, L90 + 2, 0);
    expect(near(c.dz, 2)).toBe(true);
    expect(near(c.x, 0)).toBe(true);
  });

  it('目の右側（x=+1 側）にある点は、向きを基準にすると x=+1 になる', () => {
    const eye = { s: L90, x: 0 };
    const c = toCamera(RIGHT_90, eye, L90, 1);
    expect(near(c.dz, 0)).toBe(true);
    expect(near(c.x, 1)).toBe(true);
  });
});

describe('左カーブ（turn が負）', () => {
  it('終点は (−10, 10)、向きは −π/2（左へ曲がる）', () => {
    expect(pointNear(toWorld(LEFT_90, L90, 0), -10, 10)).toBe(true);
    expect(near(headingAt(LEFT_90, L90), -Math.PI / 2)).toBe(true);
  });

  it('横ずれ x の正負が右カーブと左右反転する（終点で x=+1 は右側 (−10, 11)）', () => {
    expect(pointNear(toWorld(LEFT_90, L90, 1), -10, 11)).toBe(true);
    expect(pointNear(toWorld(LEFT_90, L90, -1), -10, 9)).toBe(true);
  });

  it('左カーブは右カーブの鏡像になる（X を反転し、x の符号も反転した点と一致）', () => {
    for (const s of [L90 / 3, L90 / 2, L90]) {
      const left = toWorld(LEFT_90, s, 1.5);
      const right = toWorld(RIGHT_90, s, -1.5);
      expect(near(left.X, -right.X)).toBe(true);
      expect(near(left.Y, right.Y)).toBe(true);
    }
  });

  it('toCamera では、左カーブの終点は x が負（左）、右カーブでは正（右）に見える', () => {
    const eye = { s: 0, x: 0 };
    const left = toCamera(LEFT_90, eye, L90, 0);
    const right = toCamera(RIGHT_90, eye, L90, 0);
    expect(near(left.x, -10)).toBe(true);
    expect(near(right.x, 10)).toBe(true);
    expect(near(left.dz, 10)).toBe(true);
    expect(near(right.dz, 10)).toBe(true);
  });
});

describe('区間の種類（zoneAt）と壁の位置（wallsAt）', () => {
  /** ホーム 5m → 連絡通路 6m → 省略（ホーム）4m の順のコース */
  const MIXED_ZONE = {
    segments: [
      { kind: 'straight', length: 5, zone: 'platform' },
      { kind: 'straight', length: 6, zone: 'corridor' },
      { kind: 'straight', length: 4 },
    ],
  };

  it('区間ごとに、その s を含む区間の zone を返す', () => {
    expect(zoneAt(MIXED_ZONE, 2)).toBe('platform');
    expect(zoneAt(MIXED_ZONE, 8)).toBe('corridor');
    expect(zoneAt(MIXED_ZONE, 12)).toBe('platform');
  });

  it('区間の境目は、後ろの区間に属する（s=5 は通路）', () => {
    expect(zoneAt(MIXED_ZONE, 5)).toBe('corridor');
  });

  it('区間の外は端の区間の zone（s<0 は先頭、合計より先は末尾）', () => {
    expect(zoneAt(MIXED_ZONE, -3)).toBe('platform');
    expect(zoneAt(MIXED_ZONE, 100)).toBe('platform');
  });

  it('区間が無ければ platform', () => {
    expect(zoneAt(EMPTY, 4)).toBe('platform');
  });

  it('ホームの壁は左が無く（線路側）、右が PLATFORM.rightX', () => {
    expect(wallsAt(MIXED_ZONE, 2)).toEqual({ left: null, right: PLATFORM.rightX });
  });

  it('連絡通路の壁は CORRIDOR.leftX と CORRIDOR.rightX', () => {
    expect(wallsAt(MIXED_ZONE, 8)).toEqual({ left: CORRIDOR.leftX, right: CORRIDOR.rightX });
  });

  it('直線（区間なし）のホームは、左が無く右が PLATFORM.rightX', () => {
    expect(wallsAt(EMPTY, 0)).toEqual({ left: null, right: PLATFORM.rightX });
  });
});

describe('曲率（curvatureAt）と、横ずれの線の上の前進（advanceAlong）', () => {
  // 半径 8m の円弧（ゆるやかな曲がり）。曲率は 1/8
  const R8 = 8;
  const L8 = (Math.PI * R8) / 2;
  const RIGHT_R8 = {
    segments: [
      { kind: 'straight', length: 5, zone: 'platform' },
      { kind: 'arc', length: L8, turn: Math.PI / 2, zone: 'corridor' },
      { kind: 'straight', length: 5, zone: 'corridor' },
    ],
  };
  const LEFT_R8 = {
    segments: [{ kind: 'arc', length: L8, turn: -Math.PI / 2, zone: 'corridor' }],
  };
  /** 1 フレームの移動（0.1m）の許容誤差：1% */
  const STEP = 0.1;

  it('直線では曲率は 0（直線だけのコース・区間の中とも）', () => {
    expect(curvatureAt(EMPTY, 3)).toBe(0);
    expect(curvatureAt(RIGHT_R8, 2)).toBe(0);
    expect(curvatureAt(RIGHT_R8, 5 + L8 + 2)).toBe(0);
  });

  it('右折の弧の中では 1/8（右が正）、左折では −1/8', () => {
    expect(near(curvatureAt(RIGHT_R8, 5 + L8 / 2), 1 / 8, 1e-9)).toBe(true);
    expect(near(curvatureAt(LEFT_R8, L8 / 2), -1 / 8, 1e-9)).toBe(true);
  });

  it('直線だけのコースでは advanceAlong は s + dist（x によらない）', () => {
    expect(near(advanceAlong(EMPTY, 3, 2, STEP), 3 + STEP, 1e-12)).toBe(true);
    expect(near(advanceAlong(EMPTY, 3, -2, STEP), 3 + STEP, 1e-12)).toBe(true);
  });

  it.each([
    ['内側（右折で x=+2）', 2],
    ['外側（右折で x=−2）', -2],
  ])('右折の弧の%s を 0.1m 歩くと、実際の移動距離は 0.1m ±1%%', (_label, x) => {
    const s = 5 + L8 / 2;
    const s1 = advanceAlong(RIGHT_R8, s, x, STEP);
    const a = toWorld(RIGHT_R8, s, x);
    const b = toWorld(RIGHT_R8, s1, x);
    const moved = Math.hypot(b.X - a.X, b.Y - a.Y);
    expect(Math.abs(moved - STEP) / STEP).toBeLessThanOrEqual(0.01);
  });

  it('左折の弧でも、内側（x=−2）を 0.1m 歩くと実際の移動距離は 0.1m ±1%', () => {
    const s = L8 / 2;
    const s1 = advanceAlong(LEFT_R8, s, -2, STEP);
    const a = toWorld(LEFT_R8, s, -2);
    const b = toWorld(LEFT_R8, s1, -2);
    const moved = Math.hypot(b.X - a.X, b.Y - a.Y);
    expect(Math.abs(moved - STEP) / STEP).toBeLessThanOrEqual(0.01);
  });
});

describe('カーブの中での前進（sim の 1 フレーム：プレイヤーは実際に speed×dt 歩く）', () => {
  /** 半径 8m の右折（中心線の弧長 4π）。1 フレームの移動はこの弧の中で確かめる */
  const ARC8 = {
    segments: [{ kind: 'arc', length: 4 * Math.PI, turn: Math.PI / 2, zone: 'corridor' }],
  };
  const dt = 1 / 30;

  it.each([
    ['中央（x=0）', 0],
    ['内側（右折で x=+2）', 2],
    ['外側（右折で x=−2）', -2],
  ])('%s でも、1 フレームで実際に歩く距離は speed×dt ±1%%', (_label, x) => {
    const T = { ...DEFAULT_TUNABLES, crowdCount: 0 };
    const base = createInitialState(3, T, ARC8);
    // 横は動かさない（目標も今の位置・速さ 0）ので、移動は前進だけになる
    const s = {
      ...base,
      people: [],
      trail: [],
      player: { ...base.player, z: 2, x, targetX: x, vx: 0, steer: 0, slowUntil: 0 },
    };
    const next = advance(s, dt, T);
    expect(next.player.x).toBeCloseTo(x, 9);
    const a = toWorld(ARC8, s.player.z, x);
    const b = toWorld(ARC8, next.player.z, x);
    const moved = Math.hypot(b.X - a.X, b.Y - a.Y);
    expect(Math.abs(moved - 1.0 * dt) / (1.0 * dt)).toBeLessThanOrEqual(0.01);
  });
});
