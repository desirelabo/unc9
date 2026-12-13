// 結果画面（drawResult）：配置（resultLayout）→ 描画（drawItems）→ 偽物の絵（drawFakeIn）の 3 段になっていることを確かめる
// 絵（drawSprite）は描画をまねた関数に差し替える（実際のブラウザの描画は使わない）
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES, SCREEN } from '../src/core/constants.js';
import { deepFreeze } from '../src/core/state.js';
import { startRound } from '../src/core/rules.js';
import { itemSpriteKind } from '../src/render/item.js';
import { drawResult } from '../src/render/result.js';
import { drawSprite } from '../src/render/sprites.js';
import { resultLayout } from '../src/render/ui-layout.js';
import { TYPE, UI_COLOR, fontOf } from '../src/render/ui-tokens.js';

// 描画の登録（CSS Paint API）はブラウザ専用なので、テストでは読み込みを空にする
vi.mock('../src/render/trail.js', () => ({}));
vi.mock('../src/render/sprites.js', () => ({ drawSprite: vi.fn(), registerPainter: vi.fn() }));

/** 描いた文字（字・色・不透明度つき）と、塗った四角を記録する偽の描画先。実際には描かない */
function recordingCtx() {
  const texts = [];
  const rects = [];
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    translate: noop,
    scale: noop,
    quadraticCurveTo: noop,
    moveTo: noop,
    lineTo: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    strokeRect: noop,
    fillRect: (x, y, w, h) => rects.push({ x, y, w, h, color: ctx.fillStyle }),
    fillText: (text, x, y) =>
      texts.push({ text, x, y, font: ctx.font, color: ctx.fillStyle, alpha: ctx.globalAlpha }),
  };
  return { ctx, texts, rects };
}

/** 結果画面の状態。引数の状態は書き換えない。endedAt と time でやり直しの受付を変えられる。seed でこのラウンドの偽物の種類を選ぶ */
function resultState({ reason, items = 1, points = 0, round = 1, time = 0, endedAt = 0, seed = 1 }) {
  const base = startRound(seed, DEFAULT_TUNABLES);
  const caught = reason === 'spotted';
  const score = {
    ...base.score,
    caught,
    spotted: reason === 'spotted',
    reason,
    items,
    points,
    round,
    endedAt,
  };
  return { ...base, phase: 'result', time, score };
}

/** 4 種類の偽物（seed 0〜3 が gem・choco・curry・acorn に対応する：mimicKindOf） */
const KINDS = [
  ['gem', 0],
  ['choco', 1],
  ['curry', 2],
  ['acorn', 3],
];

/** 結果の 3 通り（見出しの文言）。本物の数では救済しない（ライブウンコ５の新ルール） */
const RESULTS = [
  ['見抜いた', { reason: 'spotted' }, '見抜いた'],
  ['取り逃がし', { reason: 'escaped' }, '取り逃がした'],
  ['踏みすぎ', { reason: 'stepped' }, '踏みすぎた'],
];

/** 指名なし（従来の見抜きルール）の調整値。(a)〜(f) は従来の表示を確かめる */
const OFF = { designateSeconds: 0 };

/** 画面全体の地の塗り（次へ進む＝白地、ゲームオーバー＝黒地） */
const backgroundOf = (rects) => rects.find((r) => r.w === SCREEN.width && r.h === SCREEN.height);

describe('(a) 結果の見出し', () => {
  it.each(RESULTS)('%s：見出しの文言が fillText で描かれる', (_name, result, heading) => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState(result), OFF);
    expect(texts.map((t) => t.text)).toContain(heading);
  });
});

describe('(b) 次へ進む結果と、ゲームオーバーの地の色', () => {
  it.each([['見抜いた', { reason: 'spotted' }]])('%s は白地（paper）に黒い字（ink）', (_name, result) => {
    const { ctx, rects, texts } = recordingCtx();
    drawResult(ctx, resultState(result), OFF);
    expect(backgroundOf(rects).color).toBe(UI_COLOR.paper);
    expect(texts.find((t) => t.text === '次のラウンドへ').color).toBe(UI_COLOR.ink2);
  });

  it.each([
    ['取り逃がし', { reason: 'escaped' }],
    ['踏みすぎ', { reason: 'stepped' }],
  ])('%s は黒地（ink）に白い字（paper）', (_name, result) => {
    const { ctx, rects, texts } = recordingCtx();
    drawResult(ctx, resultState(result), OFF);
    expect(backgroundOf(rects).color).toBe(UI_COLOR.ink);
    expect(texts.find((t) => t.text === 'ゲームオーバー').color).toBe(UI_COLOR.plate);
  });
});

describe('(c) 偽物の結晶は slot の場所に 1 回描かれる', () => {
  it.each(KINDS)('%s：配置の slot の中心に、slot の大きさで 1 回', (kind, seed) => {
    const slot = resultLayout({
      reason: 'escaped',
      round: 1,
      points: 0,
      items: 1,
      itemGoal: 3,
      fakeHint: '',
    }).find((it) => it.kind === 'slot' && it.name === 'fake');
    vi.mocked(drawSprite).mockClear();
    drawResult(recordingCtx().ctx, resultState({ reason: 'escaped', seed }), OFF);
    const fakeCalls = vi.mocked(drawSprite).mock.calls.filter(([, s]) => s.kind.includes(':fake:'));
    expect(fakeCalls).toHaveLength(1);
    const [, sprite, at] = fakeCalls[0];
    expect(sprite).toEqual({ kind: itemSpriteKind(kind, true, 'near'), size: slot.w, blur: 0 });
    expect(at).toEqual({ x: slot.x + slot.w / 2, y: slot.y + slot.h * 0.62 });
  });
});

