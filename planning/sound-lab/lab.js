// 音の試作 2 版目（拾う音と 3 層 BGM・環境音）。Web Audio だけで作る（ライブラリは使わない）。
// 数値の正は planning/sound-proto2-w1.md。AudioContext と OfflineAudioContext のどちらでも動く。
// 乱数はシード付き（mulberry32）。同じ見本は毎回同じ音になる。

export const SAMPLE_RATE = 48000;

/** 音量の係数（render.mjs で測って調整した値。音色・音符・和音は変えない） */
export const LEVEL = Object.freeze({
  key: 0.099, // 鍵盤の音 1 音の基音のピーク（拾う音。ピーク −15dBFS 前後になるよう調整）
  pad: 0.038, // 層 1 のパッド 1 声の音量（層 1 だけ −30 LUFS 前後になるよう調整）
  bass: 0.12, // 層 3 の低音の基音のピーク（低音が主役にならない大きさ。0-200Hz が 3 割を超えないこと）
  ambience: 0.26, // 環境音（ピンクノイズ）の音量
});

// ---------------------------------------------------------------------------
// 音楽の数値（設計 2 節）
// ---------------------------------------------------------------------------

const BPM = 76;
const BEAT = 60 / BPM; // 1 拍 0.7895 秒
const BAR = BEAT * 4; // 1 小節 3.158 秒（4 拍子）
const CYCLE = BAR * 4; // 1 周 12.63 秒（4 小節）
const EIGHTH = BEAT / 2; // 8 分音符 0.395 秒

/** 和音（各 1 小節）。pad は パッドの 4 声、root は低音の根音、use は分散和音と拾う音に使う音（MIDI） */
const CHORDS = Object.freeze([
  { pad: [57, 61, 64, 66], root: 50, use: [69, 73, 76, 78, 81] }, // Dmaj9
  { pad: [57, 61, 62, 66], root: 47, use: [69, 73, 74, 78, 81] }, // Bm9
  { pad: [55, 59, 62, 66], root: 43, use: [67, 71, 74, 78, 79] }, // Gmaj9
  { pad: [57, 62, 64, 69], root: 45, use: [69, 74, 76, 81] }, // Asus2
]);

/** 分散和音：8 分音符の枠 0・2・5・7 番目に、使う音の 1・3・4・2 番目（0 始まり 0・2・3・1） */
const ARP_SLOTS = [0, 2, 5, 7];
const ARP_IDX = [0, 2, 3, 1];

/** 拾う音の下の音の最低（MIDI 72 = 約 523Hz）。これより低いと 500-4k の割合を満たせないため（設計外の決定） */
const PICKUP_LOW_MIN = 72;

/** 鍵盤の音（設計 3.1）：部分音の比・音量比・減衰の時定数 */
const KEY_PARTIALS = Object.freeze([
  { ratio: 1, amp: 1, tau: 0.4 },
  { ratio: 2, amp: 0.25, tau: 0.18 },
  { ratio: 3.98, amp: 0.08, tau: 0.06 },
]);
const KEY_ATTACK = 0.008; // 立ち上がり 8ms（測って 5ms 以上になるよう）
const FADE_OUT = 0.02; // 止める前の 20ms の減衰
const ARP_RATIO = 10 ** (-6 / 20); // 分散和音のピークは拾う音より 6dB 小さい

const PAD_ATTACK = 1.2; // パッドの立ち上がり
const PAD_RELEASE = 1.5; // パッドの離し（前の和音と重なる）
const PAD_LFO_HZ = 0.07; // パッドのフィルタの揺れ
const PAD_LFO_DEPTH = 200; // ±200Hz

const BASS_ATTACK = 0.01; // 低音の立ち上がり 10ms
const BASS_TAU = 0.25; // 低音の時定数
const BRUSH_LEN = 0.03; // ブラシ 30ms
const BRUSH_BP_HZ = 2500;

