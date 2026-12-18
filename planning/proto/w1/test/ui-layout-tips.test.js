// 種明かしの下帯ヒント（tipLayout）：1 秒ごとに 1 枚、3 秒で終わり、下 1/4 の帯だけに出る
import { describe, expect, it } from 'vitest';
import { REVEAL_SECONDS } from '../src/core/rules.js';
import { THUMB_ZONE_TOP } from '../src/core/constants.js';
import { tipLayout } from '../src/render/ui/ui-layout-tips.js';

/** ヒントの文（絵の字 ×1.5 を除く、最後の字） */
const texts = (t) => [
  tipLayout(t)
    .filter((it) => it.kind === 'text')
    .at(-1).text,
];

describe('tipLayout', () => {
  it('0〜1 秒・1〜2 秒・2〜3 秒で別のヒントが 1 枚ずつ出る', () => {
    expect(texts(0.5)).toEqual(['アイテムGETで速くなる']);
    expect(texts(1.5)).toEqual(['追い越したら減速して待つ']);
    expect(texts(2.5)).toEqual(['手前に隠れると選べない']);
  });

  it('3 秒以降・結果が出る前（負・NaN）は何も出さない。種明かしの長さ（3.35 秒）は 3 秒より長い', () => {
    expect(tipLayout(3)).toEqual([]);
    expect(tipLayout(-1)).toEqual([]);
    expect(tipLayout(NaN)).toEqual([]);
    expect(REVEAL_SECONDS).toBeGreaterThan(3);
  });

  it('出現の 0.15 秒だけ薄く、そのあとは濃い', () => {
    expect(tipLayout(1.05)[0].alpha).toBe('half');
    expect(tipLayout(1.5)[0].alpha).toBeUndefined();
  });

  it('帯は下 1/4（操作域）に収まり、字は 13 文字以内', () => {
    for (const t of [0.5, 1.5, 2.5]) {
      for (const it of tipLayout(t)) expect(it.y ?? it.y1).toBeGreaterThanOrEqual(THUMB_ZONE_TOP);
      expect(texts(t)[0].length).toBeLessThanOrEqual(13);
    }
  });
});
