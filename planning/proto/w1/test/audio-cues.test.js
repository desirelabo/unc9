// 前と今の状態の差から鳴らす出来事（cuesFor・src/audio/cues.js）の振る舞いを確かめる
import { describe, expect, it } from 'vitest';
import { cuesFor } from '../src/audio/cues.js';
import { DEFAULT_TUNABLES, ITEM_KINDS, ITEM_POINTS } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';

const T = { ...DEFAULT_TUNABLES, clueSeconds: 15, roundSeconds: 60 }; // 既定の clueSeconds は難しさの調整で変わるので、この検査では 15・roundSeconds 60 に固定する
const base = createInitialState(7);

/** base に差分を重ねた状態を作る（player・score は部分指定でよい） */
function withState(patch) {
  return {
    ...base,
    ...patch,
    player: { ...base.player, ...patch.player },
    score: { ...base.score, ...patch.score },
  };
}

const ofType = (cues, type) => cues.filter((c) => c.type === type);

describe('初回（prev が null）', () => {
  it('何も鳴らさない（空配列）', () => {
    expect(cuesFor(null, base, T)).toEqual([]);
  });
});

describe('変化がないとき', () => {
  it('同じ状態同士では何も鳴らさない', () => {
    expect(cuesFor(base, base, T)).toEqual([]);
  });
});

describe('focusTick（速さレバーが 0.1 の境目を越えたとき。音の名前はピント時代のまま）', () => {
  it('遅い側へ境目を 1 つ越えると near を 1 回', () => {
    const prev = withState({ player: { speedLevel: 0.75 } });
    const next = withState({ player: { speedLevel: 0.65 } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'focusTick', dir: 'near' }]);
  });

  it('速い側へ境目を 1 つ越えると far を 1 回', () => {
    const prev = withState({ player: { speedLevel: 0.65 } });
    const next = withState({ player: { speedLevel: 0.75 } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'focusTick', dir: 'far' }]);
  });

  it('同じ区間の中で動いたときは鳴らさない', () => {
    const prev = withState({ player: { speedLevel: 0.75 } });
    const next = withState({ player: { speedLevel: 0.72 } });
    expect(cuesFor(prev, next, T)).toEqual([]);
  });

  it('自動ピントが動いても鳴らさない（鳴るのはレバーだけ）', () => {
    const prev = withState({ player: { focus: 4 } });
    const next = withState({ player: { focus: 1 } });
    expect(cuesFor(prev, next, T)).toEqual([]);
  });

  it('1 フレームで複数の境目を越えたら、越えた数だけ鳴らす', () => {
    const prev = withState({ player: { speedLevel: 1 } });
    const next = withState({ player: { speedLevel: 0.7 } });
    const cues = cuesFor(prev, next, T);
    expect(cues).toHaveLength(3);
    expect(cues.every((c) => c.type === 'focusTick' && c.dir === 'near')).toBe(true);
  });
});

describe('sidestep（よける目標が変わったとき）', () => {
  it('右へよけると dir 1', () => {
    const prev = withState({ player: { targetX: 0 } });
    const next = withState({ player: { targetX: 0.5 } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'sidestep', dir: 1 }]);
  });

  it('左へよけると dir -1', () => {
    const prev = withState({ player: { targetX: 0 } });
    const next = withState({ player: { targetX: -0.5 } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'sidestep', dir: -1 }]);
  });

  it('指で少しずつ動かすときは、半歩（SIDESTEP.step）の境目をまたいだときだけ 1 回鳴る', () => {
    const at = (x) => withState({ player: { targetX: x } });
    expect(cuesFor(at(0.1), at(0.3), T)).toEqual([]);
    expect(cuesFor(at(0.45), at(0.55), T)).toEqual([{ type: 'sidestep', dir: 1 }]);
    expect(cuesFor(at(0.2), at(1.8), T)).toEqual([{ type: 'sidestep', dir: 1 }]);
  });
});

describe('pickReal（本物を拾って点数が増えたとき）', () => {
  it.each(ITEM_KINDS.map((k) => [k, ITEM_POINTS[k]]))(
    '%s（%i 点）は、その種類の pickReal になる',
    (kind, points) => {
      const prev = withState({ score: { points: 0 } });
      const next = withState({ score: { points: points } });
      expect(cuesFor(prev, next, T)).toEqual([{ type: 'pickReal', kind }]);
    },
  );

  it('点数が減ったとき（やり直しなど）は鳴らさない', () => {
    const prev = withState({ score: { points: 30 } });
    const next = withState({ score: { points: 0 } });
    expect(ofType(cuesFor(prev, next, T), 'pickReal')).toEqual([]);
  });

  it('1 フレームで 2 個まとめて増えたら、2 回鳴らす（15 点＋10 点）', () => {
    const prev = withState({ score: { points: 0 } });
    const next = withState({ score: { points: 25 } });
    const kinds = ofType(cuesFor(prev, next, T), 'pickReal').map((c) => c.kind);
    expect(kinds.sort()).toEqual(['acorn', 'choco']);
  });
});

