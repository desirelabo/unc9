// 人の姿勢（src/render/people/person-pose.js）の約束を確かめる：コマ落とし・かがみ・傾き・呼吸・段階の数
import { describe, expect, it } from 'vitest';
import { PERSON_BODY } from '../src/core/constants.js';
import {
  CROUCH_STAGES,
  breathScale,
  crouchOfStage,
  figureLayout,
  frameTime,
  JELLY_BANDS,
  jellyOffsets,
  kindOfStage,
  leanAngle,
  poseOf,
  stageOf,
} from '../src/render/people/person-pose.js';

const DEG = Math.PI / 180;
const TUN = { bodyChaos: 0.7, peopleFps: 12 };
/** 人の id だけを持つ最小の人（姿勢は id・シード・時刻だけで決まる） */
const person = (id) => ({ id });
/** 0〜1 を n 等分した値の列（両端を含む） */
const linspace = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('コマ落とし（peopleFps）', () => {
  it('(a) peopleFps 12 では 1/12 秒の区切りの中で時刻が固定され、姿勢も変わらない', () => {
    const fps = 12;
    const t0 = 3;
    expect(frameTime(t0 + 0.01, fps)).toBeCloseTo(t0, 9);
    expect(frameTime(t0 + 1 / 12 - 0.001, fps)).toBeCloseTo(t0, 9);
    expect(frameTime(t0 + 1 / 12 + 0.001, fps)).toBeCloseTo(t0 + 1 / 12, 9);
    expect(poseOf(person(7), 1, t0 + 0.01, TUN)).toEqual(poseOf(person(7), 1, t0 + 0.06, TUN));
  });

  it('(a) 区切りをまたぐと姿勢が変わりうる（40 人のうち少なくとも 1 人は変わる）', () => {
    const changed = Array.from({ length: 40 }, (_, id) => id).some((id) => {
      const a = poseOf(person(id), 1, 3, TUN);
      const b = poseOf(person(id), 1, 3 + 1 / 12, TUN);
      return JSON.stringify(a) !== JSON.stringify(b);
    });
    expect(changed).toBe(true);
  });

  it('(a) peopleFps 0 なら時刻は毎回そのまま（滑らか）', () => {
    expect(frameTime(0.123, 0)).toBe(0.123);
    expect(frameTime(7.777, 0)).toBe(7.777);
  });
});

describe('かがみ（crouch）・脚の形', () => {
  it('(b) crouch 1 で体の高さが 15〜20% 低く、足の位置（原点）は変わらない', () => {
    const size = PERSON_BODY.height;
    const stand = figureLayout(size, 0);
    const low = figureLayout(size, 1);
    const reduce = 1 - low.height / stand.height;
    expect(reduce).toBeGreaterThanOrEqual(0.15);
    expect(reduce).toBeLessThanOrEqual(0.2);
    stand.legs.forEach((leg, i) => {
      expect(low.legs[i].foot).toEqual(leg.foot);
      expect(low.legs[i].foot.y).toBe(0);
    });
  });

  it('(b) crouch 1 では膝が外へ出て、曲がりが見える（膝の横ずれが体の高さの 10% 以上）', () => {
    const size = PERSON_BODY.height;
    const low = figureLayout(size, 1);
    const knee = low.legs[1].knee;
    const hip = low.legs[1].hip;
    expect(knee.x - hip.x).toBeGreaterThanOrEqual(0.1 * size);
    expect(figureLayout(size, 0).legs[1].knee.x).toBeCloseTo(figureLayout(size, 0).legs[1].hip.x, 9);
  });
});

describe('傾き（lean）と呼吸（breath）', () => {
  it('(c) lean ±1 で回転は ±8〜10° の範囲に入る（足元が中心）', () => {
    const r = leanAngle(1) / DEG;
    expect(r).toBeGreaterThanOrEqual(8);
    expect(r).toBeLessThanOrEqual(10);
    expect(leanAngle(-1)).toBeCloseTo(-leanAngle(1), 12);
  });

  it('(c) lean は −1〜1 のどこでも回転が 10° を超えない', () => {
    for (const v of linspace(40)) {
      expect(Math.abs(leanAngle(v * 2 - 1))).toBeLessThanOrEqual(10 * DEG + 1e-12);
    }
  });

  it('呼吸は縦 ±2〜3%、横は逆向き', () => {
    const up = breathScale(1);
    const down = breathScale(-1);
    expect(up.sy - 1).toBeGreaterThanOrEqual(0.02);
    expect(up.sy - 1).toBeLessThanOrEqual(0.03);
    expect(up.sx).toBeLessThan(1);
    expect(down.sy).toBeLessThan(1);
    expect(down.sx).toBeGreaterThan(1);
  });
});

