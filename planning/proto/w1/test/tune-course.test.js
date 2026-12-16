// 自動調整：曲がったコース（tunables.curviness）での測り方
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORRIDOR, DEFAULT_TUNABLES, STRAIGHT_COURSE } from '../src/core/constants.js';
import { createInitialState } from '../src/core/state.js';
import { parseTunables } from '../src/core/tunables.js';
import { runEpisode, simulate } from '../tools/tune-lib.mjs';
import { ITEM_MEMORY_SEC, createBrain, reactFrame } from '../tools/tune-bot.mjs';
import { seeItems, visiblePeople } from '../tools/tune-vis.mjs';

const config = JSON.parse(readFileSync(new URL('../tools/tune-targets.json', import.meta.url), 'utf8'));
const SHORT = { ...DEFAULT_TUNABLES, roundSeconds: 10 };
const DT = 1 / 30;

describe('曲がったコース（tunables.curviness）', () => {
  const LONG = { ...DEFAULT_TUNABLES, roundSeconds: 60 };

  it('既定は curviness 1（探索の対象外の固定値）。0 の simulate は直線、1 ならカーブ（arc）を含む', () => {
    expect(config.tunables).not.toContain('curviness');
    expect(simulate({ ...SHORT, curviness: 0 }, 1, DT).state.course.segments).toEqual([]);
    expect(simulate(SHORT, 1, DT).state.course.segments.some((seg) => seg.kind === 'arc')).toBe(true);
  });

  it('curviness 0 の指標は従来の直線と同じ値（同じシード・固定の調整値。キーの順は runEpisode の返り値）', () => {
    // 順は runEpisode の返り値（ambiguity, culpritInView, culpritVisible, steppedPerMin, trailVisible, itemVisibleRate, visibleCrowd, …）
    // 通路を幅 6m に広げたときに取り直した値（広がって人に隠れにくくなり、見える人・物が増えた）
    // T63 で取り直した（踏む判定を足の位置へ移し、踏む時刻が早まったため）。旧値：
    // [2.680702, 0.673333, 0.815, 18, 2.485, 0.887621, 9.255, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // T70 の押し戻しで取り直した。旧値：[2.764912, 0.673333, 0.815, 18, 2.146667, 0.871696, 9.095, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // T84 で取り直した（踏む判定を半径 0.25m の円から足の矩形（奥行き ±0.135m・横 ±0.25m）に替えたため。
    // 踏む範囲が狭くなり、踏む数が 18 → 15 回/分に減った。その後 halfWidth を 0.3 に広げたが、再計算で値は変わらなかった）。旧値（円）：[2.870175, 0.673333, 0.888333, 18, 1.991667, 0.769822, 8.683333, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // カメラを正しい透視（横の縮尺 190・目の高さ 1.6m）に替えて取り直した（人の幅が画面で 2 倍になり、見え方の指標が変わった）。
    // 旧値：[2.908772, 0.673333, 0.888333, 15, 2.05, 0.772362, 8.733333, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // 跡を時間ごとから、犯人の歩いた距離ごと（printStride）に替えて取り直した（足跡・ウンコの出方が変わった）。旧値：
    // [3.412281, 0.673333, 1, 15, 2.07, 0.870327, 12.288333, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // 足の位置で速さ・ピントの届く距離が決まり、犯人が実際の速さに合わせなくなり、見抜けばすぐ次へ進む規則に替えて取り直した。旧値：
    // [3.262982, 0.673333, 1, 9, 1.465, 0.874437, 12.588333, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // ライブウンコ６：本物の出る数を減らした（REAL_ITEM.perSecond 0.5→0.17）ため itemVisibleRate が 0.791315→0.828463。旧値の itemVisibleRate：0.791315
    // ライブウンコ７：犯人の速さを、距離が約 4m から制限時間いっぱいかけて縮む計画に沿わせる式に替えた（culprit-speed.js）ため、
    // 20 秒でも犯人の動きが変わり ambiguity・culpritVisible 系の値が動いた。旧値：[4.274707, 1, 0.815, 12, 2.421667, 0.828463, 12.6, ...]
    // ライブウンコ８：CATCH_GAP 0.6→1.8（犯人が靴より手前に入らないように）で取り直した。旧値：[3.871022, 1, 0.923333, 12, 2.393333, 0.852568, 12.328333, ...]
    // 本物を「人の足元」に出すようにした（item-drop.js）ため itemVisibleRate だけ 0.981106→0.950346（乱数の消費順と出る位置が変わった。ほかの値は同じ）
    // ライブウンコ10：犯人を AIS-27 案 C（開始 14m・早歩き→ゆっくり。20 秒では開始距離を 20/60 に縮める）に替えて取り直した。
    // 旧値：[5.033501, 1, 0.97, 12, 3.281667, 0.950346, 12.996667, 4.166667, 0, 0, 0, 0, 0, 0, 0]
    // ライブウンコ12：犯人より奥へ置く群衆の人数を一様にばらした（crowd-layout.js）ため取り直した。旧値：[2.229592, 1, 0.406667, 15, 3.196667, 0.743177, 12.448333, 4.166667, 0, ...]
    const golden = [2.161565, 1, 0.251667, 15, 2.496667, 0.567644, 11.681667, 4.166667, 0, 0, 0, 0, 0, 0, 0];
    const fixed = parseTunables(
      'crowdCount:30,printStride:1,blurStrength:5,roundSeconds:20,stepLimit:4,culpritSway:1.5,crowdWidth:3.2,curviness:0,crowdWander:0,bodyChaos:0,crowdNear:0',
    );
    const got = Object.values(runEpisode(fixed, 1, DT));
    got.forEach((v, i) => expect(v).toBeCloseTo(golden[i], 5));
  });

  it('curviness 1 でも straight と dodger の runEpisode は例外なく終わり、指標は有限の数になる', () => {
    for (const kind of ['straight', 'dodger'])
      for (const s of [1, 2, 3]) {
        const m = runEpisode({ ...LONG, curviness: 1 }, s, DT, { kind, bot: config.bot });
        Object.values(m).forEach((v) => expect(Number.isFinite(v)).toBe(true));
      }
  });

  it('弧に沿って 20m 先の人は、カメラから見た奥行きが 14m 以内なら見える（直線の弧長では見えない）', () => {
    // 半径 10m・90° の円弧のあと直線。s=20 の人は、カメラから見ると奥行き 10m
    const arc = { kind: 'arc', length: 5 * Math.PI, turn: Math.PI / 2 };
    const course = { segments: [arc, { kind: 'straight', length: 100 }] };
    const people = [{ id: 1, kind: 'crowd', x: 0, z: 20, speed: 0 }];
    expect(visiblePeople({ player: { x: 0, z: 0 }, course, people }).has(1)).toBe(true);
    expect(visiblePeople({ player: { x: 0, z: 0 }, course: STRAIGHT_COURSE, people }).has(1)).toBe(false);
  });

  it('連絡通路の角の向こうの人は、見えないものとして visiblePeople に入らない（手前の人は入る）', () => {
    // 通路の直線 5m → 右折（半径＝右の壁＋0.3m・90°）→ 直線 10m。2本目の直線の人は、1本目の右の壁に隠れる
    const r = CORRIDOR.rightX + 0.3;
    const corner = {
      segments: [
        { kind: 'straight', length: 5, zone: 'corridor' },
        { kind: 'arc', length: (r * Math.PI) / 2, turn: Math.PI / 2, zone: 'corridor' },
        { kind: 'straight', length: 10, zone: 'corridor' },
      ],
    };
    const player = { x: 0, z: 0 };
    const ahead = { id: 1, kind: 'crowd', x: 0, z: 3, speed: 0 };
    const behindCorner = { id: 2, kind: 'crowd', x: 0, z: 5 + (r * Math.PI) / 2 + 6, speed: 0 };
    const seen = visiblePeople({ player, course: corner, people: [ahead, behindCorner] });
    expect(seen.has(1)).toBe(true);
    expect(seen.has(2)).toBe(false);
  });
});

