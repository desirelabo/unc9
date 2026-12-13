import { describe, expect, it } from 'vitest';
import { COUNT_SECONDS, GO_SECONDS, countdownShown, holdsGame, tickCountdown } from '../src/app/countdown.js';

describe('開始前のカウント', () => {
  it('3 秒の間はゲームを止め、0 を過ぎたら動かす', () => {
    expect(holdsGame(COUNT_SECONDS)).toBe(true);
    expect(holdsGame(0.01)).toBe(true);
    expect(holdsGame(0)).toBe(false);
  });

  it('0 になったあと GO_SECONDS だけ「スタート」を出し、その後は出さない', () => {
    expect(countdownShown(0)).toBe(0);
    expect(countdownShown(-GO_SECONDS + 0.01)).not.toBeNull();
    expect(countdownShown(-GO_SECONDS)).toBeNull();
  });

  it('1/60 秒刻みで進めると 3 秒ちょうどで止まりが外れ、その後も下がり続けて止まる', () => {
    let left = COUNT_SECONDS;
    let frames = 0;
    while (holdsGame(left)) {
      left = tickCountdown(left, 1 / 60);
      frames += 1;
    }
    expect(frames).toBe(181); // 180 コマ目で 0 になる（浮動小数の端数で 1 コマずれる）
    for (let i = 0; i < 120; i += 1) left = tickCountdown(left, 1 / 60);
    expect(countdownShown(left)).toBeNull();
    expect(tickCountdown(left, 1)).toBe(left);
  });
});
