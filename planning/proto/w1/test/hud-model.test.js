// HUD の入力（buildHudModel）と、点数の数え上がり（countUp）・見抜きの割合（clueRatio）を確かめる。ブラウザは使わない。
import { describe, expect, it } from 'vitest';
import { buildHudModel, clueRatio, countUp } from '../src/render/hud-model.js';
import { DEFAULT_TUNABLES, FOOT } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';

/** 初期状態を作り、差し替えたい値だけ上書きする（引数の状態は書き換えない） */
function withState({ time, player = {}, score = {} } = {}) {
  const base = createInitialState(1, DEFAULT_TUNABLES);
  return {
    ...base,
    time: time ?? base.time,
    player: { ...base.player, ...player },
    score: { ...base.score, ...score },
  };
}

describe('(a) 初期状態からの HUD の入力', () => {
  it('round 1・items 0・stepsLeft は stepLimit・clue 0・footOffset 0', () => {
    const m = buildHudModel(createInitialState(1, DEFAULT_TUNABLES), DEFAULT_TUNABLES);
    expect(m).toMatchObject({
      round: 1,
      items: 0,
      stepsLeft: DEFAULT_TUNABLES.stepLimit,
      stepLimit: DEFAULT_TUNABLES.stepLimit,
      clue: 0,
      footOffset: 0,
      itemGoal: DEFAULT_TUNABLES.itemGoal,
      boosted: false,
      points: 0,
    });
  });
});

describe('(b) 残り秒', () => {
  it('state.time が 10 なら secondsLeft は roundSeconds − 10（小数のまま）', () => {
    const m = buildHudModel(withState({ time: 10 }), DEFAULT_TUNABLES);
    expect(m.secondsLeft).toBe(DEFAULT_TUNABLES.roundSeconds - 10);
  });

  it('制限時間を過ぎたら 0 で止まる', () => {
    const m = buildHudModel(withState({ time: DEFAULT_TUNABLES.roundSeconds + 5 }), DEFAULT_TUNABLES);
    expect(m.secondsLeft).toBe(0);
  });
});

describe('(c) 残りの回数', () => {
  it('stepped が増えると stepsLeft が減り、0 で止まる', () => {
    const limit = DEFAULT_TUNABLES.stepLimit;
    const at = (stepped) => buildHudModel(withState({ player: { stepped } }), DEFAULT_TUNABLES).stepsLeft;
    expect(at(0)).toBe(limit);
    expect(at(1)).toBe(limit - 1);
    expect(at(limit)).toBe(0);
    expect(at(limit + 3)).toBe(0);
  });
});

describe('(d) 足の前後（−1〜+1 に丸める）', () => {
  it('FOOT.range・−FOOT.range は +1・−1', () => {
    const at = (footOffset) =>
      buildHudModel(withState({ player: { footOffset } }), DEFAULT_TUNABLES).footOffset;
    expect(at(FOOT.range)).toBe(1);
    expect(at(-FOOT.range)).toBe(-1);
  });

  it('範囲外は +1・−1 に丸め、範囲内は比例する', () => {
    const at = (footOffset) =>
      buildHudModel(withState({ player: { footOffset } }), DEFAULT_TUNABLES).footOffset;
    expect(at(FOOT.range * 3)).toBe(1);
    expect(at(-FOOT.range * 3)).toBe(-1);
    expect(at(FOOT.range / 2)).toBeCloseTo(0.5);
  });
});

describe('(e) 見抜きの割合', () => {
  it('clueSeconds ちょうどで 1、超えても 1', () => {
    expect(clueRatio(DEFAULT_TUNABLES.clueSeconds, DEFAULT_TUNABLES.clueSeconds)).toBe(1);
    expect(clueRatio(DEFAULT_TUNABLES.clueSeconds * 4, DEFAULT_TUNABLES.clueSeconds)).toBe(1);
    const m = buildHudModel(
      withState({ player: { clue: DEFAULT_TUNABLES.clueSeconds * 4 } }),
      DEFAULT_TUNABLES,
    );
    expect(m.clue).toBe(1);
  });

  it('0 は 0、半分は 0.5、負の値は 0、必要秒数が 0 以下なら 1', () => {
    expect(clueRatio(0, 3)).toBe(0);
    expect(clueRatio(1.5, 3)).toBe(0.5);
    expect(clueRatio(-1, 3)).toBe(0);
    expect(clueRatio(0, 0)).toBe(1);
  });
});