describe('模擬プレイヤーの判断（tools/tune-bot.mjs）：ウンコを踏まずによけ、本物へは安全なときだけ寄る', () => {
  const base = createInitialState(1, DEFAULT_TUNABLES, STRAIGHT_COURSE);
  const fake = (z, x) => ({ x, z, bornAt: 0, kind: 'gem', fake: true });
  const real = (z, x) => ({ x, z, bornAt: 0, kind: 'gem', fake: false });
  /** 焦点を 4m に合わせ、本物を 4m 先の x に置いた状態（見える範囲は 6m まで） */
  const stateWith = (trail, people = []) => ({
    ...base,
    player: { ...base.player, focus: 4, targetX: 0, x: 0, z: 0 },
    people,
    trail,
  });
  const bot = { lookAhead: 2, reactionSec: 0.6, missRate: 0, readRate: 1 };
  const brainFor = () => createBrain(1);

  it('本物へ寄る先の段に、先のウンコがあるときは寄らない（空いているときは寄る）', () => {
    const toward = stateWith([real(4, 1.0)]);
    expect(reactFrame(toward, 'dodger', bot, brainFor())).toEqual([{ type: 'sidestep', dir: 1 }]);
    const blocked = stateWith([real(4, 1.0), fake(1.5, 0.5)]);
    expect(reactFrame(blocked, 'dodger', bot, brainFor())).toEqual([]);
  });

  it('ウンコを避けるとき、遠ざかる側の段が塞がっていれば、途中まで空いている反対側へよける', () => {
    // 足元の先 1.2m にウンコ（横 0）。遠ざかる側（右）の 0.5 段目もウンコで塞がっている
    const blockedRight = stateWith([fake(1.2, 0), fake(1.8, 0.5)]);
    expect(reactFrame(blockedRight, 'dodger', bot, brainFor())).toEqual([{ type: 'sidestep', dir: -1 }]);
    const openRight = stateWith([fake(1.2, 0)]);
    expect(reactFrame(openRight, 'dodger', bot, brainFor())).toEqual([{ type: 'sidestep', dir: 1 }]);
  });
});

