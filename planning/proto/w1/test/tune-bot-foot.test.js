// 模擬プレイヤー（dodger）の足の前後の方針（paceRate）を確かめる。paceRate 0 は今までと同じ結果、
// paceRate 1 は例外なく終わり、見抜きの率が下がらないことを見る。
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNABLES, FOOT, STRAIGHT_COURSE } from '../src/core/constants.js';
import { footDepth } from '../src/core/foot.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';
import { DEFAULT_BOT, createBrain, paceAction, reactFrame } from '../tools/tune-bot.mjs';
import { runEpisode } from '../tools/tune-lib.mjs';

const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 20, stepLimit: 4 }; // 踏める回数は 4 に固定（既定は 1。変更前の値と比べるため）
const DT = 1 / 30;
const SEEDS = [1, 2, 3, 4, 5];

/**
 * 直線コースで、犯人を targetX の真上・奥行き dz に置いた状態（追っている前提の判断に使う）。
 * @param {number} dz 目から犯人までの奥行き [m]
 * @param {import('../src/core/types.js').TrailStamp[]} trail
 */
function stateWithCulprit(dz, trail = []) {
  const base = startRound(1, { ...SHORT, curviness: 0 });
  const eye = base.player.z;
  const people = base.people.map((p) =>
    p.kind === 'culprit' ? { ...p, x: base.player.targetX, z: eye + dz } : p,
  );
  return { ...base, course: STRAIGHT_COURSE, people, trail };
}

/** 足の前に 1 つ跡を置く（dist は足の点から先の距離 [m]） */
const trailAhead = (state, dist, x = state.player.targetX) => ({
  x,
  z: footDepth(state.player) + state.player.z + dist,
  bornAt: 0,
  fake: true,
  form: 'poop',
});

describe('paceRate 0 は今までと同じ（足の Action を出さない）', () => {
  it('DEFAULT_BOT の paceRate は 0', () => {
    expect(DEFAULT_BOT.paceRate).toBe(0);
  });

  it('既定の模擬プレイヤーは、どのシードでも footTo を一度も返さない', () => {
    for (const seed of [1, 2]) {
      let state = startRound(seed, SHORT);
      const brain = createBrain(seed, SHORT.itemSpin);
      for (let i = 0; i < 300 && state.phase === 'playing'; i++) {
        const actions = reactFrame(state, 'dodger', DEFAULT_BOT, brain);
        expect(actions.some((a) => a.type === 'footTo')).toBe(false);
        state = update(state, actions, DT, SHORT);
      }
    }
  });

  it('既定の結果（指標）は今の値と同じ（シード 1〜3・制限時間 20 秒・踏める回数 4）', () => {
    // ライブウンコ５（本物を拾うと歩く速さ 1.5 倍）の値。変更前（paceRate を足す前）は、シード 2 が clearRate 1・ambiguity 3.3514…。
    // 速さの倍率で、シード 2 だけ変わった（ほかのシードは変わらない）
    // ライブウンコ６：本物の出る数を 1 ラウンド 180 秒に合わせて減らした（REAL_ITEM.perSecond 0.5→0.17）ため、
    // 20 秒では本物が少なく、速くなる条件（3 個）に届きにくい。シード 1・2・3 の踏む数・避ける数・ambiguity が変わった。
    // ライブウンコ７：犯人の速さを、距離が最初の約 4m から制限時間いっぱいかけて縮む計画に沿わせる式に替えた（culprit-speed.js）。
    // 20 秒でも犯人の動きが変わり、シード 1・2・3 の踏む数・避ける数・ambiguity が変わった。
    // ライブウンコ７：1 ラウンドを 90 秒にし、本物の出る数を 0.17→0.34 に直した（90 秒で約 15 個）。20 秒では本物がさらに多く出る。
    // ライブウンコ８：CATCH_GAP を 0.6→1.8 に上げた（犯人が靴より手前に入り込む追い越しを防ぐ）。犯人が遠くにとどまり、踏む数が減った。
    // 本物を「人の足元」に出すようにした（item-drop.js。乱数の消費順と出る位置が変わった）ため、シード 2・3 を取り直した（シード 1 は同じ）。
    // 直前の値：シード 2 { stepped 3, dodges 6, ambiguity 2.811864406779661 }、シード 3 { stepped 3, dodges 6, ambiguity 1.556390977443609 }
    // 旧値：[{ steppedPerMin: 9, dodgesPerMin: 12, ambiguity: 1.0807560137457044 }, { 9, 6, 3.1816638370118846 }, { 9, 0, 1.799618320610687 }]
    // ライブウンコ10：犯人を AIS-27 案 C（開始 14m・早歩き→ゆっくり。20 秒では開始距離を 20/60 に縮める）に替えたため、シード 1〜3 を取り直した。
    // 直前の値：[{ 0, 12, 1.6878… }, { 6, 15, 2.3983… }, { 0, 3, 1.7631… }]（steppedPerMin, dodgesPerMin, ambiguity）
    // ライブウンコ11：ピントを速さレバーに替えた（犯人を前へ押し戻す処理もなくした）。模擬プレイヤーはピントを動かさず、指名もまだしないので
    // clearRate・spottedRate は 0 のまま。踏む数・避ける数・ambiguity を取り直した。
    // ライブウンコ12：犯人より奥へ置く群衆の人数を一様にばらした（crowd-layout.js）ため、シード 1〜3 を取り直した。
    // 直前の値：[{ 3, 12, 2.3776… }, { 3, 15, 1.8836… }, { 6, 9, 1.7048… }]（steppedPerMin, dodgesPerMin, ambiguity）
    const golden = [
      { spottedRate: 0, clearRate: 0, steppedPerMin: 0, dodgesPerMin: 15, ambiguity: 2.2954545454545454 },
      { spottedRate: 0, clearRate: 0, steppedPerMin: 6, dodgesPerMin: 0, ambiguity: 1.6510416666666667 },
      { spottedRate: 0, clearRate: 0, steppedPerMin: 6, dodgesPerMin: 9, ambiguity: 1.7048543689320388 },
    ];

    [1, 2, 3].forEach((seed, i) => {
      const m = runEpisode(SHORT, seed, DT, { kind: 'dodger' });
      expect(m.spottedRate).toBe(golden[i].spottedRate);
      expect(m.clearRate).toBe(golden[i].clearRate);
      expect(m.steppedPerMin).toBeCloseTo(golden[i].steppedPerMin, 6);
      expect(m.dodgesPerMin).toBeCloseTo(golden[i].dodgesPerMin, 6);
      expect(m.ambiguity).toBeCloseTo(golden[i].ambiguity, 6);
    });
  });
});

