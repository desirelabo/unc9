// 組み立ての起点（composition root）。各層をつなぐのはこのファイルだけ。指揮役だけが変更する。
import { DEFAULT_TUNABLES, SCREEN } from '../core/constants.js';
import { deepFreeze } from '../core/state.js';
import { startRound } from '../core/rules.js';
import { rampTunables } from '../core/ramp.js';
import { parseTunables } from '../core/tunables.js';
import { prepare, update } from '../core/update.js';
import { attachGestures } from '../input/gestures.js';
import { setCanvasFilterSupport } from '../render/sprites/blur.js';
import { drawScene } from '../render/scene.js';
import { drawReveal } from '../render/result/reveal.js';
import { drawPost } from '../render/effects/post.js';
import { setReduceMotion } from '../render/shared/motion-pref.js';
import { drawScreens } from '../render/screens.js';
import { loadUiFonts } from '../render/ui/ui-font.js';
import { createDebugPanel } from '../debug/panel.js';
import { createAudio } from '../audio/index.js';
import { startLoop } from './loop.js';
import { COUNT_SECONDS, countdownShown, holdsGame, tickCountdown } from './countdown.js';

void loadUiFonts(); // UI の字体（読めるまでは sans-serif）
const DEV = new URLSearchParams(location.search).get('dev') !== '0';
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1);
if (params.get('blur') === 'shadow') setCanvasFilterSupport(false); // 確認用：ぼかしを shadowBlur に切り替える

/** 動きを減らす設定（OS の「視差効果を減らす」）か、?motion=reduced のとき、粒状感のちらつき（12fps の切り替え）を止めて 1 枚に固定する */
const reduceMotion =
  params.get('motion') === 'reduced' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
setReduceMotion(reduceMotion); // 顔の組み立てを即完成にする

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
/** 描画の解像度の上限。ぼけと粒状感が主の画面なので 1.5 倍で十分。高密度のスマホで描く画素数を抑える */
const MAX_DPR = 1.5;
const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

/**
 * 390×844 の画面を、縦横比を保って端末の表示域に収める（小さい端末で HUD が切れないように）。
 * CSS の transform で縮めると毎フレームの合成が重くなる（60→46fps を確認）ため、
 * キャンバスの表示の大きさと画素数そのものを合わせ、描画は 390×844 の座標のまま ctx の拡大で行う。
 */
function fitFrame() {
  const s = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / SCREEN.height);
  const w = Math.round(SCREEN.width * s);
  const h = Math.round(SCREEN.height * s);
  const frame = document.getElementById('frame');
  if (frame) Object.assign(frame.style, { width: `${w}px`, height: `${h}px` });
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr); // 操作域（下 1/4）も同じキャンバスに描き、そこでもスワイプを受ける
  ctx.setTransform((dpr * w) / SCREEN.width, 0, 0, (dpr * h) / SCREEN.height, 0, 0);
}
fitFrame();
window.addEventListener('resize', fitFrame);

/** @type {import('../core/types.js').Tunables} */
let tunables = parseTunables(params.get('t'), DEFAULT_TUNABLES); // ?t=crowdCount:10,... で上書き
let state = startRound(seed, tunables);
/** ラウンドが進むほど難しくする（ramp.js）。画面の調整値（tunables）は基準で、毎フレームこのラウンド用の値を使う */
const roundTunables = () => rampTunables(tunables, state.score.round);
/** @type {import('../core/types.js').Action[]} */
let queue = [];
/** 開始前の 3 秒カウントの残り（?count=0 で飛ばす。ラウンドが替わるたびにやり直す） */
const COUNT_ON = params.get('count') !== '0';
let countLeft = COUNT_ON ? COUNT_SECONDS : 0;
let countSeed = state.seed;

attachGestures(
  canvas,
  (a) => queue.push(a),
  () => state,
);
// 音：最初のタップ（キー操作）で鳴り出す（スマホの自動再生の制限）。裏に回ると止める。?sound=0 で鳴らさない
const audio = params.get('sound') === '0' ? null : createAudio();
if (audio) {
  const unlock = () => audio.unlock();
  // iPhone は指を離したときに音の許可が下りるので、押したときと離したときの両方で試す
  for (const type of ['pointerdown', 'pointerup']) canvas.addEventListener(type, unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
}
const panel = document.getElementById('debug');
if (DEV && panel) createDebugPanel(panel, tunables, (t) => (tunables = t));
else document.getElementById('debug-box')?.remove(); // ?dev=0 では空の「調整」の箱を残さない

startLoop({
  step(dt) {
    countLeft = tickCountdown(countLeft, dt);
    if (holdsGame(countLeft)) {
      state = prepare(state, queue); // カウント中も速さと足だけは先に決められる（時間も位相も動かさない）
      queue = [];
      return;
    }
    const actions = queue;
    queue = [];
    state = update(state, actions, dt, roundTunables());
    if (DEV) deepFreeze(state); // 描画側が状態を書き換えたら即エラーにする
    if (state.seed !== countSeed) {
      countSeed = state.seed; // 次のラウンドが始まった
      if (COUNT_ON) countLeft = COUNT_SECONDS;
    }
  },
  render() {
    if (state.phase === 'result')
      drawReveal(ctx, state, roundTunables()); // 結果：終了時の配置から種明かし
    else drawScene(ctx, state, roundTunables());
    drawPost(ctx, reduceMotion ? 0 : state.time);
    drawScreens(ctx, state, roundTunables(), countdownShown(countLeft));
    audio?.update(state, roundTunables());
  },
});

// 自動確認（Playwright）用に読み取り専用で公開
Object.defineProperty(window, '__w1', { get: () => ({ state, tunables }) });
