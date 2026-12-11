// 自動調整：曲がったコース（tunables.curviness）での測り方
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { parseTunables } from '../src/core/tunables.js';
import { runEpisode, simulate } from '../tools/tune-lib.mjs';
import { visiblePeople } from '../tools/tune-vis.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 10 };
const DT = 1 / 30;

describe('曲がったコース（tunables.curviness）', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60 };

  it('既定は curviness 1（探索の対象外の固定値）。0 の simulate は直線、1 ならカーブ（arc）を含む', () => {
    expect(config.tunables).not.toContain('curviness');
    expect(simulate({ ...SHORT, curviness: 0 }, 1, DT).state.course.segments).toEqual([]);
    expect(simulate(SHORT, 1, DT).state.course.segments.some((seg) => seg.kind === 'arc')).toBe(true);
  });

  it('curviness 0 の指標は従来の直線と同じ値（同じシード・固定の調整値。キーの順は runEpisode の返り値）', () => {
    const golden = [3.024561, 0.673333, 0.49, 18, 2.615, 6.426667, 4.166667, 0, 0, 0, 0, 0, 0, 0];
    const fixed = parseTunables(
      'crowdCount:30,trailInterval:1,blurStrength:5,roundSeconds:20,stepLimit:4,culpritSway:1.5,crowdWidth:3.2,curviness:0',
    );
    const got = Object.values(runEpisode(fixed, 1, DT));
    got.forEach((v, i) => expect(v).toBeCloseTo(golden[i], 5));
  });

  it('curviness 1 でも straight と dodger の runEpisode は例外なく終わり、指標は有限の数になる', () => {
    for (const kind of ['straight', 'dodger'])
      for (const s of [1, 2, 3]) {
        const m = runEpisode({ ...LONG, curviness: 1 }, s, DT, { kind, bot: config.bot });
        Object.values(m).forEach((v) => expect(Number.isFinite(v)).toBe(true));
      }
  });

  it('弧に沿って 20m 先の人は、カメラから見た奥行きが 14m 以内なら見える（直線の弧長では見えない）', () => {
    // 半径 10m・90° の円弧のあと直線。s=20 の人は、カメラから見ると奥行き 10m
    const arc = { kind: 'arc', length: 5 * Math.PI, turn: Math.PI / 2 };
    const course = { segments: [arc, { kind: 'straight', length: 100 }] };
    const people = [{ id: 1, kind: 'crowd', x: 0, z: 20, speed: 0 }];
    expect(visiblePeople({ player: { x: 0, z: 0 }, course, people }).has(1)).toBe(true);
    expect(visiblePeople({ player: { x: 0, z: 0 }, course: STRAIGHT_COURSE, people }).has(1)).toBe(false);
  });

  it('連絡通路の角の向こうの人は、見えないものとして visiblePeople に入らない（手前の人は入る）', () => {
    // 通路の直線 5m → 右折（半径 2.6m・90°）→ 直線 10m。2本目の直線の人は、1本目の右の壁に隠れる
    const corner = {
      segments: [
        { kind: 'straight', length: 5, zone: 'corridor' },
        { kind: 'arc', length: (2.6 * Math.PI) / 2, turn: Math.PI / 2, zone: 'corridor' },
        { kind: 'straight', length: 10, zone: 'corridor' },
      ],
    };
    const player = { x: 0, z: 0 };
    const ahead = { id: 1, kind: 'crowd', x: 0, z: 3, speed: 0 };
    const behindCorner = { id: 2, kind: 'crowd', x: 0, z: 12, speed: 0 };
    const seen = visiblePeople({ player, course: corner, people: [ahead, behindCorner] });
    expect(seen.has(1)).toBe(true);
    expect(seen.has(2)).toBe(false);
  });
});
