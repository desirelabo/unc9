// ルール：見抜けば次のラウンドへ、踏みすぎは失敗、時間切れでも本物が足りていれば次へ
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { CANCEL_SECONDS } from '../src/core/designate.js';
import { T as REVEAL_T } from '../src/render/result/reveal-camera.js';
import {
  REVEAL_SECONDS,
  applyRuleAction,
  canRestart,
  evaluateRound,
  restartWait,
  startRound,
} from '../src/core/rules.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 3 }; // 指名モード（既定の designateSeconds）で検査する。指名の細かい挙動は designate.test.js
/** @param {number} time @param {number} stepped */
const at = (time, stepped) => {
  const s = createInitialState(1, T);
  return { ...s, time, player: { ...s.player, stepped } };
};
/** 犯人を指名した状態 */
const pickCulprit = (s) => {
  const culprit = s.people.find((p) => p.kind === 'culprit');
  return { ...s, player: { ...s.player, pick: culprit.id } };
};
/** 犯人以外を指名した状態 */
const pickOther = (s) => {
  const other = s.people.find((p) => p.kind !== 'culprit');
  return { ...s, player: { ...s.player, pick: other.id } };
};

describe('確定は「すぐ判定」（早押し）：取り消さなければ CANCEL_SECONDS 秒後に判定する', () => {
  const lockedAt = (s, at, time) => ({ ...s, time, player: { ...s.player, locked: true, lockedAt: at } });
  const t0 = T.roundSeconds - 12;

  it('確定の猶予中は続く。猶予が過ぎたら、時間切れを待たずに判定が出る（当たり）', () => {
    const s = pickCulprit(at(0, 0));
    expect(evaluateRound(lockedAt(s, t0, t0 + CANCEL_SECONDS - 0.1), T).phase).toBe('playing');
    const done = evaluateRound(lockedAt(s, t0, t0 + CANCEL_SECONDS), T);
    expect(done.phase).toBe('result');
    expect(done.score.reason).toBe('spotted');
    expect(done.score.endedAt).toBeCloseTo(t0 + CANCEL_SECONDS);
  });

  it('犯人でない人を確定したら、猶予が過ぎた時点で取り逃がし', () => {
    const done = evaluateRound(lockedAt(pickOther(at(0, 0)), t0, t0 + CANCEL_SECONDS), T);
    expect(done.score.reason).toBe('escaped');
  });

  it('取り消した（locked が false）なら、猶予が過ぎても続く。確定していなければ時間切れまで続く', () => {
    const s = pickCulprit(at(t0 + 8, 0));
    expect(evaluateRound(s, T).phase).toBe('playing');
  });
});

