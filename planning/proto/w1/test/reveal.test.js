// 種明かし（reveal*.js）：避ける配置が純粋で元を変えない・目標は動かない・顔が頭の実際の位置に重なる・動きを減らす設定・kind を読まない
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { wallsAt } from '../src/core/course.js';
import { startRound } from '../src/core/rules.js';
import { deepFreeze } from '../src/core/state.js';
import { setReduceMotion } from '../src/render/shared/motion-pref.js';
import { projectOnCourse, peopleItems } from '../src/render/people/people.js';
import { kindOfStage, poseOf } from '../src/render/people/person-pose.js';
import { lookOf } from '../src/render/people/person-variant.js';
import { IDENTITY, T, focusView, headOf, revealHead, viewAt } from '../src/render/result/reveal-camera.js';
import { revealState, revealTargets } from '../src/render/result/reveal-state.js';
import {
  drawReveal,
  revealActive,
  revealDone,
  revealDuration,
  revealFaces,
  revealPlan,
} from '../src/render/result/reveal.js';
import { drawScene } from '../src/render/scene.js';

/** 描く絵の登録（painter）を記録し、帯ごとの描画（drawFigureRows）を行列つきで記録する。実際の絵は作らない */
const { painters, rows } = vi.hoisted(() => ({ painters: new Map(), rows: [] }));
vi.mock('../src/render/sprites/sprites.js', () => ({
  registerPainter: (kind, p) => painters.set(kind, p),
  beginSpriteFrame: () => undefined,
  setSpriteDpr: () => undefined,
  takeSprite: () => ({}),
  drawFigureRows: (ctx, _t, y0, y1) => rows.push({ m: [...ctx.m], y0, y1 }),
  drawSprite: () => undefined,
}));
vi.mock('../src/render/scene.js', () => ({ drawScene: vi.fn() }));