describe('paceAction（足の前後の方針）', () => {
  it('追っていて犯人が 6m 先・近くに跡なし → 前へ出す（+range）', () => {
    const state = stateWithCulprit(6);
    expect(paceAction(state, true)).toEqual({ type: 'footTo', offset: FOOT.range });
  });

  it('追っていて犯人が 3m 先 → 基準（0）', () => {
    const state = stateWithCulprit(3);
    expect(paceAction(state, true)).toEqual({ type: 'footTo', offset: 0 });
  });

  it('よける必要のある跡が 1.5m 以内にある → 引く（-range）', () => {
    const state = stateWithCulprit(6, []);
    const near = { ...state, trail: [trailAhead(state, 1)] };
    expect(paceAction(near, true)).toEqual({ type: 'footTo', offset: -FOOT.range });
  });
});

describe('paceRate 1（足を使う）の実行', () => {
  it('5 シードを例外なく終わり、指標がすべて有限の数', () => {
    for (const seed of SEEDS) {
      const m = runEpisode(SHORT, seed, DT, { kind: 'dodger', bot: { ...DEFAULT_BOT, paceRate: 1 } });
      for (const v of Object.values(m)) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('見抜きの率の平均は、paceRate 0 以上（同じ調整値・5 シード）', () => {
    // 見抜きの率は隠れ判定の間引き（visEvery）に影響されない。間引いて 1 秒以内に収める
    const mean = (paceRate) =>
      SEEDS.reduce(
        (a, seed) =>
          a +
          runEpisode({ ...DEFAULT_TUNABLES, roundSeconds: 60, stepLimit: 1 }, seed, DT, {
            kind: 'dodger',
            visEvery: 10,
            bot: { ...DEFAULT_BOT, paceRate },
          }).spottedRate,
        0,
      ) / SEEDS.length;
    expect(mean(1)).toBeGreaterThanOrEqual(mean(0));
  });
});