const AMB_LFO_HZ = 1 / 7; // 環境音の揺れ（7 秒周期）
const AMB_LFO_DEPTH = 0.2589; // ±2dB を線形にした値
const AMB_LOOP_SEC = 12; // 環境音の繰り返しの長さ（継ぎ目は交差フェード）
const AMB_FADE_SEC = 1; // 継ぎ目の交差フェードの長さ

const LOOKAHEAD_TIMER_MS = 2000; // 生で鳴らすときに、周回を組みに来る間隔
const STOP_FADE = 0.3; // stopAll の消す時間

/** 送り（残響へ送る量）。設計 3.2〜3.6 */
const SEND = Object.freeze({ key: 0.15, pad: 0.25, arp: 0.2, bass: 0.08 });

// ---------------------------------------------------------------------------
// 小さな道具
// ---------------------------------------------------------------------------

/** シード付き乱数（mulberry32）。0 以上 1 未満 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** MIDI 番号を周波数（Hz）に */
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** 配列を、乱数で並べ替えた新しい配列にする（Fisher-Yates） */
function shuffled(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 軟クリップ（tanh）。入力 1.0 で出力 0.76 程度 */
function tanhCurve() {
  const n = 4096;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh((i / (n - 1)) * 2 - 1);
  return curve;
}

/**
 * 減衰の包絡。立ち上がり → 時定数で指数減衰 → 終わりの 20ms で 0 へ。終わりの時刻を返す。
 * 終わりは「ピークから −43dB」（5 時定数）の時刻。
 */
function decayEnv(param, peak, t, tau, attack = KEY_ATTACK) {
  const t1 = t + attack;
  const tEnd = t1 + 5 * tau;
  const tFade = tEnd - FADE_OUT;
  const vFade = peak * Math.exp(-(tFade - t1) / tau);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t1);
  param.setTargetAtTime(0, t1, tau);
  param.setValueAtTime(vFade, tFade);
  param.linearRampToValueAtTime(0, tEnd);
  return tEnd;
}

/** 交差フェードで継ぎ目を消した、ピンクノイズの繰り返し用バッファ（片方のチャンネルずつ） */
function pinkNoiseBuffer(ctx, rnd) {
  const sr = ctx.sampleRate;
  const n = Math.round(AMB_LOOP_SEC * sr);
  const f = Math.round(AMB_FADE_SEC * sr);
  const buf = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    // Paul Kellet の簡易ピンクノイズ（3dB/oct）。継ぎ目のため、余分に f 標本作る
    const y = new Float32Array(n + f);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < n + f; i++) {
      const w = rnd() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      y[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    const out = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      if (i < f) {
        const a = ((i / f) * Math.PI) / 2;
        out[i] = y[i] * Math.sin(a) + y[n + i] * Math.cos(a);
      } else {
        out[i] = y[i];
      }
    }
  }
  return buf;
}

/** 残響のインパルス応答：ノイズ × 指数減衰（残響時間 1.2 秒）を一次の低域通過に通したもの（左右は別のノイズ） */
function reverbImpulse(ctx, rnd) {
  const sr = ctx.sampleRate;
  const n = Math.round(1.2 * sr);
  const ir = ctx.createBuffer(2, n, sr);
  const a = 0.25; // 約 2.5kHz より上を弱める
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y += a * (rnd() * 2 - 1 - y);
      d[i] = y * Math.exp((-6.9078 * i) / n); // 1.2 秒で −60dB
    }
  }
  return ir;
}

/** 白色ノイズ（ブラシ用。0.5 秒） */
function whiteNoiseBuffer(ctx, rnd) {
  const n = Math.round(0.5 * ctx.sampleRate);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
  return buf;
}

// ---------------------------------------------------------------------------
// 本体
// ---------------------------------------------------------------------------

/**
 * 経路と音源をつくる。ctx は AudioContext か OfflineAudioContext。
 * @param {BaseAudioContext} ctx
 * @param {{ seed?: number, volume?: number }} [opts]
 */