describe('(f) 点数の数え上がり（countUp）：拾ってから 0.4 秒で「前の値」→「今の値」', () => {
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

  it('HUD の入力の points は、数え上がりの値（途中は前の値）', () => {
    const state = counting({ points: 30, pickedPoints: 30, pickedAt: 5, time: 5.2 });
    expect(buildHudModel(state, DEFAULT_TUNABLES).points).toBe(15);
  });
});

describe('(g) ラウンド・拾った数・ピントの入力', () => {
  it('round は score.round、items は score.items、focus は player.focus、itemGoal は tunables.itemGoal', () => {
    const state = withState({ player: { focus: 3 }, score: { round: 4, items: 2 } });
    expect(buildHudModel(state, DEFAULT_TUNABLES)).toMatchObject({ round: 4, items: 2, focus: 3 });
  });
});

describe('(h) 速くなったか（boosted）', () => {
  it('items が itemGoal 未満なら false、以上なら true（既定 3）', () => {
    const at = (items, tun = DEFAULT_TUNABLES) => buildHudModel(withState({ score: { items } }), tun).boosted;
    expect(at(0)).toBe(false);
    expect(at(DEFAULT_TUNABLES.itemGoal - 1)).toBe(false);
    expect(at(DEFAULT_TUNABLES.itemGoal)).toBe(true);
    expect(at(DEFAULT_TUNABLES.itemGoal + 4)).toBe(true);
    expect(at(1, { ...DEFAULT_TUNABLES, itemGoal: 1 })).toBe(true);
  });

  it('状態は書き換えない', () => {
    const state = Object.freeze(withState({ score: { items: 3 } }));
    expect(() => buildHudModel(state, DEFAULT_TUNABLES)).not.toThrow();
  });
});

describe('(i) ピントの合い具合ヒント（見えている犯人だけ距離を渡す）', () => {
  /** 犯人 1 人（目の前 dz m・横 0）と、必要なら手前に壁になる人を置いた状態 */
  function scene({ dz, focus, blockers = [] }) {
    const base = createInitialState(1, DEFAULT_TUNABLES);
    const culprit = {
      ...base.people.find((p) => p.kind === 'culprit'),
      z: base.player.z + dz,
      x: base.player.x,
    };
    const crowd = blockers.map((b, i) => ({
      ...base.people.find((p) => p.kind === 'crowd'),
      id: 900 + i,
      z: base.player.z + b.dz,
      x: base.player.x + (b.x ?? 0),
    }));
    return { ...base, people: [culprit, ...crowd], player: { ...base.player, focus } };
  }
  const hint = (st) => buildHudModel(st, DEFAULT_TUNABLES).hint;

  it('見えている犯人：ピントが合えば on、少しずれれば near、大きくずれれば far（向きつき）', () => {
    expect(hint(scene({ dz: 3, focus: 3.1 }))).toEqual({ band: 'on', direction: 0 });
    expect(hint(scene({ dz: 2.4, focus: 3.4 }))).toEqual({ band: 'near', direction: -1 });
    expect(hint(scene({ dz: 4, focus: 1.4 }))).toEqual({ band: 'far', direction: 1 });
  });

  it('CLUE.range より遠い犯人は none', () => {
    expect(hint(scene({ dz: 6, focus: 6 }))).toEqual({ band: 'none', direction: 0 });
  });

  it('他の人に隠れた犯人は、焦点が合っていても none（距離を漏らさない）', () => {
    const open = scene({ dz: 4, focus: 4 });
    expect(hint(open).band).toBe('on');
    const hidden = scene({ dz: 4, focus: 4, blockers: [{ dz: 2 }, { dz: 2.2 }] });
    expect(hint(hidden)).toEqual({ band: 'none', direction: 0 });
  });

  it('状態を書き換えず、ほかの HUD の項目は hint を除いて変わらない', () => {
    const st = scene({ dz: 3, focus: 3 });
    const before = JSON.stringify(st);
    const rest = { ...buildHudModel(st, DEFAULT_TUNABLES) };
    delete rest.hint;
    expect(JSON.stringify(st)).toBe(before);
    expect(Object.keys(rest).sort()).toEqual(
      [
        'round',
        'secondsLeft',
        'stepsLeft',
        'stepLimit',
        'points',
        'items',
        'itemGoal',
        'boosted',
        'clue',
        'footOffset',
        'focus',
      ].sort(),
    );
  });
});
