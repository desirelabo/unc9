// 【AG-7 担当】sfx-measure.mjs がブラウザの中で動かす関数。ページ内（OfflineAudioContext のある所）で 1 つの音を描く。
// 注意：この関数は文字にしてページへ送るため、外側の変数を使わない（import は動的 import だけ）。

/**
 * 1 つの音を本物の経路（music.js の sfxIn・reverbIn → 軟クリップ → 全体音量）で描き、左右平均のモノで返す。
 * @param {{ cue: object | null, pickup: boolean, rate: number, seconds: number, seed: number, at: number, masterGain: number }} a
 * @returns {Promise<number[]>}
 */
export async function renderInPage(a) {
  const { createMusic } = await import('/src/audio/music.js');
  const { createSfx } = await import('/src/audio/sfx.js');
  const { softClipCurve } = await import('/src/audio/music-voices.js');
  const ctx = new globalThis.OfflineAudioContext(2, Math.round(a.rate * a.seconds), a.rate);
  // engine.js と同じ出口：軟クリップ（4 倍オーバーサンプル）→ 全体音量 → 出力
  const master = ctx.createGain();
  master.gain.value = a.masterGain;
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  clip.oversample = '4x';
  clip.connect(master);
  master.connect(ctx.destination);
  const music = createMusic(ctx, clip, { seed: a.seed });
  if (a.pickup) music.pickup(a.at);
  else createSfx(ctx, music, { seed: a.seed }).play(a.cue, a.at);
  const buf = await ctx.startRendering();
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  return Array.from(l, (v, i) => (v + r[i]) / 2);
}