export function createLab(ctx, opts = {}) {
  const rnd = mulberry32(opts.seed ?? 1);
  const realtime = typeof ctx.startRendering !== 'function'; // OfflineAudioContext には startRendering がある
  const clock0 = ctx.currentTime; // 小節の時計の基準（BGM を始めていないときに使う）

  // --- 経路：各音 →（直接）＋（残響の送り）→ 合流 → 軟クリップ → 音量 → 停止用 → 出力 ---
  const mixIn = ctx.createGain();
  const shaper = ctx.createWaveShaper();
  shaper.curve = tanhCurve();
  shaper.oversample = '4x';
  const outTrim = ctx.createGain();
  outTrim.gain.value = opts.volume ?? 1;
  const stopGain = ctx.createGain();
  mixIn.connect(shaper).connect(outTrim).connect(stopGain).connect(ctx.destination);

  const reverbIn = ctx.createGain();
  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx, rnd);
  reverbIn.connect(reverb).connect(mixIn);

  /** 入口を 1 つ作る。送り量を決め、入口の音量で層の on/off も兼ねる */
  function bus(sendLevel, gain = 1) {
    const input = ctx.createGain();
    input.gain.value = gain;
    const send = ctx.createGain();
    send.gain.value = sendLevel;
    input.connect(mixIn);
    input.connect(send).connect(reverbIn);
    return input;
  }

  const keyBus = bus(SEND.key); // 拾う音
  const layerIn = { 1: bus(SEND.pad, 0), 2: bus(SEND.arp, 0), 3: bus(SEND.bass, 0) }; // 層 1・2・3
  const layerOn = { 1: false, 2: false, 3: false };

  // 層 1：パッドのフィルタ（LFO は startBgm で動かす）
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 1400;
  padFilter.Q.value = 0.5;
  padFilter.connect(layerIn[1]);

  // 層 3：低音の経路（ブラシは通さない）
  const bassLP = ctx.createBiquadFilter();
  bassLP.type = 'lowpass';
  bassLP.frequency.value = 900;
  bassLP.connect(layerIn[3]);

  const noise = whiteNoiseBuffer(ctx, rnd);

  // --- 拾う音の袋：和音ごとに、4 組ずつ引く。同じ組を続けない ---
  const bags = CHORDS.map(() => ({ pool: [], last: null }));

  /** 和音ごとの候補（下の音は 72 以上、上の音は下の音の 1 つか 2 つ上） */
  function pairCandidates(chord) {
    const use = CHORDS[chord].use;
    const out = [];
    for (let i = 0; i < use.length - 1; i++) {
      if (use[i] < PICKUP_LOW_MIN) continue;
      out.push([use[i], use[i + 1]]);
      if (i + 2 < use.length) out.push([use[i], use[i + 2]]);
    }
    return out;
  }

  function drawPair(chord) {
    const bag = bags[chord];
    if (bag.pool.length === 0) {
      const pool = shuffled(pairCandidates(chord), rnd).slice(0, 4);
      // 直前に引いた組を、次の 1 組目にしない
      if (bag.last && pool.length > 1 && pool[0][0] === bag.last[0] && pool[0][1] === bag.last[1]) {
        [pool[0], pool[1]] = [pool[1], pool[0]];
      }
      bag.pool = pool;
    }
    bag.last = bag.pool.shift();
    return bag.last;
  }

  /** 時刻 t にいる小節（0〜3）。BGM を始めていなければ基準の時計で数える */
  function chordAt(t) {
    const base = bgmStart ?? clock0;
    const k = Math.floor((t - base) / BAR + 1e-9);
    return ((k % 4) + 4) % 4;
  }

  // --- 鍵盤の音（拾う音・分散和音で共用） ---
  function keyVoice(dest, freq, peak, t) {
    const f = freq * (1 + (rnd() * 2 - 1) * 0.003); // 高さ ±0.3%
    const amp = peak * (1 + (rnd() * 2 - 1) * 0.15); // 音量 ±15%
    for (const p of KEY_PARTIALS) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * p.ratio;
      const g = ctx.createGain();
      const tEnd = decayEnv(g.gain, amp * p.amp, t, p.tau);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(tEnd + 0.01);
    }
  }

  /** 低音の 1 つ（sine ＋ 2 倍音 0.5 ＋ 3 倍音 0.3） */
  function bassNote(t, freq) {
    const partials = [
      { ratio: 1, amp: 1 },
      { ratio: 2, amp: 0.5 },
      { ratio: 3, amp: 0.3 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * p.ratio;
      const g = ctx.createGain();
      const tEnd = decayEnv(g.gain, LEVEL.bass * p.amp, t, BASS_TAU, BASS_ATTACK);
      osc.connect(g).connect(bassLP);
      osc.start(t);
      osc.stop(tEnd + 0.01);
    }
  }

  /** ブラシ（ノイズを 2500Hz の帯域通過に通した 30ms の音） */
  function brush(t) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = BRUSH_BP_HZ;
    bp.Q.value = 1;
    const g = ctx.createGain();
    const peak = LEVEL.bass / 6;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.linearRampToValueAtTime(0, t + BRUSH_LEN);
    src.connect(bp).connect(g).connect(layerIn[3]);
    const offset = rnd() * (noise.duration - BRUSH_LEN - 0.01);
    src.start(t, offset, BRUSH_LEN);
  }

  // --- 層 1：パッド（小節ごとに次の和音へ） ---
  function schedulePad(chord, tb, tNext) {
    const group = ctx.createGain();
    group.gain.setValueAtTime(0, tb);
    group.gain.linearRampToValueAtTime(1, tb + PAD_ATTACK);
    group.gain.setValueAtTime(1, tNext);
    group.gain.linearRampToValueAtTime(0, tNext + PAD_RELEASE);
    group.connect(padFilter);
    const stopAt = tNext + PAD_RELEASE + 0.05;
    for (const m of CHORDS[chord].pad) {
      // 1 声 = sine と triangle を 1 つずつ（±4 cent ずらす）
      for (const [type, cents] of [
        ['sine', -4],
        ['triangle', 4],
      ]) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = mtof(m) * 2 ** (cents / 1200);
        const g = ctx.createGain();
        g.gain.value = LEVEL.pad / 2;
        osc.connect(g).connect(group);
        osc.start(tb);
        osc.stop(stopAt);
      }
    }
  }

  /** 1 小節ぶんの音（パッド・分散和音・低音・ブラシ）を組む */
  function scheduleBar(chord, tb, tNext) {
    const { use, root } = CHORDS[chord];
    schedulePad(chord, tb, tNext);
    ARP_SLOTS.forEach((slot, i) => {
      const jitter = (rnd() * 2 - 1) * 0.008; // 時刻 ±8ms（小節の頭より前にはしない）
      const t = Math.max(tb, tb + slot * EIGHTH + jitter);
      keyVoice(layerIn[2], mtof(use[ARP_IDX[i]]), LEVEL.key * ARP_RATIO, t);
    });
    bassNote(tb, mtof(root)); // 1 拍目
    brush(tb + BEAT); // 2 拍目
    bassNote(tb + 2 * BEAT, mtof(root)); // 3 拍目
    brush(tb + 3 * BEAT); // 4 拍目
  }

  // --- BGM の時計 ---
  let bgmStart = null; // BGM を始めた時刻（小節の頭）
  let nextCycle = 0; // 次に組む周回
  let timer = null;
  let stopped = false;
  let stopTime = Infinity; // 停止の時刻（決まるまでは無限大）

  /** 1 周（4 小節）ぶんを組む */
  function scheduleCycle(c) {
    const base = bgmStart + c * CYCLE;
    for (let b = 0; b < 4; b++) {
      scheduleBar(b, base + b * BAR, base + (b + 1) * BAR);
    }
  }

  /** tEnd より前の始まりの周回を、必要な分だけ組む（1 周ずつ） */
  function scheduleThrough(tEnd) {
    if (bgmStart === null || stopped) return;
    while (bgmStart + nextCycle * CYCLE < tEnd) {
      scheduleCycle(nextCycle);
      nextCycle++;
    }
  }

  /** 時刻 t 以降の最初の小節の頭（ちょうどの頭なら、その時刻） */
  function barHeadAtOrAfter(t) {
    const base = bgmStart ?? clock0;
    return base + Math.ceil((t - base) / BAR - 1e-6) * BAR;
  }

  /** 拾う音：鍵盤の音を 2 つ（下 → 上）、70ms ずらして */
  function pickup(when) {
    if (stopped) return;
    const [lo, hi] = drawPair(chordAt(when));
    keyVoice(keyBus, mtof(lo), LEVEL.key, when);
    keyVoice(keyBus, mtof(hi), LEVEL.key, when + 0.07);
  }

  /** BGM を when から始める。layers は {1: true, 2: false, 3: false} のような on/off */
  function startBgm(when, layers = {}) {
    if (bgmStart !== null || stopped) return;
    bgmStart = when;
    for (const n of [1, 2, 3]) {
      const on = !!layers[n];
      layerIn[n].gain.setValueAtTime(on ? 1 : 0, when);
      layerOn[n] = on;
    }
    // パッドのフィルタの揺れ（0.07Hz、±200Hz）
    const lfo = ctx.createOscillator();
    lfo.frequency.value = PAD_LFO_HZ;
    const depth = ctx.createGain();
    depth.gain.value = PAD_LFO_DEPTH;
    lfo.connect(depth).connect(padFilter.frequency);
    lfo.start(when);
    scheduleThrough(when + CYCLE);
    if (realtime) {
      timer = setInterval(() => scheduleThrough(ctx.currentTime + CYCLE), LOOKAHEAD_TIMER_MS);
    }
  }

  /** 層 n を、when 以降の最初の小節の頭から 2 秒かけて入れる（on）／消す（off） */
  function setLayer(n, on, when) {
    if (stopped) return;
    const at = barHeadAtOrAfter(when);
    const g = layerIn[n].gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(layerOn[n] ? 1 : 0, at);
    g.linearRampToValueAtTime(on ? 1 : 0, at + 2);
    layerOn[n] = on;
  }

  /** 環境音（ピンクノイズ）：ずっと鳴る。0.5 秒かけて入る。7 秒周期で ±2dB 揺れる */
  function startAmbience(when) {
    if (stopped) return;
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuffer(ctx, rnd);
    src.loop = true; // 継ぎ目は交差フェードで作ってあるので、バッファ全体を繰り返す
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2000;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(1, when + 0.5);
    const level = ctx.createGain();
    level.gain.value = LEVEL.ambience;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = AMB_LFO_HZ;
    const depth = ctx.createGain();
    depth.gain.value = LEVEL.ambience * AMB_LFO_DEPTH;
    lfo.connect(depth).connect(level.gain);
    src.connect(lp).connect(env).connect(level).connect(mixIn);
    src.start(when);
    lfo.start(when);
  }

  /**
   * 全部を 0.3 秒で消して止める。以後は何も鳴らさない。
   * 見本の終わりの停止が先に決まっていても、より早い停止（利用者の「停止」）で置き換える。
   */
  function stopAll(when) {
    if (stopped && stopTime <= when) return;
    stopped = true;
    stopTime = when;
    if (timer !== null) clearInterval(timer);
    timer = null;
    stopGain.gain.cancelScheduledValues(when);
    stopGain.gain.setValueAtTime(1, when);
    stopGain.gain.linearRampToValueAtTime(0, when + STOP_FADE);
    if (realtime) {
      // 消え終わってから経路を外す（生で鳴らすときの後片付け）
      setTimeout(() => {
        try {
          stopGain.disconnect();
        } catch {
          // 既に外れている場合は何もしない
        }
      }, (when - ctx.currentTime + STOP_FADE + 0.1) * 1000);
    }
  }

  /** 全体の音量（0〜1）。生で鳴らすときのスライダー用 */
  function setVolume(v) {
    outTrim.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
  }

  return { pickup, startBgm, setLayer, startAmbience, stopAll, scheduleThrough, setVolume };
}