describe('(d) やり直しの受付（結果が出て 0.8 秒たつまでは出さない）', () => {
  it('0.5 秒後は「タップで」の字が出ない', () => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ reason: 'escaped', endedAt: 10, time: 10.5 }), OFF);
    expect(texts.some((t) => t.text.startsWith('タップで'))).toBe(false);
  });

  it('0.9 秒後は「タップでもう一度」が出る', () => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ reason: 'escaped', endedAt: 10, time: 10.9 }), OFF);
    expect(texts.map((t) => t.text)).toContain('タップでもう一度');
  });

  it('次へ進む結果も、受付の前は「タップで次へ」が出ない', () => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ reason: 'spotted', endedAt: 10, time: 10.2 }), OFF);
    expect(texts.some((t) => t.text === 'タップで次へ')).toBe(false);
  });
});

describe('(e) 旧い描画（靴底の絵・旧い札）は出ない', () => {
  it('見抜いた結果でも、靴底の絵（sole）は描かれず、「あの跡」の字も出ない', () => {
    vi.mocked(drawSprite).mockClear();
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState({ reason: 'spotted' }), OFF);
    expect(vi.mocked(drawSprite).mock.calls.some(([, s]) => s.kind === 'sole')).toBe(false);
    expect(texts.some((t) => t.text === 'あの跡')).toBe(false);
    expect(texts.map((t) => t.text)).toContain('自分の靴と同じだった。');
  });
});

describe('(f) 字は fontOf の形式（トークンの字だけ）', () => {
  const tokenFonts = Object.keys(TYPE).map((name) => fontOf(name));

  it.each(RESULTS)('%s：描いた字はすべて TYPE のどれか', (_name, result) => {
    const { ctx, texts } = recordingCtx();
    drawResult(ctx, resultState(result), OFF);
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(tokenFonts).toContain(t.font);
  });
});

describe('(g) 指名の正誤（state.player.pick と犯人の id から）', () => {
  /** 結果の状態に、犯人の id と指名（pick）を載せる */
  const withPick = (reason, pickOf) => {
    const s = resultState({ reason });
    const culprit = s.people.find((p) => p.kind === 'culprit');
    return { ...s, player: { ...s.player, pick: pickOf(culprit.id) } };
  };
  const draw = (state, t) => {
    const r = recordingCtx();
    vi.mocked(drawSprite).mockClear();
    drawResult(r.ctx, state, t);
    return r.texts.map((x) => x.text);
  };
  const ON = { designateSeconds: 30 };

  it('正解：指名した人が犯人。靴底の欠けの札と「犯人（一致）」が出る', () => {
    const t = draw(
      withPick('spotted', (id) => id),
      ON,
    );
    expect(t).toContain('犯人（一致）');
    expect(t).toContain('犯人の靴底の欠け');
    expect(t).not.toContain('このラウンドの偽物');
  });

  it('不正解：別の人を指名。指名した人と犯人を並べる', () => {
    const t = draw(
      withPick('escaped', (id) => id + 1),
      ON,
    );
    expect(t).toContain('指名した人');
    expect(t).toContain('犯人');
    expect(t).toContain('選んだ人とは別の人が犯人だった。');
  });

  it('指名しなかった：未指名の文言が出る', () => {
    const t = draw(
      withPick('escaped', () => -1),
      ON,
    );
    expect(t).toContain('時間内に指名できなかった。');
    expect(t).toContain('犯人の靴底の欠け');
  });

  it('踏みすぎ：指名の話は出ず、従来の偽物の振り返り', () => {
    const t = draw(
      withPick('stepped', (id) => id + 1),
      ON,
    );
    expect(t).toContain('このラウンドの偽物');
    expect(t).not.toContain('指名した人');
  });

  it.each(['spotted', 'escaped', 'stepped'])(
    '指名なし（designateSeconds 0）：%s は従来と同じ文字',
    (reason) => {
      const base = draw(resultState({ reason }), { designateSeconds: 0 });
      expect(
        draw(
          withPick(reason, (id) => id + 1),
          { designateSeconds: 0 },
        ),
      ).toEqual(base);
      expect(base).toContain('このラウンドの偽物');
    },
  );

  it('凍結した状態を書き換えない', () => {
    const s = deepFreeze(withPick('escaped', (id) => id + 1));
    expect(() => drawResult(recordingCtx().ctx, s, ON)).not.toThrow();
  });
});

describe('drawResult：状態は書き換えない・凍結しても例外が出ない', () => {
  it('凍結した状態でも例外が出ない', () => {
    const { ctx } = recordingCtx();
    expect(() => drawResult(ctx, deepFreeze(resultState({ reason: 'stepped' })))).not.toThrow();
  });
});