/** 行列（a b c d e f）を追う偽の描画先。translate・rotate・scale・save・restore を実際に計算し、ほかの命令は記録だけ */
function matrixCtx() {
  const calls = [];
  const stack = [];
  const o = {
    m: [1, 0, 0, 1, 0, 0],
    calls,
    filter: 'none',
    getTransform: () => ({ a: o.m[0] }),
    save: () => stack.push([...o.m]),
    restore: () => (o.m = stack.pop() ?? o.m),
    translate: (x, y) => {
      const [a, b, c, d, e, f] = o.m;
      o.m = [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
    },
    scale: (x, y) => {
      const [a, b, c, d, e, f] = o.m;
      o.m = [a * x, b * x, c * y, d * y, e, f];
    },
    rotate: (r) => {
      const [a, b, c, d, e, f] = o.m;
      const [co, si] = [Math.cos(r), Math.sin(r)];
      o.m = [a * co + c * si, b * co + d * si, -a * si + c * co, -b * si + d * co, e, f];
    },
    measureText: () => ({ width: 10 }),
  };
  return new Proxy(o, {
    get: (t, k) => (k in t ? t[k] : (...args) => void calls.push([k, args])),
    set: (t, k, v) => ((t[k] = v), true),
  });
}
const at = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

/**
 * 結果の状態。pick は指名した人の番号（-1 で指名なし）。culprit は state から
 * @param {{ seed?: number, pick?: 'crowd' | 'culprit' | 'none', reason?: string, endedAt?: number }} o
 */
function resultState({ seed = 1, pick = 'crowd', reason = 'escaped' } = {}) {
  const s = startRound(seed, DEFAULT_TUNABLES);
  const culprit = s.people.find((p) => p.kind === 'culprit');
  const crowd = s.people.find((p) => p.kind === 'crowd' && projectOnCourse(s, p.z, p.x));
  const id = pick === 'none' ? -1 : pick === 'culprit' ? culprit.id : crowd.id;
  return deepFreeze({
    ...s,
    phase: 'result',
    time: 100,
    score: { ...s.score, reason, endedAt: 100 },
    player: { ...s.player, pick: id, locked: id >= 0 },
  });
}
const sx = (s, p) => projectOnCourse(s, p.z, p.x).s.sx;
const at0 = (s, t) => ({ ...s, time: s.score.endedAt + t });

beforeEach(() => setReduceMotion(false));
afterEach(() => {
  setReduceMotion(false);
  rows.length = 0;
});

describe('revealState（避ける配置）', () => {
  it('元の状態を書き換えない（凍結されていても例外にならない）。t=0 は終了時の配置と一致する', () => {
    const s = resultState();
    const before = JSON.stringify(s);
    expect(() => revealState(s, 1)).not.toThrow();
    expect(JSON.stringify(s)).toBe(before);
    expect(revealState(s, 0).people).toEqual(s.people);
  });

  it('指名した人・犯人の位置は動かさない。ほかの誰かは動く', () => {
    const s = resultState();
    const out = revealState(s, T.part[1]);
    const targets = revealTargets(s);
    expect(targets.length).toBe(2);
    for (const id of targets) {
      const [a, b] = [s.people.find((p) => p.id === id), out.people.find((p) => p.id === id)];
      expect([b.x, b.z]).toEqual([a.x, a.z]);
    }
    const moved = out.people.filter((p, i) => !targets.includes(p.id) && p.x !== s.people[i].x);
    expect(moved.length).toBeGreaterThan(0);
    for (const [i, p] of out.people.entries()) expect(p.z).toBe(s.people[i].z); // 奥行きは変えない
  });

  it('当たり：他の人は犯人から離れる向きにずれ、画面上の距離は縮まない（動いた分だけ向きが合う）', () => {
    const s = resultState({ pick: 'culprit' });
    const out = revealState(s, T.part[1]);
    const c = s.people.find((p) => p.kind === 'culprit');
    let moved = 0;
    s.people.forEach((p, i) => {
      const q = out.people[i];
      if (p.id === c.id || !projectOnCourse(s, p.z, p.x)) return;
      const [before, after] = [sx(s, p) - sx(s, c), sx(out, q) - sx(out, c)];
      expect(Math.abs(after)).toBeGreaterThanOrEqual(Math.abs(before) - 1e-9);
      // 壁の手前で押し戻された人は、向きが逆になりうるので数えない
      const w = wallsAt(s.course, p.z);
      const clamped = q.x >= w.right - 0.35 - 1e-9 || q.x <= (w.left ?? -Infinity) + 0.35 + 1e-9;
      // 画面でほぼ同じ位置（1px 未満）の人は、向きを番号の偶奇で決めるので、向きの確認から外す
      if (q.x !== p.x && !clamped && Math.abs(before) >= 1) {
        moved++;
        expect(Math.sign(q.x - p.x)).toBe(Math.sign(before) || Math.sign(q.x - p.x));
      }
    });
    expect(moved).toBeGreaterThan(0);
  });

  it('途中ほどずれが小さい（0 → 完了へ単調）。完了以降は同じ形', () => {
    const s = resultState({ pick: 'culprit' });
    const total = (t) =>
      revealState(s, t).people.reduce((sum, p, i) => sum + Math.abs(p.x - s.people[i].x), 0);
    expect(total(0.3)).toBeLessThan(total(0.6));
    expect(total(0.6)).toBeLessThan(total(T.part[1]));
    expect(revealState(s, T.end)).toEqual(revealState(s, 10));
  });

  it('動きを減らす設定：t=0 から避けきった形（完了後と同じ）', () => {
    const s = resultState();
    const done = revealState(s, 10);
    setReduceMotion(true);
    expect(revealState(s, 0)).toEqual(done);
  });

  it('座標は有限で、壁の内側を保つ', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = resultState({ seed });
      for (const t of [0, 0.5, 1, 4]) {
        for (const p of revealState(s, t).people)
          expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
      }
    }
  });
});