// ---------------------------------------------------------------------------
// 聞き比べの見本（設計 5）
// ---------------------------------------------------------------------------

const PICKUP_TIMES_PROGRESS = [5, 9, 15, 18, 22, 28, 31, 35];

/**
 * 見本の定義。schedule(lab, t0) で、t0 を基準に予定を組む。
 * page: false は、ページには出さず render.mjs だけで書き出す見本。
 */
export const CLIPS = Object.freeze([
  {
    name: 'pickup',
    label: '拾う音（4 組を 0.8 秒おきに）',
    desc: '鍵盤の音の「ポロン」を 4 回。そのときの小節の和音から音を選ぶ。',
    length: 5,
    page: true,
    schedule(lab, t0 = 0) {
      for (let i = 0; i < 4; i++) lab.pickup(t0 + i * 0.8);
    },
  },
  {
    name: 'bgm-L1',
    label: '層 1 だけ（1 周 12.6 秒）',
    desc: 'パッドだけ。環境音と、ごく小さい持続音。',
    length: CYCLE,
    page: true,
    schedule(lab, t0 = 0) {
      lab.startBgm(t0, { 1: true, 2: false, 3: false });
      lab.scheduleThrough(t0 + CYCLE);
      lab.stopAll(t0 + CYCLE - STOP_FADE);
    },
  },
  {
    name: 'bgm-L12',
    label: '層 1＋2（1 周 12.6 秒）',
    desc: 'パッドに、分散和音が加わる。',
    length: CYCLE,
    page: true,
    schedule(lab, t0 = 0) {
      lab.startBgm(t0, { 1: true, 2: true, 3: false });
      lab.scheduleThrough(t0 + CYCLE);
      lab.stopAll(t0 + CYCLE - STOP_FADE);
    },
  },
  {
    name: 'bgm-L123',
    label: '層 1＋2＋3（1 周 12.6 秒）',
    desc: 'さらに、低音の拍とブラシが加わる。',
    length: CYCLE,
    page: true,
    schedule(lab, t0 = 0) {
      lab.startBgm(t0, { 1: true, 2: true, 3: true });
      lab.scheduleThrough(t0 + CYCLE);
      lab.stopAll(t0 + CYCLE - STOP_FADE);
    },
  },
  {
    name: 'progress',
    label: '通しの見本（38 秒）',
    desc: '環境音はずっと。0 秒で層 1、12.6 秒で層 2、25.3 秒で層 3 が入る。拾う音は 8 回。',
    length: 38,
    page: true,
    schedule(lab, t0 = 0) {
      lab.startAmbience(t0);
      lab.startBgm(t0, { 1: true, 2: false, 3: false });
      lab.setLayer(2, true, t0 + CYCLE);
      lab.setLayer(3, true, t0 + 2 * CYCLE);
      for (const s of PICKUP_TIMES_PROGRESS) lab.pickup(t0 + s);
      lab.scheduleThrough(t0 + 38);
      lab.stopAll(t0 + 38 - STOP_FADE);
    },
  },
  {
    name: 'pickup-one',
    label: '拾う音 1 回（測定用）',
    desc: '拾う音を 1 回だけ。効果音の規範で測る見本。',
    length: 2.5,
    page: false,
    schedule(lab, t0 = 0) {
      lab.pickup(t0);
    },
  },
]);
