// 組み立ての起点（composition root）。各層をつなぐのはこのファイルだけ。指揮役だけが変更する。
import { DEFAULT_TUNABLES, SCREEN } from '../core/constants.js';
import { deepFreeze } from '../core/state.js';
import { startRound } from '../core/rules.js';
import { parseTunables } from '../core/tunables.js';
import { update } from '../core/update.js';
import { attachGestures } from '../input/gestures.js';
import { drawScene } from '../render/scene.js';
import { drawResult } from '../render/result.js';
import { drawHud } from '../render/hud.js';
import { drawPost } from '../render/post.js';
import { drawFx } from '../render/fx.js';
import { createDebugPanel } from '../debug/panel.js';
import { createAudio } from '../audio/index.js';
import { startLoop } from './loop.js';

const DEV = new URLSearchParams(location.search).get('dev') !== '0';
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1);

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
/** 描画の解像度の上限。ぼけと粒状感が主の画面なので 1.5 倍で十分。高密度のスマホで描く画素数を抑える */
const MAX_DPR = 1.5;
const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
canvas.width = SCREEN.width * dpr;
canvas.height = SCREEN.height * dpr; // 操作域（下 1/4）も同じキャンバスに描き、そこでもスワイプを受ける
ctx.scale(dpr, dpr);

/** 390×844 の画面を、縦横比を保って端末の表示域に収める（小さい端末で HUD が切れないように） */
function fitFrame() {
  const frame = document.getElementById('frame');
  if (!frame) return;
  const s = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / SCREEN.height);
  frame.style.transform = `scale(${s})`;
}
fitFrame();
window.addEventListener('resize', fitFrame);

/** @type {import('../core/types.js').Tunables} */
let tunables = parseTunables(params.get('t'), DEFAULT_TUNABLES); // ?t=crowdCount:10,... で上書き
let state = startRound(seed, tunables);
/** @type {import('../core/types.js').Action[]} */
let queue = [];

attachGestures(
  canvas,
  (a) => queue.push(a),
  () => state,
);
// 音：最初のタップ（キー操作）で鳴り出す（スマホの自動再生の制限）。裏に回ると止める。?sound=0 で鳴らさない
const audio = params.get('sound') === '0' ? null : createAudio();
if (audio) {
  const unlock = () => audio.unlock();
  canvas.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
}
const panel = document.getElementById('debug');
if (DEV && panel) createDebugPanel(panel, tunables, (t) => (tunables = t));

startLoop({
  step(dt) {
    const actions = queue;
    queue = [];
    state = update(state, actions, dt, tunables);
    if (DEV) deepFreeze(state); // 描画側が状態を書き換えたら即エラーにする
  },
  render() {
    drawScene(ctx, state, tunables);
    drawPost(ctx, state.time);
    if (state.phase === 'playing') drawFx(ctx, state); // 拾った・踏んだ・減速の手応え（ゲーム域）
    drawHud(ctx, state, tunables);
    if (state.phase === 'result') drawResult(ctx, state);
    audio?.update(state, tunables);
  },
});

// 自動確認（Playwright）用に読み取り専用で公開
Object.defineProperty(window, '__w1', { get: () => ({ state, tunables }) });