describe('頭の位置（人の絵の頭の円と一致する）', () => {
  /** 本物の drawPosed と painter（頭の円 arc）から、頭の画面位置・半径を求める（headOf を使わない） */
  function drawnHead(s, id) {
    const p = s.people.find((q) => q.id === id);
    const only = { ...s, people: [p], crossers: [] };
    const ctx = matrixCtx();
    peopleItems(only, DEFAULT_TUNABLES)[0].draw(ctx);
    const pose = poseOf(p, s.seed, s.time, DEFAULT_TUNABLES);
    const size = 330 * projectOnCourse(s, p.z, p.x).s.scale;
    const rec = [];
    const pctx = new Proxy(
      {},
      {
        get: (_t, k) => (k === 'arc' ? (x, y, r) => rec.push({ x, y, r }) : () => undefined),
        set: () => true,
      },
    );
    painters.get(kindOfStage(pose.stage, lookOf(s.seed, id))).paint(pctx, size);
    const head = rec.find((a) => a.r > 0.07 * size && a.r < 0.1 * size);
    const row = rows.find((r) => r.y0 <= head.y && head.y < r.y1 - 1) ?? rows[0];
    return { ...at(row.m, head.x, head.y), r: head.r * Math.hypot(row.m[0], row.m[1]) };
  }

  it('headOf は描かれる頭の円の中心・半径と数 px 以内で一致する（型・大きさ・かがみ・傾きが違う人たち）', () => {
    let checked = 0;
    for (const seed of [1, 2, 3]) {
      const s = resultState({ seed });
      for (const p of s.people) {
        if (!projectOnCourse(s, p.z, p.x)) continue;
        const [h, d] = [headOf(s, DEFAULT_TUNABLES, p.id), drawnHead(s, p.id)];
        rows.length = 0;
        expect(Math.hypot(h.x - d.x, h.y - d.y)).toBeLessThan(Math.max(3, d.r * 0.5));
        expect(Math.abs(h.r - d.r)).toBeLessThan(Math.max(1.5, d.r * 0.15));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('写らない人・壁に隠れた人の顔は、画面の中ほどの仮の位置に置く（pinned）', () => {
    const s = resultState();
    const far = { ...s, people: s.people.map((p) => ({ ...p, x: -50 })) };
    const h = revealHead(far, DEFAULT_TUNABLES, s.people[0].id);
    expect(h.pinned).toBe(true);
    expect(h.x).toBe(195);
  });
});

describe('時間割・視点・顔の組み立て', () => {
  it('種明かしの対象：指名の正誤が出る結果だけ。踏みすぎ・指名の仕組みなし・プレイ中は null', () => {
    expect(revealPlan(resultState(), DEFAULT_TUNABLES)?.verdict).toBe('wrong');
    expect(revealPlan(resultState({ pick: 'culprit' }), DEFAULT_TUNABLES)?.verdict).toBe('correct');
    expect(revealPlan(resultState({ pick: 'none' }), DEFAULT_TUNABLES)?.verdict).toBe('none');
    expect(revealPlan(resultState({ reason: 'stepped' }), DEFAULT_TUNABLES)).toBeNull();
    expect(revealPlan(resultState(), { ...DEFAULT_TUNABLES, designateSeconds: 0 })).toBeNull();
    expect(revealPlan({ ...resultState(), phase: 'playing' }, DEFAULT_TUNABLES)).toBeNull();
  });

  it('T.end 秒で終わり、結果カードへ（動きを減らす設定は 1.5 秒）', () => {
    const s = resultState();
    expect(revealActive(at0(s, T.end - 0.05), DEFAULT_TUNABLES)).toBe(true);
    expect(revealActive(at0(s, T.end + 0.001), DEFAULT_TUNABLES)).toBe(false);
    expect(revealDone(at0(s, T.end + 0.05), DEFAULT_TUNABLES)).toBe(true);
    expect(revealDone(resultState({ reason: 'stepped' }), DEFAULT_TUNABLES)).toBe(true); // 種明かしなしは即カード
    setReduceMotion(true);
    expect(revealDuration()).toBe(T.endReduced);
    const r2 = { ...s, score: { ...s.score, round: 2 } };
    expect(revealActive(at0(r2, 1.6), DEFAULT_TUNABLES)).toBe(false);
    // 1 面はヒント 3 枚を見せるため、動きを減らす設定でも通常の長さ（U-S9）
    expect(revealDuration(s)).toBe(T.end);
    expect(revealActive(at0(s, T.end - 0.05), DEFAULT_TUNABLES)).toBe(true);
  });

  it('顔：ハズレは指名した人→犯人、当たり・指名なしは犯人だけ。完了で進み具合 1。動きを減らす設定は最初から 1', () => {
    const plan = revealPlan(resultState(), DEFAULT_TUNABLES);
    expect(revealFaces(plan, 0).map((f) => f.outcome)).toEqual(['picked-miss', 'culprit-miss']);
    expect(revealFaces(plan, 0).map((f) => f.progress)).toEqual([0, 0]);
    expect(revealFaces(plan, T.end).map((f) => f.progress)).toEqual([1, 1]);
    expect(
      revealFaces(revealPlan(resultState({ pick: 'culprit' }), DEFAULT_TUNABLES), 5).map((f) => f.outcome),
    ).toEqual(['hit']);
    expect(revealFaces(revealPlan(resultState({ pick: 'none' }), DEFAULT_TUNABLES), 5)).toHaveLength(1);
    setReduceMotion(true);
    expect(revealFaces(plan, 0).map((f) => f.progress)).toEqual([1, 1]);
    expect(revealFaces(plan, 0).every((f) => f.started)).toBe(true);
  });

  it('視点：t=0 は終了時の画面（変換なし）。寄ると拡大し、見える範囲は元の画面の外へ出ない。移りは連続', () => {
    const [a, b] = [
      { x: 80, y: 300, r: 6 },
      { x: 300, y: 330, r: 9 },
    ];
    expect(viewAt(0, a, b)).toEqual(IDENTITY);
    const v = viewAt(T.shift[0], a, b);
    expect(v.k).toBeGreaterThan(1);
    for (const t of [0, 0.5, 1, 1.9, T.shift[0], 3.3, 3.6, T.shift[1], 5]) {
      const w = viewAt(t, a, b);
      expect(w.tx).toBeLessThanOrEqual(0);
      expect(w.tx).toBeGreaterThanOrEqual(390 * (1 - w.k) - 1e-9);
      expect(w.ty).toBeLessThanOrEqual(0);
      expect(Object.values(w).every(Number.isFinite)).toBe(true);
    }
    const [start, before] = [viewAt(T.shift[0], a, b), viewAt(T.shift[0] - 1e-6, a, b)];
    for (const key of ['k', 'tx', 'ty']) expect(start[key]).toBeCloseTo(before[key], 3);
    expect(viewAt(T.shift[1], a, b).k).toBeCloseTo(focusView(b, 1).k, 6);
  });
});

describe('drawReveal', () => {
  beforeEach(() => {
    vi.mocked(drawScene).mockClear();
  });

  it('t=0 は変換なしで drawScene（終了時の画面）。寄ったあとは拡大した ctx で drawScene を呼ぶ', () => {
    const s = resultState({ pick: 'culprit' });
    const seen = [];
    vi.mocked(drawScene).mockImplementation((ctx) => void seen.push([...ctx.m]));
    drawReveal(matrixCtx(), at0(s, 0), DEFAULT_TUNABLES);
    drawReveal(matrixCtx(), at0(s, 2.5), DEFAULT_TUNABLES);
    expect(seen[0]).toEqual([1, 0, 0, 1, 0, 0]);
    expect(seen[1][0]).toBeGreaterThan(1);
  });

  it('種明かしのない結果・終わったあとは、変換なしの drawScene と同じ', () => {
    const seen = [];
    vi.mocked(drawScene).mockImplementation((ctx) => void seen.push([...ctx.m]));
    drawReveal(matrixCtx(), resultState({ reason: 'stepped' }), DEFAULT_TUNABLES);
    drawReveal(matrixCtx(), at0(resultState(), T.end + 1), DEFAULT_TUNABLES);
    expect(seen).toEqual([
      [1, 0, 0, 1, 0, 0],
      [1, 0, 0, 1, 0, 0],
    ]);
  });

  it('顔の位置は、変換後の頭の位置（k·頭 + t）。どの時刻・設定でも数は有限', () => {
    const s = resultState({ pick: 'culprit' });
    const plan = revealPlan(s, DEFAULT_TUNABLES);
    const parted = revealState(at0(s, 3), 3);
    const head = revealHead(parted, DEFAULT_TUNABLES, plan.culpritId);
    const view = viewAt(3, null, head);
    const ctx = matrixCtx();
    drawReveal(ctx, at0(s, 3), DEFAULT_TUNABLES);
    const poly = ctx.calls.filter(([k]) => k === 'lineTo' || k === 'moveTo');
    expect(poly.length).toBeGreaterThan(0);
    const xs = poly.map(([, [x]]) => x);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    expect(Math.abs(mid - (view.k * head.x + view.tx))).toBeLessThan(view.k * head.r * 1.5);
  });

  it('どの時刻・設定・指名でも、描く命令の数は有限', () => {
    const cases = [false, true].flatMap((r) => ['crowd', 'culprit', 'none'].map((p) => [r, p]));
    const times = Array.from({ length: 17 }, (_, i) => i * 0.25);
    for (const [reduce, pick] of cases) {
      setReduceMotion(reduce);
      for (const t of times) {
        const c = matrixCtx();
        drawReveal(c, at0(resultState({ pick }), t), DEFAULT_TUNABLES);
        const nums = c.calls.flatMap(([, args]) => args.filter((v) => typeof v === 'number'));
        expect(nums.every(Number.isFinite)).toBe(true);
      }
    }
  });
});

describe('kind（犯人かどうか）', () => {
  it('reveal*.js は人の kind を読まない（犯人の特定は result-faces.js の culpritIdOf の 1 か所）', () => {
    for (const f of ['reveal.js', 'reveal-camera.js', 'reveal-state.js']) {
      const src = readFileSync(new URL(`../src/render/result/${f}`, import.meta.url), 'utf8');
      expect(src, f).not.toMatch(/\.kind\b|\bkind\s*[:=]=?=?\s*'(culprit|crowd)'|'culprit'/);
    }
    const all = readFileSync(new URL('../src/render/result/reveal.js', import.meta.url), 'utf8');
    expect(all).toContain('culpritIdOf');
  });

  it('顔の一覧は番号と結果だけで決まる（人の kind を渡さない）', () => {
    const a = revealFaces({ pickId: 3, culpritId: 7, verdict: 'wrong' }, 3);
    expect(a.map((f) => [f.id, f.outcome])).toEqual([
      [3, 'picked-miss'],
      [7, 'culprit-miss'],
    ]);
  });
});
