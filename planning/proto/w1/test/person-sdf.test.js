// 人体の SDF・寸法・陰影（src/render/person-sdf.js・person-form.js・person-shade.js）
import { describe, expect, it } from 'vitest';
import { bodyDist, smin } from '../src/render/person-sdf.js';
import { TOTAL, bodyParts } from '../src/render/person-form.js';
import { shadePerson } from '../src/render/person-shade.js';

describe('smin', () => {
  it('離れていれば min と同じ、近ければ min より小さい（なだらかに結ぶ）', () => {
    expect(smin(10, 0, 1)).toBe(0);
    expect(smin(0.2, 0.2, 1)).toBeLessThan(0.2);
  });
});

describe('bodyDist / bodyParts', () => {
  const size = 200;
  const H = TOTAL * size;
  it.each([0, 1, 2, 3, 4, 5])('体型 %i：胴の中心は内側（負）、遠い外は正', (cls) => {
    const parts = bodyParts(size, 0, cls);
    expect(bodyDist(0, -0.7 * H, parts)).toBeLessThan(0);
    expect(bodyDist(parts.head.cx, parts.head.cy, parts)).toBeLessThan(0);
    expect(bodyDist(0.6 * H, -0.5 * H, parts)).toBeGreaterThan(0);
    expect(bodyDist(0, -1.3 * H, parts)).toBeGreaterThan(0);
  });

  it('足元（足の中心）は内側、足の真下は外側', () => {
    const parts = bodyParts(size, 0, 1);
    expect(bodyDist(0.07 * H, -0.022 * H, parts)).toBeLessThan(0);
    expect(bodyDist(0.07 * H, 0.1 * H, parts)).toBeGreaterThan(0);
  });

  it('かがむと頭が下がり、足は動かない', () => {
    const stand = bodyParts(size, 0, 1);
    const low = bodyParts(size, 1, 1);
    const dy = 0.18 * size;
    expect(bodyDist(-0.8 * 0.012 * H, -0.935 * H + dy, low)).toBeLessThan(0);
    expect(bodyDist(-0.8 * 0.012 * H, -0.935 * H, stand)).toBeLessThan(0);
    expect(bodyDist(-0.8 * 0.012 * H, -0.935 * H, low)).toBeGreaterThan(0);
    expect(bodyDist(0.07 * H, -0.022 * H, low)).toBeLessThan(0);
  });

  it('太い体型ほど腰が広い', () => {
    const w = (cls) => {
      const parts = bodyParts(size, 0, cls);
      let n = 0;
      for (let x = -0.3 * H; x < 0.3 * H; x += 1) if (bodyDist(x, -0.54 * H, parts) < 0) n++;
      return n;
    };
    expect(w(4)).toBeGreaterThan(w(2));
    expect(w(2)).toBeGreaterThan(w(0));
  });
});

describe('歩きの 1 コマ（gait）', () => {
  const size = 200;
  const H = TOTAL * size;
  const ankle = (parts, x) => bodyDist(x, -0.05 * H, parts);

  it('足を上げる強さが増すと、左脚の足元が持ち上がり、右脚は動かない', () => {
    const low = bodyParts(size, 0, 1, { gait: 0 });
    const high = bodyParts(size, 0, 1, { gait: 1 });
    const left = -0.07 * H;
    const right = 0.07 * H;
    expect(bodyDist(left, -0.022 * H, low)).toBeLessThan(0);
    expect(bodyDist(left, -0.022 * H, high)).toBeGreaterThan(0); // 左の靴の元の位置は空く
    expect(ankle(high, right)).toBeCloseTo(ankle(low, right), 0);
  });

  it('足を上げるほど体が高く（頭が上がり）、重心が右脚へ寄る', () => {
    const low = bodyParts(size, 0, 1, { gait: 0 });
    const high = bodyParts(size, 0, 1, { gait: 1 });
    expect(high.head.cy).toBeLessThan(low.head.cy); // y は上が負
    expect(high.head.cx).toBeLessThan(low.head.cx); // 頭は左へ
  });

  it('gait が null（立ち姿）と 0（両足が着く瞬間）は別の姿勢', () => {
    expect(bodyParts(size, 0, 1, { gait: null }).head).not.toEqual(bodyParts(size, 0, 1, { gait: 0 }).head);
  });
});