describe('床の物の隠れ（tools/tune-vis.mjs の seeItems）', () => {
  const player = { x: 0, z: 0 };
  const item = (z, x) => ({ x, z, bornAt: 0, kind: 'gem', fake: true });
  const person = (z, x) => ({ id: 1, kind: 'crowd', x, z, speed: 0 });
  const visible = (trail, people) => seeItems({ player, course: STRAIGHT_COURSE, people, trail }).visible;

  it('手前の人の下半身に重なる床の物は隠れ、人の横へずれた物は見える', () => {
    // 人は奥行き 2m。奥行き 3m の物は人の足元の上（下半身）に重なる。横へ 1.5m ずれた物は重ならない
    const hidden = item(3, 0);
    const beside = item(3, 1.5);
    expect(visible([hidden, beside], [person(2, 0)])).toEqual([beside]);
  });

  it('人より手前の物は、その人に隠れない', () => {
    const front = item(1.5, 0);
    expect(visible([front], [person(2, 0)])).toEqual([front]);
  });

  it('奥行き 0.5m 未満・6m を超える物は見えていない（範囲に入らない）', () => {
    expect(visible([item(7, 0)], [])).toEqual([]);
    expect(seeItems({ player, course: STRAIGHT_COURSE, people: [], trail: [item(7, 0)] }).inRange).toBe(0);
  });

  it('角の向こうの床の物は見えない（手前の物は見える）', () => {
    const corner = {
      segments: [
        { kind: 'straight', length: 5, zone: 'corridor' },
        { kind: 'arc', length: (2.6 * Math.PI) / 2, turn: Math.PI / 2, zone: 'corridor' },
        { kind: 'straight', length: 10, zone: 'corridor' },
      ],
    };
    const ahead = item(3, 0);
    const behind = item(12, 0);
    const seen = seeItems({ player, course: corner, people: [], trail: [ahead, behind] }).visible;
    expect(seen).toEqual([ahead]);
  });
});

describe('模擬プレイヤーは見えた物だけで判断し、一度見えた物は ITEM_MEMORY_SEC の間覚えている', () => {
  const base = createInitialState(1, DEFAULT_TUNABLES, STRAIGHT_COURSE);
  const fake = (z, x) => ({ x, z, bornAt: 0, kind: 'gem', fake: true });
  // 奥行き 0.9m の人が、奥行き 1.2m のウンコを足元から胴体の下半分まで隠す
  const hider = { id: 9, kind: 'crowd', x: 0, z: 0.9, speed: 0 };
  const hiddenState = (time) => ({
    ...base,
    time,
    player: { ...base.player, focus: 1.2, targetX: 0, x: 0, z: 0 },
    people: [hider],
    trail: [fake(1.2, 0)],
  });
  const bot = { lookAhead: 2, reactionSec: 0.6, missRate: 0, readRate: 1 };

  it('人に隠れているウンコは、見えたことがなければよけない', () => {
    expect(reactFrame(hiddenState(5), 'dodger', bot, createBrain(1))).toEqual([]);
  });

  it('見えた直後に隠れたウンコは、覚えている間はよける', () => {
    const brain = createBrain(1);
    const seenBefore = { ...hiddenState(5), people: [] };
    reactFrame(seenBefore, 'dodger', bot, brain);
    expect(reactFrame(hiddenState(5 + ITEM_MEMORY_SEC / 2), 'dodger', bot, brain)).toEqual([
      { type: 'sidestep', dir: 1 },
    ]);
  });

  it('ITEM_MEMORY_SEC を過ぎたら忘れ、よけない', () => {
    const brain = createBrain(1);
    reactFrame({ ...hiddenState(5), people: [] }, 'dodger', bot, brain);
    expect(reactFrame(hiddenState(5 + ITEM_MEMORY_SEC + 1), 'dodger', bot, brain)).toEqual([]);
  });
});