describe('同じ規則（bodyChaos 0 と段階の数）', () => {
  it('(d) bodyChaos 0 なら傾き・かがみは 0（呼吸だけ残る）', () => {
    let breathing = false;
    for (let id = 0; id < 50; id++) {
      for (const t of [0.5, 1.7, 9.3]) {
        const p = poseOf(person(id), 1, t, { bodyChaos: 0, peopleFps: 12 });
        expect(p.angle).toBe(0);
        expect(p.stage).toBe(0);
        expect(p.crouch).toBe(0);
        if (p.sy !== 1) breathing = true;
      }
    }
    expect(breathing).toBe(true);
  });

  it('(e) crouch の段階は 5 種類以内（0〜1 を 5 段階に丸める）', () => {
    const seen = new Set(linspace(1000).map((c) => stageOf(c)));
    expect(seen.size).toBeLessThanOrEqual(5);
    expect(CROUCH_STAGES).toBe(5);
    expect(Array.from({ length: CROUCH_STAGES }, (_, s) => crouchOfStage(s))).toHaveLength(5);
    const kinds = Array.from({ length: CROUCH_STAGES }, (_, s) => kindOfStage(s));
    expect(new Set(kinds).size).toBe(5);
  });

  it('(e) 段階の値は 0〜4 に収まり、段階 4 は完全なかがみ（crouch 1）', () => {
    expect(stageOf(0)).toBe(0);
    expect(stageOf(1)).toBe(CROUCH_STAGES - 1);
    expect(crouchOfStage(CROUCH_STAGES - 1)).toBe(1);
  });
});

describe('ゼリーの揺れ（jellyOffsets）', () => {
  /** 人の id を変えて、いくつかの時刻を見る（位相の違いを確かめるため） */
  const samples = () => {
    const out = [];
    for (let id = 0; id < 12; id++) {
      for (const t of [0, 0.4, 1.1, 2.7, 5.3]) out.push({ id, t });
    }
    return out;
  };

  it('(a) bodyChaos 0（振幅 0）なら、全部の帯で横ずれ 0・伸び縮み 1', () => {
    for (const { id, t } of samples()) {
      const bands = jellyOffsets(person(id), 1, t, 0);
      expect(bands).toHaveLength(JELLY_BANDS);
      for (const b of bands) {
        expect(b.dx).toBe(0);
        expect(b.sx).toBe(1);
      }
    }
  });

  it('(b) いちばん下の帯は、どの時刻・人でも横ずれ 0（足が地面から滑らない）', () => {
    for (const { id, t } of samples()) {
      const bottom = jellyOffsets(person(id), 1, t, 1)[JELLY_BANDS - 1];
      expect(bottom.dx).toBeCloseTo(0, 12);
      expect(bottom.sx).toBeCloseTo(1, 12);
    }
  });

  it('(c) 最大の横ずれは絵の幅の 4% 以内、伸び縮みは 0.97〜1.03 に収まる', () => {
    let maxDx = 0;
    for (const { id, t } of samples()) {
      for (const b of jellyOffsets(person(id), 1, t, 1)) {
        maxDx = Math.max(maxDx, Math.abs(b.dx));
        expect(b.sx).toBeGreaterThanOrEqual(0.97);
        expect(b.sx).toBeLessThanOrEqual(1.03);
      }
    }
    expect(maxDx).toBeLessThanOrEqual(0.04);
    expect(maxDx).toBeGreaterThan(0.02); // 実際に揺れている（0 ではない）
  });

  it('(d) 同じ人・シード・時刻なら同じ値になる', () => {
    expect(jellyOffsets(person(3), 2, 1.234, 0.8)).toEqual(jellyOffsets(person(3), 2, 1.234, 0.8));
  });

  it('(d) 0.8Hz の周期（1/0.8 秒）では、ずれは主の波の周期に戻る（残りは 0.53Hz の 3 割分だけ）', () => {
    const period = 1 / 0.8;
    for (const { id, t } of samples()) {
      const a = jellyOffsets(person(id), 1, t, 1);
      const b = jellyOffsets(person(id), 1, t + period, 1);
      a.forEach((band, j) => {
        // 0.53Hz の波（重み 0.3）だけが残る。その最大の差は 2 × 0.3 × 4%
        expect(Math.abs(band.dx - b[j].dx)).toBeLessThanOrEqual(0.04 * 0.6 + 1e-9);
      });
    }
  });
});