describe('stepFake（ウンコを踏んだとき）', () => {
  it('踏んだ回数の増え分だけ鳴らす（1 フレームで 2 回増えたら 2 回）', () => {
    const prev = withState({ player: { stepped: 1 } });
    const next = withState({ player: { stepped: 3 } });
    expect(ofType(cuesFor(prev, next, T), 'stepFake')).toHaveLength(2);
  });
});

describe('slowStart（減速が始まったとき）', () => {
  it('slowUntil が増えたら 1 回', () => {
    const prev = withState({ player: { slowUntil: 0 } });
    const next = withState({ player: { slowUntil: 2.5 } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'slowStart' }]);
  });

  it('slowUntil が減ったとき（やり直しなど）は鳴らさない', () => {
    const prev = withState({ player: { slowUntil: 2.5 } });
    const next = withState({ player: { slowUntil: 0 } });
    expect(ofType(cuesFor(prev, next, T), 'slowStart')).toEqual([]);
  });
});

describe('spotted（見抜きが clueSeconds に届いた瞬間）', () => {
  it('clue が clueSeconds を越えた frame で 1 回', () => {
    const prev = withState({ player: { clue: 14.9 } });
    const next = withState({ player: { clue: 15.1 } });
    expect(ofType(cuesFor(prev, next, T), 'spotted')).toHaveLength(1);
  });

  it('ちょうど clueSeconds に届いたときも鳴る', () => {
    const prev = withState({ player: { clue: 14.5 } });
    const next = withState({ player: { clue: 15 } });
    expect(ofType(cuesFor(prev, next, T), 'spotted')).toHaveLength(1);
  });

  it('届いていないとき、すでに越えたあとは鳴らさない', () => {
    const below = cuesFor(withState({ player: { clue: 14 } }), withState({ player: { clue: 14.5 } }), T);
    const over = cuesFor(withState({ player: { clue: 15.1 } }), withState({ player: { clue: 15.5 } }), T);
    expect(ofType(below, 'spotted')).toEqual([]);
    expect(ofType(over, 'spotted')).toEqual([]);
  });
});

describe('countdown（残り 10 秒から 1 秒ごと）', () => {
  it('残りが 10 を越えて下がった frame で sec 10 を 1 回', () => {
    const prev = withState({ time: 49.5 }); // 残り 10.5 秒
    const next = withState({ time: 50.5 }); // 残り 9.5 秒
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'countdown', sec: 10 }]);
  });

  it('残り 11 秒以上では鳴らさない', () => {
    const prev = withState({ time: 40 });
    const next = withState({ time: 45 });
    expect(ofType(cuesFor(prev, next, T), 'countdown')).toEqual([]);
  });

  it('1 フレームで複数の秒を越えたら、大きい順にすべて鳴らす（10・9・8）', () => {
    const prev = withState({ time: 49 }); // 残り 11 秒
    const next = withState({ time: 52 }); // 残り 8 秒
    expect(cuesFor(prev, next, T)).toEqual([
      { type: 'countdown', sec: 10 },
      { type: 'countdown', sec: 9 },
      { type: 'countdown', sec: 8 },
    ]);
  });
});

describe('caught / failed（結果画面に切り替わった瞬間）', () => {
  it('成功（caught true）なら caught', () => {
    const prev = withState({ phase: 'playing' });
    const next = withState({ phase: 'result', score: { caught: true } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'caught' }]);
  });

  it('失敗（caught false）なら failed', () => {
    const prev = withState({ phase: 'playing' });
    const next = withState({ phase: 'result', score: { caught: false } });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'failed' }]);
  });

  it('結果画面が続いているだけなら鳴らさない', () => {
    const prev = withState({ phase: 'result', score: { caught: true } });
    const next = withState({ phase: 'result', score: { caught: true } });
    expect(cuesFor(prev, next, T)).toEqual([]);
  });
});

describe('restart（時刻が戻ったとき）', () => {
  it('time が減ったら restart を 1 回', () => {
    const prev = withState({ time: 30 });
    const next = withState({ time: 0 });
    expect(cuesFor(prev, next, T)).toEqual([{ type: 'restart' }]);
  });
});

describe('1 フレームに複数の変化があるとき', () => {
  it('変化した項目それぞれの出来事が、すべて含まれる', () => {
    const prev = withState({ player: { speedLevel: 1, stepped: 0, clue: 14.9 }, time: 0 });
    const next = withState({ player: { speedLevel: 0.5, stepped: 1, clue: 15.2 }, time: 1 });
    const types = cuesFor(prev, next, T).map((c) => c.type);
    expect(types).toEqual(expect.arrayContaining(['focusTick', 'stepFake', 'spotted']));
  });
});
