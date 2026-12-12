// 見抜きゲージ（clueRatio）・点数の数え上がり・減速中の線（slowRatio・drawHud）と、HUD の数字の大きさと出し分けを確かめる
import { describe, expect, it } from 'vitest';
import { clueRatio, countUp, drawHud, slowRatio } from '../src/render/hud.js';
import { DEFAULT_TUNABLES, FOCUS, SCREEN, SLOW, THUMB_ZONE_TOP } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';
import { GRAY } from '../src/render/floor.js';

/** 描いた文字（色・font つき）と塗りつぶしの矩形を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const rec = { texts: [], rects: [] };
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    stroke: noop,
    strokeRect: noop,
    fill: noop,
    globalAlpha: 1,
    roundRect: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: (t) => ({ width: t.length * 10 }), // 実際の幅は測れないので、文字数に比例した幅で代用する
    fillRect: (x, y, w, h) => rec.rects.push({ x, y, w, h, color: ctx.fillStyle }),
    fillText: (text, x, y) => rec.texts.push({ text, x, y, color: ctx.fillStyle, font: ctx.font }),
  };
  return { ctx, rec };
}

/** 点数と減速の終わり時刻を指定したプレイ中の状態。引数の状態は書き換えない */
function playing({ points = 0, time = 0, slowUntil = 0, phase = 'playing' } = {}) {
  const base = startRound(1, DEFAULT_TUNABLES);
  return {
    ...base,
    time,
    phase,
    score: { ...base.score, points },
    player: { ...base.player, slowUntil },
  };
}

/** 焦点距離だけを指定したプレイ中の状態 */
function withFocus(focus) {
  const base = startRound(1, DEFAULT_TUNABLES);
  return { ...base, player: { ...base.player, focus } };
}

/** 減速を示す細い線（高さ 3px の矩形） */
const slowLines = (rec) => rec.rects.filter((r) => r.h === 3);

/** HUD の数字（18px の太字）の行だけを取り出す */
const numbersOf = (rec) => rec.texts.filter((t) => t.font === 'bold 18px sans-serif');

describe('clueRatio（見抜きゲージ）', () => {
  it('見抜きが 0 のときは 0', () => {
    expect(clueRatio(0, 3)).toBe(0);
  });

  it('半分まで見抜けていれば 0.5', () => {
    expect(clueRatio(1.5, 3)).toBe(0.5);
  });

  it('必要な秒数ちょうどで 1', () => {
    expect(clueRatio(3, 3)).toBe(1);
  });

  it('上限を超えても 1 に収まる', () => {
    expect(clueRatio(10, 3)).toBe(1);
  });

  it('負の値は 0 に収まる', () => {
    expect(clueRatio(-1, 3)).toBe(0);
  });

  it('必要な秒数が 0 以下のときは 1（すぐ見抜いた扱い）', () => {
    expect(clueRatio(0, 0)).toBe(1);
  });
});

describe('slowRatio（減速の残りの割合）', () => {
  it('減速の終わりを過ぎていれば 0', () => {
    expect(slowRatio(5, 5)).toBe(0);
    expect(slowRatio(6, 5)).toBe(0);
  });

  it('減速の残りが十分あれば 1 に収まる', () => {
    expect(slowRatio(0, SLOW.seconds)).toBe(1);
    expect(slowRatio(0, 100)).toBe(1);
  });

  it('残りが半分なら 0.5（残り時間に比例する）', () => {
    expect(slowRatio(0, SLOW.seconds / 2)).toBeCloseTo(0.5);
  });
});

describe('(a) HUD の数字の大きさ：残り秒・失敗までの回数・点数は 18px の太字、ラベルは 14px', () => {
  it('失敗までの回数の数字は 18px の太字で描き、ラベルは 14px で描く', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 0 }), DEFAULT_TUNABLES);
    const steps = rec.texts.find((t) => t.text === `${DEFAULT_TUNABLES.stepLimit}`);
    expect(steps.font).toBe('bold 18px sans-serif');
    expect(rec.texts.find((t) => t.text === '失敗まで あと ').font).toBe('14px sans-serif');
  });

  it('残り秒の数字は 18px の太字', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 0 }), DEFAULT_TUNABLES);
    const secs = rec.texts.find((t) => t.text === `${DEFAULT_TUNABLES.roundSeconds}`);
    expect(secs.font).toBe('bold 18px sans-serif');
    expect(rec.texts.find((t) => t.text === '犯人まで あと ').font).toBe('14px sans-serif');
  });

  it('点数の数字は 18px の太字（ラベル「点数 」は 14px）', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ points: 42 }), DEFAULT_TUNABLES);
    expect(rec.texts.find((t) => t.text === '42').font).toBe('bold 18px sans-serif');
    expect(rec.texts.find((t) => t.text === '点数 ').font).toBe('14px sans-serif');
  });

  it('(e) 凍結した状態を描いても例外は出ない', () => {
    const { ctx, rec } = recordingCtx();
    expect(() => drawHud(ctx, deepFreeze(playing({ points: 9, time: 3 })), DEFAULT_TUNABLES)).not.toThrow();
    expect(numbersOf(rec).length).toBeGreaterThan(0);
  });
});

