import { CAMERA } from '../src/core/constants.js';
// 立った壁の帯（wallItems）の性質を確認する。描画（draw）は呼ばず、数と dz だけを見る。
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createInitialState, deepFreeze } from '../src/core/state.js';
import { wallItems } from '../src/render/world/walls.js';

/** 目の前 0.5m〜40m を 0.5m 刻みに分けた帯の数（walls.js の定義どおり） */
const BANDS = 79;

/** 全区間が通路（両側が壁）の一本道 */
const ALL_CORRIDOR = { segments: [{ kind: 'straight', length: 100, zone: 'corridor' }] };

/** 直線のホーム（区間が空。既定の STRAIGHT_COURSE と同じ） */
const STRAIGHT = { segments: [] };

describe('wallItems（立った壁の帯）', () => {
  it('直線のホームでは右の壁だけが返り、左の壁は返らない（帯ごとに 1 つ）', () => {
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    expect(items.length).toBe(BANDS);
  });

  it('通路では左右の壁が両方返り、帯ごとに 2 つ', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    expect(items.length).toBe(BANDS * 2);
  });

  it('返るのは dz と draw を持つ項目', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    for (const it of items) {
      expect(typeof it.dz).toBe('number');
      expect(typeof it.draw).toBe('function');
    }
  });

  it('dz は奥から手前へ並ぶ（前の項目ほど dz が大きい、同じ帯の左右は同じ dz）', () => {
    const items = wallItems(createInitialState(1, undefined, ALL_CORRIDOR));
    for (let i = 1; i < items.length; i++) {
      expect(items[i].dz).toBeLessThanOrEqual(items[i - 1].dz + 1e-9);
    }
  });

  it('dz は帯の手前側の値で、最初が約 39.5m、最後が約 0.5m', () => {
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    expect(items[0].dz).toBeCloseTo(39.5, 6);
    expect(items[items.length - 1].dz).toBeCloseTo(0.5, 6);
  });
});

/** 描画命令を記録する偽の文脈。fill と stroke のときの色・太さ・端の形を残す（描画の順番どおり） */
function paintRecorder() {
  /** @type {{ op: string, fillStyle?: string, strokeStyle?: string, lineWidth?: number, lineCap?: string, lineJoin?: string }[]} */
  const log = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    points: [],
    beginPath() {},
    moveTo(sx) {
      this.points.push({ sx });
    },
    lineTo(sx) {
      this.points.push({ sx });
    },
    closePath() {},
    ellipse() {},
    clipCount: 0,
    clip() {
      this.clipCount++;
    },
    setTransform() {},
    createPattern() {
      return {};
    },
    fillRect() {},
    save() {},
    restore() {},
    fill() {
      log.push({ op: 'fill', fillStyle: this.fillStyle });
    },
    stroke() {
      log.push({
        op: 'stroke',
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth,
        lineCap: this.lineCap,
        lineJoin: this.lineJoin,
      });
    },
  };
  return { ctx, log, clips: () => ctx.clipCount };
}

/** 途中に曲がり（90°）がある通路。曲がりは弧長 30〜40m、手前の直線は 30m */
const CURVED = {
  segments: [
    { kind: 'straight', length: 30, zone: 'corridor' },
    { kind: 'arc', length: 10, turn: Math.PI / 2, zone: 'corridor' },
    { kind: 'straight', length: 100, zone: 'corridor' },
  ],
};