describe('勝敗（evaluateRound）', () => {
  it('制限時間内で踏んだ回数が上限未満なら続く', () => {
    const s = evaluateRound(at(30, 2), T);
    expect(s.phase).toBe('playing');
    expect(s.score.caught).toBeNull();
  });
  it('制限時間に達しても、見抜けず本物が足りなければ取り逃がし（失敗）', () => {
    const s = evaluateRound(at(60, 2), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('escaped');
  });
  it('本物をいくら拾っても、見抜けなければ時間切れで失敗（救済はない）', () => {
    const base = at(60, 0);
    const rich = { ...base, score: { ...base.score, items: T.itemGoal + 5 } };
    const s = evaluateRound(rich, T);
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('escaped');
  });
  it('指名した人が犯人でも、時間の途中では終わらない（判定は時間切れの時点）', () => {
    const s = evaluateRound(pickCulprit(at(10, 0)), T);
    expect(s.phase).toBe('playing');
  });
  it('時間切れの時点で犯人を指名していれば、見抜いて次へ進める', () => {
    const s = evaluateRound(pickCulprit(at(60, 0)), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(true);
    expect(s.score.reason).toBe('spotted');
  });
  it('踏みすぎは、指名が合っていても本物が多くても失敗（救済しない）', () => {
    const base = pickCulprit(at(60, 3));
    const s = evaluateRound({ ...base, score: { ...base.score, items: 9 } }, T);
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('stepped');
  });
  it('stepLimit 回踏むと、時間内でも失敗', () => {
    const s = evaluateRound(at(10, 3), T);
    expect(s.phase).toBe('result');
    expect(s.score.caught).toBe(false);
  });
  it('見抜きは指名の正誤だけで決まる（指名が犯人なら spotted、違えば・指名なしなら false）', () => {
    const base = at(60, 0);
    expect(evaluateRound(pickCulprit(base), T).score.spotted).toBe(true);
    expect(evaluateRound(pickOther(base), T).score.spotted).toBe(false);
    expect(evaluateRound(base, T).score.spotted).toBe(false);
  });
  it('ピントを合わせ続けた量（clue）が多くても、指名がなければ勝たない', () => {
    const base = at(60, 0);
    const s = evaluateRound({ ...base, player: { ...base.player, clue: 999 } }, T);
    expect(s.score.caught).toBe(false);
    expect(s.score.reason).toBe('escaped');
  });
  it('結果が出た時刻を score.endedAt に記録する（プレイ中は -1）', () => {
    expect(evaluateRound(at(30, 2), T).score.endedAt).toBe(-1);
    expect(evaluateRound(at(60, 2), T).score.endedAt).toBe(60);
    expect(evaluateRound(at(10, 3), T).score.endedAt).toBe(10);
  });
  it('結果が出たあとは変えない', () => {
    const done = {
      ...at(70, 5),
      phase: /** @type {const} */ ('result'),
      score: { caught: true, spotted: false },
    };
    expect(evaluateRound(done, T)).toBe(done);
  });
});

describe('やり直し（restart）', () => {
  it('次のシードで初期状態から始める', () => {
    const s = applyRuleAction(at(60, 1), { type: 'restart' }, T);
    expect(s.seed).toBe(2);
    expect(s.time).toBe(0);
    expect(s.score.caught).toBeNull();
  });
});

describe('やり直しの受付（種明かし REVEAL_SECONDS＋カード 0.5 秒たつまで受け付けない）', () => {
  /** 結果が時刻 endedAt に出た状態。time は結果画面の間も進む（update.js） */
  const resultAt = (endedAt, time) => ({
    ...at(time, 1),
    phase: /** @type {const} */ ('result'),
    score: { caught: true, spotted: false, points: 0, endedAt },
  });

  it('結果が出た直後（種明かしの途中）の restart は無視する（状態をそのまま返す）', () => {
    const s = resultAt(60, 62);
    expect(canRestart(s)).toBe(false);
    expect(applyRuleAction(s, { type: 'restart' }, T)).toBe(s);
  });

  it('種明かし＋カードの分たてば restart を受け付ける', () => {
    const s = resultAt(60, 60 + REVEAL_SECONDS + 0.5);
    expect(canRestart(s)).toBe(true);
    expect(applyRuleAction(s, { type: 'restart' }, T).seed).toBe(2);
  });

  it('踏みすぎで終わったとき（種明かし無し）は、カードの分の 0.5 秒だけ待つ', () => {
    const s = {
      ...resultAt(60, 60),
      score: { ...resultAt(60, 60).score, reason: /** @type {const} */ ('stepped') },
    };
    expect(restartWait(s)).toBeCloseTo(0.5);
    expect(canRestart({ ...s, time: 60.5 })).toBe(true);
  });

  it('種明かしの長さは render の時間割と一致する', () => {
    expect(REVEAL_SECONDS).toBe(REVEAL_T.end);
  });

  it('restartWait は残り秒を返し、0 になるのは canRestart と同時', () => {
    expect(restartWait(resultAt(60, 60))).toBeCloseTo(REVEAL_SECONDS + 0.5);
    expect(restartWait(resultAt(60, 62))).toBeCloseTo(REVEAL_SECONDS + 0.5 - 2);
    expect(restartWait(resultAt(60, 60 + REVEAL_SECONDS + 0.5))).toBe(0);
    expect(restartWait(at(5, 0))).toBe(0);
  });

  it('プレイ中（endedAt が -1）は制限しない', () => {
    expect(canRestart(at(5, 0))).toBe(true);
  });
});

describe('周回の開始（startRound）', () => {
  it('curviness 0 ならまっすぐ、1 ならカーブ入りのコースになり、同じシードなら同じコース', () => {
    expect(startRound(3, { ...T, curviness: 0 }).course.segments).toHaveLength(0);
    const a = startRound(3, { ...T, curviness: 1 }).course;
    expect(a.segments.some((g) => g.kind === 'arc')).toBe(true);
    expect(startRound(3, { ...T, curviness: 1 }).course).toEqual(a);
  });
});

describe('点数（points）はラウンドの結果で消さない', () => {
  it('結果が出ても points は残る（失敗で終わっても）', () => {
    const scored = { ...at(10, 3), score: { caught: null, spotted: null, points: 45 } };
    const done = evaluateRound(scored, T);
    expect(done.phase).toBe('result');
    expect(done.score.points).toBe(45);
  });

  it('やり直しで points は 0 に戻る', () => {
    const scored = { ...at(10, 1), score: { caught: null, spotted: null, points: 45 } };
    expect(applyRuleAction(scored, { type: 'restart' }, T).score.points).toBe(0);
  });
});

describe('次のラウンドへの持ち越し', () => {
  /** 結果画面（受付が始まった後）の状態 */
  const done = (score) => {
    const base = createInitialState(1, T);
    return {
      ...base,
      time: 10 + REVEAL_SECONDS + 1,
      phase: /** @type {const} */ ('result'),
      score: { ...base.score, endedAt: 10, ...score },
    };
  };

  it('次へ進むなら、点数を持ち越してラウンドが 1 つ進み、拾った数は 0 に戻る', () => {
    const next = applyRuleAction(
      done({ caught: true, points: 70, items: 3, round: 2 }),
      { type: 'restart' },
      T,
    );
    expect(next.score.points).toBe(70);
    expect(next.score.round).toBe(3);
    expect(next.score.items).toBe(0);
    expect(next.phase).toBe('playing');
  });

  it('ゲームオーバーなら、点数 0・ラウンド 1 からやり直す', () => {
    const next = applyRuleAction(done({ caught: false, points: 70, round: 4 }), { type: 'restart' }, T);
    expect(next.score.points).toBe(0);
    expect(next.score.round).toBe(1);
  });
});