describe('drawHud（プレイ中の文と、結果画面の間の数字）', () => {
  it('プレイ中は「失敗まで あと N回」と「犯人まで あと N秒」を描く（「踏める」は使わない）', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 0 }), DEFAULT_TUNABLES);
    expect(rec.texts.some((t) => t.text === '失敗まで あと ')).toBe(true);
    expect(rec.texts.some((t) => t.text === '回')).toBe(true);
    expect(rec.texts.some((t) => t.text === '犯人まで あと ')).toBe(true);
    expect(rec.texts.some((t) => t.text.includes('踏める'))).toBe(false);
  });

  it('結果画面の間は、HUD の数字（残り秒・失敗までの回数・点数）を描かない', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 10, phase: 'result', points: 7 }), DEFAULT_TUNABLES);
    expect(numbersOf(rec)).toHaveLength(0);
    expect(
      rec.texts.some((t) => t.text === '犯人まで あと ' || t.text === '失敗まで あと ' || t.text === '点数 '),
    ).toBe(false);
    expect(rec.texts.some((t) => t.text === '7')).toBe(false);
  });

  it('結果画面でも、焦点の目盛り（ピントリング）と帯は描く', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ phase: 'result' }), DEFAULT_TUNABLES);
    expect(rec.texts.some((t) => t.text.endsWith('m'))).toBe(true);
    expect(rec.rects.some((r) => r.y === THUMB_ZONE_TOP && r.h === 1.5)).toBe(true);
  });

  it('(e) 凍結した結果画面の状態を描いても例外は出ない', () => {
    const { ctx } = recordingCtx();
    expect(() =>
      drawHud(ctx, deepFreeze(playing({ phase: 'result', points: 3 })), DEFAULT_TUNABLES),
    ).not.toThrow();
  });
});

describe('drawHud（今の焦点の ▶ と数字の高さ）', () => {
  it('焦点 FOCUS.min の数字は操作域の下端、FOCUS.max は上端に描く（今と同じ位置）', () => {
    const low = recordingCtx();
    drawHud(low.ctx, withFocus(FOCUS.min), DEFAULT_TUNABLES);
    expect(low.rec.texts.find((t) => t.text === '0.8m').y).toBeCloseTo(SCREEN.height - 24);
    const high = recordingCtx();
    drawHud(high.ctx, withFocus(FOCUS.max), DEFAULT_TUNABLES);
    expect(high.rec.texts.find((t) => t.text === '12.0m').y).toBeCloseTo(THUMB_ZONE_TOP + 24);
  });
});

describe('drawHud（点数と減速中の線）', () => {
  it('点数が 0 でも、数字の 0 を描く', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ points: 0 }), DEFAULT_TUNABLES);
    expect(rec.texts.some((t) => t.text === '0' && t.font.includes('18px'))).toBe(true);
  });

  it('減速中だけ、画面の下端に黒い高さ 3px の線を描く', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 0, slowUntil: SLOW.seconds }), DEFAULT_TUNABLES);
    const lines = slowLines(rec);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ x: 0, y: THUMB_ZONE_TOP - 3, color: GRAY.black });
    expect(lines[0].w).toBeCloseTo(SCREEN.width);
  });

  it('減速していなければ線は描かない', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 10, slowUntil: 0 }), DEFAULT_TUNABLES);
    expect(slowLines(rec)).toHaveLength(0);
  });

  it('線の長さは減速の残り時間に比例する', () => {
    const full = recordingCtx();
    drawHud(full.ctx, playing({ slowUntil: SLOW.seconds }), DEFAULT_TUNABLES);
    const half = recordingCtx();
    drawHud(half.ctx, playing({ slowUntil: SLOW.seconds / 2 }), DEFAULT_TUNABLES);
    expect(slowLines(half.rec)[0].w).toBeCloseTo(slowLines(full.rec)[0].w / 2);
  });

  it('結果画面では減速の線を描かない（結果画面の白地に重ねない）', () => {
    const { ctx, rec } = recordingCtx();
    drawHud(ctx, playing({ time: 0, slowUntil: SLOW.seconds, phase: 'result' }), DEFAULT_TUNABLES);
    expect(slowLines(rec)).toHaveLength(0);
  });
});

describe('(e) 点数の数え上がり：拾ってから 0.4 秒で「前の値」→「今の値」', () => {
  /** 点数 points、拾った時刻 pickedAt・点数 pickedPoints、経過 time の状態 */
  function counting({ points, pickedPoints, pickedAt, time }) {
    const base = startRound(1, DEFAULT_TUNABLES);
    return {
      ...base,
      time,
      score: { ...base.score, points },
      player: { ...base.player, pickedAt, pickedPoints },
    };
  }

  it('0 秒は前の値（点数 − 拾った点数）、0.2 秒は中間、0.4 秒は今の値', () => {
    const at = (time) => countUp(counting({ points: 30, pickedPoints: 30, pickedAt: 5, time }));
    expect(at(5)).toEqual({ value: 0, counting: true });
    expect(at(5.2)).toEqual({ value: 15, counting: true });
    expect(at(5.4)).toEqual({ value: 30, counting: false });
  });

  it('拾っていないときは、今の点数をそのまま出す（数え上がらない）', () => {
    expect(countUp(counting({ points: 12, pickedPoints: 0, pickedAt: -1, time: 1 }))).toEqual({
      value: 12,
      counting: false,
    });
  });

  it('数え上がりの途中も終わった後も、数字は 18px の太字で描く', () => {
    const valueAt = (time) => {
      const { ctx, rec } = recordingCtx();
      drawHud(ctx, counting({ points: 30, pickedPoints: 30, pickedAt: 5, time }), DEFAULT_TUNABLES);
      return rec.texts.find((t) => t.text === '15' || t.text === '30');
    };
    expect(valueAt(5.2)).toMatchObject({ text: '15', font: 'bold 18px sans-serif' });
    expect(valueAt(5.5)).toMatchObject({ text: '30', font: 'bold 18px sans-serif' });
  });
});
