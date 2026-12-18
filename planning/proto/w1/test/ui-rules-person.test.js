// 人の形のルール（docs/ui-rules-w1.md）：U-P3（外形と判定）・U-P4（傾き）・U-P6（矩形の式は 1 か所）
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PERSON_BODY } from '../src/core/constants.js';
import { PAINT_PAD, bodyRect, paintRect } from '../src/core/visibility.js';
import { leanAngle } from '../src/render/people/person-pose.js';

describe('U-P3 絵の外形（paintRect）は胴体の矩形を、ダウンの腕・傘のはみ出し分だけ横へ広げる', () => {
  it('左右に PAINT_PAD × 体の高さ（0.08 S）広い。上端・足元は同じ', () => {
    for (const [x, dz, zoom] of [
      [0, 2, 1],
      [0.5, 6, 0.88],
      [-1, 12, 1.14],
    ]) {
      const b = bodyRect(x, dz, zoom);
      const p = paintRect(x, dz, zoom);
      const pad = PAINT_PAD * (b.b - b.t);
      expect(b.l - p.l).toBeCloseTo(pad, 9);
      expect(p.r - b.r).toBeCloseTo(pad, 9);
      expect([p.t, p.b]).toEqual([b.t, b.b]);
    }
  });

  it('傘（右へ 0.127+0.08 S まで）を覆う', () => {
    expect(PERSON_BODY.halfWidth / PERSON_BODY.height + PAINT_PAD).toBeGreaterThanOrEqual(
      0.127 + 0.08 - 0.001,
    );
  });
});

describe('U-P4 傾きは頭の中心が胴体の矩形に残る角度まで', () => {
  it('頭の中心（足元から 0.9 S）の横ずれ ≦ 矩形の半幅', () => {
    const shift = 0.9 * Math.sin(leanAngle(1));
    expect(shift).toBeLessThanOrEqual(PERSON_BODY.halfWidth / PERSON_BODY.height);
  });
});

describe('U-P6 矩形の式（PERSON_BODY.halfWidth）を使うのは、判定の visibility.js と絵の寸法の person-pose.js だけ', () => {
  it('src で PERSON_BODY.halfWidth を書くファイル', () => {
    const files = [];
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(path);
        else if (e.name.endsWith('.js') && readFileSync(path, 'utf8').includes('PERSON_BODY.halfWidth'))
          files.push(e.name);
      }
    };
    walk(new URL('../src', import.meta.url).pathname);
    expect(files.filter((f) => f !== 'constants.js').sort()).toEqual(['person-pose.js', 'visibility.js']);
  });
});