describe('壁の継ぎ目と幅木（描き方）', () => {
  it('帯の四角形は奥へ 0.02m 延びて隣と重なり、同じ色の縁なぞりは使わない（継ぎ目を消す）', () => {
    const { ctx, log } = paintRecorder();
    const state = createInitialState(1, undefined, STRAIGHT);
    const items = wallItems(state);
    items[0].draw(ctx); // 最も奥の帯（39.5〜40m）
    const fill = log.find((e) => e.op === 'fill');
    expect(fill).toBeDefined();
    // 奥端の点は s = 40 + 0.02 の位置（直線なので dz = s − 目の位置）。画面の x は 195 + 横位置 × lateralScale ÷ dz
    const far = 195 + ((5 - state.player.x) * CAMERA.lateralScale) / (40.02 - state.player.z);
    const seen = ctx.points.some((p) => Math.abs(p.sx - far) < 1e-6);
    expect(seen).toBe(true);
    expect(log.some((e) => e.op === 'stroke' && e.strokeStyle === fill?.fillStyle)).toBe(false);
  });

  it('幅木の線は lineCap・lineJoin とも round', () => {
    const { ctx, log } = paintRecorder();
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    items[0].draw(ctx);
    const fill = log.find((e) => e.op === 'fill');
    const board = log.find((e) => e.op === 'stroke' && e.strokeStyle !== fill?.fillStyle);
    expect(board?.lineCap).toBe('round');
    expect(board?.lineJoin).toBe('round');
  });

  it('曲がりの近く（目の前 8m まで）の帯は 0.25m 刻み、直線と遠くは 0.5m 刻み', () => {
    // 目を弧長 28m に置く：曲がり（30〜40m）の手前 2m。直線 28.5〜30m は 3 帯、曲がりの近く 30〜36m は 24 帯、遠く 36〜68m は 64 帯
    const state = createInitialState(1, undefined, CURVED);
    const near = { ...state, player: { ...state.player, z: 28 } };
    expect(wallItems(near).length).toBe((3 + 24 + 64) * 2);
  });

  it('直線だけのコースは従来どおり 0.5m 刻み（79 帯）', () => {
    const state = createInitialState(1, undefined, STRAIGHT);
    expect(wallItems({ ...state, player: { ...state.player, z: 28 } }).length).toBe(79);
  });
});

/** 模様の作り置きを作るための偽の document（テストの間だけ差し替える） */
const docShim = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({ clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {} }),
  }),
};

describe('壁の模様（遠い帯には描かない）', () => {
  beforeAll(() => {
    globalThis.document = docShim;
  });
  afterAll(() => {
    delete globalThis.document;
  });

  it('(d) 30m より遠い帯（模様の係数が 0）は、clip も模様も描かない', () => {
    const { ctx, clips } = paintRecorder();
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    items[0].draw(ctx); // 39.5〜40m
    expect(clips()).toBe(0);
  });

  it('(d) 近い帯（模様の係数が 0 より大きい）は、帯の四角形で clip してから模様を重ねる', () => {
    const { ctx, clips } = paintRecorder();
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    items[items.length - 2].draw(ctx); // 1.0〜1.5m
    expect(clips()).toBeGreaterThan(0);
  });

  it('(d) 目の前 0.8m より近い帯は、模様を描かない（画面の端で大きく引き伸ばされるため）', () => {
    const { ctx, clips } = paintRecorder();
    const items = wallItems(createInitialState(1, undefined, STRAIGHT));
    items[items.length - 1].draw(ctx); // 0.5〜1m の帯は手前 0.5m 〜 1m。dz は帯の手前端 0.5m
    expect(clips()).toBe(0);
  });

  it('(e) 状態を凍結しても、帯の計算と描画は例外を出さない', () => {
    const { ctx } = paintRecorder();
    const frozen = deepFreeze(createInitialState(1, undefined, ALL_CORRIDOR));
    const items = wallItems(frozen);
    expect(() => {
      for (const it of items) it.draw(ctx);
    }).not.toThrow();
  });
});

describe('横道の口（壁へ描く）', () => {
  it('通路の壁の口は、帯の数を変えずに壁へ重ねて描かれる（口の分だけ塗りが増える）', () => {
    const { ctx, log } = paintRecorder();
    const state = createInitialState(1, undefined, ALL_CORRIDOR);
    const items = wallItems(state);
    expect(items.length).toBe(BANDS * 2);
    for (const it of items) it.draw(ctx);
    const fills = log.filter((e) => e.op === 'fill');
    const dark = fills.filter((e) => e.fillStyle === '#262626');
    expect(dark.length).toBeGreaterThan(0);
  });

  it('ホーム（右壁だけ）には口を描かない', () => {
    const { ctx, log } = paintRecorder();
    for (const it of wallItems(createInitialState(1, undefined, STRAIGHT))) it.draw(ctx);
    expect(log.some((e) => e.op === 'fill' && e.fillStyle === '#262626')).toBe(false);
  });
});
