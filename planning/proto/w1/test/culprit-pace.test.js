// 足の前後で速さが変わり、犯人は実際の速さに合わせない（ゆっくりだと逃げられ、速いと追いつく）
import { describe, expect, it } from 'vitest';
import { CATCH_GAP, DEFAULT_TUNABLES, FOCUS, FOOT } from '../src/core/constants.js';
import { advance } from '../src/core/sim.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, bodyChaos: 0, printStride: 1e9 }; // 跡なし・立ち止まりなし
const dt = 1 / 30;

/** 足を footOffset に置いたまま seconds 秒進め、[犯人との距離, プレイヤーの進んだ距離, 焦点] を返す */
function run(footOffset, seconds, focus = 12) {
  const base = createInitialState(7, T);
  let s = { ...base, player: { ...base.player, footOffset, footTarget: footOffset, focus } };
  for (let i = 0; i < Math.round(seconds / dt); i++) s = advance(s, dt, T);
  const culprit = s.people.find((p) => p.kind === 'culprit');
  return { gap: culprit.z - s.player.z, walked: s.player.z, focus: s.player.focus };
}

describe('足の前後と速さ・犯人', () => {
  it('足を前へ出すと速く、引くと遅い（0.6〜1.4 倍）', () => {
    const slow = run(-FOOT.range, 10).walked;
    const mid = run(0, 10).walked;
    const fast = run(FOOT.range, 10).walked;
    expect(slow).toBeCloseTo(6, 0);
    expect(mid).toBeCloseTo(10, 0);
    expect(fast).toBeCloseTo(14, 0);
  });

  it('基準の速さなら、終わりに犯人との距離が CATCH_GAP 付近になる', () => {
    expect(Math.abs(run(0, T.roundSeconds).gap - CATCH_GAP)).toBeLessThanOrEqual(0.2);
  });

  it('ずっとゆっくりだと犯人は遠ざかり、ずっと速いと犯人に追いつく（追い越された犯人は抜き返して、すぐ前を歩く）', () => {
    expect(run(-FOOT.range, T.roundSeconds).gap).toBeGreaterThan(10);
    const { gap } = run(FOOT.range, T.roundSeconds);
    expect(gap).toBeGreaterThan(0.4);
    expect(gap).toBeLessThan(3.5);
  });

  it('ピントは自動：いちばん近い前の人に合い、FOCUS の範囲に収まる', () => {
    const f = run(0, 1).focus;
    expect(f).toBeGreaterThanOrEqual(FOCUS.min);
    expect(f).toBeLessThanOrEqual(FOCUS.max);
  });
});