describe('微小な行動（act）', () => {
  const size = 200;
  const H = TOTAL * size;
  const stand = bodyParts(size, 0, 1);

  it('スマホ：頭が下がり（y 増）、肘が外へ張る', () => {
    const phone = bodyParts(size, 0, 1, { act: 2 });
    expect(phone.head.cy).toBeGreaterThan(stand.head.cy);
    const elbowOut = (parts) => Math.max(...parts.arms.map((p) => p.box.x1));
    expect(elbowOut(phone)).toBeGreaterThan(elbowOut(stand));
  });

  it('髪に触れる：右の手が頭の高さまで上がる', () => {
    const touch = bodyParts(size, 0, 1, { act: 3 });
    const top = (parts) => Math.min(...parts.arms.map((p) => p.box.y0));
    expect(top(touch)).toBeLessThan(top(stand) - 0.07 * H);
  });

  it('振り返る：頭が横へ動き、顔の向き（turn）が 1', () => {
    const glance = bodyParts(size, 0, 1, { act: 1 });
    expect(glance.head.cx).toBeLessThan(stand.head.cx);
    expect(glance.head.turn).toBe(1);
    expect(stand.head.turn).toBe(0);
  });

  it('脚は立ち姿のまま（行動の絵でも足は同じ）', () => {
    for (const act of [1, 2, 3]) expect(bodyParts(size, 0, 1, { act }).legs).toEqual(stand.legs);
  });
});

describe('箱の外を測らない高速化', () => {
  it('全部品を測る場合と、縁の近く（距離 0.5px 以下）でほぼ同じ距離になる', () => {
    const size = 120;
    const H = TOTAL * size;
    const parts = bodyParts(size, 0.5, 3);
    const wide = (list) => list.map((p) => ({ ...p, box: { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 } }));
    const brute = { ...parts, trunk: wide(parts.trunk), legs: wide(parts.legs), arms: wide(parts.arms) };
    let checked = 0;
    for (let x = -0.3 * H; x < 0.3 * H; x += 1.7) {
      for (let y = -1.05 * H; y < 0.05 * H; y += 1.7) {
        const d = bodyDist(x, y, brute);
        if (d > 0.5) continue;
        expect(Math.abs(bodyDist(x, y, parts) - d)).toBeLessThan(0.1);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('shadePerson', () => {
  const size = 64;
  const H = TOTAL * size;
  const grid = { w: 40, h: 90, ax: 20, ay: 75 };
  const px = shadePerson(bodyParts(size, 0, 1), grid, {
    H,
    lw: 1,
    hairLow: 0,
    tone: { coat: 1, trousers: 1 },
  });
  const at = (x, y) => px.slice(((75 + y) * grid.w + (20 + x)) * 4, ((75 + y) * grid.w + (20 + x)) * 4 + 4);

  it('出力は幅×高さ×4 で、人の中は不透明・外は透明', () => {
    expect(px).toHaveLength(grid.w * grid.h * 4);
    expect(at(0, -Math.round(0.7 * H))[3]).toBe(255);
    expect(at(18, 0)[3]).toBe(0);
  });

  it('白黒（R=G=B）で、明るさは極端に飽和しない', () => {
    const [r, g, b] = at(0, -Math.round(0.7 * H));
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeGreaterThan(40);
    expect(r).toBeLessThan(230);
  });

  it('毎回同じ画素を作る（決定的）', () => {
    const again = shadePerson(bodyParts(size, 0, 1), grid, {
      H,
      lw: 1,
      hairLow: 0,
      tone: { coat: 1, trousers: 1 },
    });
    expect(again).toEqual(px);
  });
});
