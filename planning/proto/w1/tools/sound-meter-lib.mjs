// 【T71 担当】音を測る純粋関数の集まり（外部ライブラリは使わない）。
// 入力は Float32Array（−1〜1 の標本）と標本化周波数。状態を持たず、引数も書き換えない。
// 測るのは sound-ergonomics-w1.md 6.1 の項目。ラウドネスは ITU-R BS.1770 の K 特性と二段のゲートで求める。

/**
 * 規範（sound-ergonomics-w1.md 6.1）。min〜max の外は不合格。key は measure() の項目名。
 * @typedef {{ key: string, label: string, min: number, max: number, why: string }} Norm
 */

/** 効果音（SE）の規範 */
export const SE_NORMS = Object.freeze([
  { key: 'peakDbfs', label: 'ピーク', min: -18, max: -12, why: '効果音のピーク。現行は −10〜−20 dBFS' },
  { key: 'truePeakDbtp', label: '真のピーク', min: -Infinity, max: -1, why: '標本の間でも超えない' },
  {
    key: 'band8k_plus',
    label: '8k+ の割合',
    min: -Infinity,
    max: 10,
    why: '8kHz 以上の「シャー」は刺さりやすい',
  },
  { key: 'band500_4k', label: '500-4k の割合', min: 50, max: Infinity, why: '主成分を聞こえやすい帯に置く' },
  {
    key: 'band0_200',
    label: '0-200 の割合',
    min: -Infinity,
    max: 30,
    why: 'スマホで出ない帯に頼らない（3.1・6.2）',
  },
  {
    key: 'attackMs',
    label: '立ち上がり ms',
    min: 5,
    max: 20,
    why: '速すぎるとクリック、遅すぎると遅れて聞こえる',
  },
  {
    key: 'tailFadeMs',
    label: '末尾フェード ms',
    min: 10,
    max: Infinity,
    why: '急に切れるとクリックのように聞こえる',
  },
]);

/** BGM・環境音（WAV）の規範。LUFS は目安（参考）として扱う */
export const WAV_NORMS = Object.freeze([
  { key: 'lufs', label: 'LUFS（目安）', min: -19, max: -17, why: '携帯機の目安 −18 ±1（確かさは中）' },
  { key: 'truePeakDbtp', label: '真のピーク', min: -Infinity, max: -1, why: '標本の間でも超えない' },
]);

/**
 * 測った値が規範の範囲に入るかを、判定した項目だけ返す。
 * @param {readonly Norm[]} norms
 * @param {Record<string, number>} metrics  measure() の戻り値
 * @returns {Record<string, boolean>}
 */
export function judge(norms, metrics) {
  const out = {};
  for (const n of norms) out[n.key] = metrics[n.key] >= n.min && metrics[n.key] <= n.max;
  return out;
}

/** 振幅を dB にする（0 は −∞） */
const toDb = (amp) => (amp > 0 ? 20 * Math.log10(amp) : -Infinity);

/** 標本の最大の絶対値の dBFS */
export function peakDbfs(samples) {
  let m = 0;
  for (let i = 0; i < samples.length; i++) m = Math.max(m, Math.abs(samples[i]));
  return toDb(m);
}

// ---------------------------------------------------------------------------
// 真のピーク（4 倍のオーバーサンプリング・Hann 窓付き sinc 補間）
// ---------------------------------------------------------------------------

const TP_HALF = 8; // 補間の片側の幅（標本数）

/** 窓付き sinc。u は標本からの距離（標本数）。|u| が TP_HALF 以上は 0 */
function windowedSinc(u) {
  if (Math.abs(u) >= TP_HALF) return 0;
  const s = u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u);
  return s * 0.5 * (1 + Math.cos((Math.PI * u) / TP_HALF));
}

/** 標本と標本の間の 3 点（1/4・1/2・3/4）の重み。標本 i−7〜i+8 に掛ける */
const TP_WEIGHTS = [0.25, 0.5, 0.75].map((f) =>
  Array.from({ length: 2 * TP_HALF }, (_, t) => windowedSinc(f - (t - TP_HALF + 1))),
);

/** from から始まる標本と重みの内積 */
const dot = (x, from, w) => w.reduce((s, c, t) => s + x[from + t] * c, 0);

/**
 * 真のピーク（標本の間を含む）の dBTP。両端の数標本は補間の窓が足りないので、標本そのものだけ見る。
 * 標本化周波数は 4 倍の比に関係しないため、引数は受け取るだけで使わない。
 * @param {ArrayLike<number>} samples
 * @param {number} _sampleRate
 * @returns {number}
 */
export function truePeakDbtp(samples, _sampleRate) {
  let m = 0;
  for (let i = 0; i < samples.length; i++) m = Math.max(m, Math.abs(samples[i]));
  for (let i = TP_HALF - 1; i + TP_HALF < samples.length; i++) {
    for (const w of TP_WEIGHTS) m = Math.max(m, Math.abs(dot(samples, i - TP_HALF + 1, w)));
  }
  return toDb(m);
}

// ---------------------------------------------------------------------------
// ラウドネス（ITU-R BS.1770-4）
// ---------------------------------------------------------------------------

// 48kHz の係数（BS.1770-4 の表の値）。stage1 は高域の持ち上げ、stage2 は低域の削り
const K_48K = Object.freeze({
  stage1: Object.freeze({
    b: [1.53512485958697, -2.69169618940638, 1.19839281085285],
    a: [1, -1.69065929318241, 0.73248077421585],
  }),
  stage2: Object.freeze({ b: [1, -2, 1], a: [1, -1.99004745483398, 0.99007225036621] }),
});

/** 他の標本化周波数の K 特性（BS.1770 のアナログの原型を双一次変換する） */
function kCoefsFor(fs) {
  const K1 = Math.tan((Math.PI * 1681.974450955533) / fs);
  const Q1 = 0.7071752369554196;
  const Vh = 10 ** (3.999843853973347 / 20);
  const Vb = Vh ** 0.4996667741545416;
  const a0 = 1 + K1 / Q1 + K1 * K1;
  const stage1 = {
    b: [
      (Vh + (Vb * K1) / Q1 + K1 * K1) / a0,
      (2 * (K1 * K1 - Vh)) / a0,
      (Vh - (Vb * K1) / Q1 + K1 * K1) / a0,
    ],
    a: [1, (2 * (K1 * K1 - 1)) / a0, (1 - K1 / Q1 + K1 * K1) / a0],
  };
  const K2 = Math.tan((Math.PI * 38.13547087602444) / fs);
  const Q2 = 0.5003270373238773;
  const b2 = 1 + K2 / Q2 + K2 * K2;
  const stage2 = { b: [1, -2, 1], a: [1, (2 * (K2 * K2 - 1)) / b2, (1 - K2 / Q2 + K2 * K2) / b2] };
  return { stage1, stage2 };
}

/** 二次のフィルタ（直接形 I）。a[0] は 1 として扱う */
function biquad(x, c) {
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const cur = c.b[0] * x[i] + c.b[1] * x1 + c.b[2] * x2 - c.a[1] * y1 - c.a[2] * y2;
    y[i] = cur;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = cur;
  }
  return y;
}

/** 平均二乗（モノラル）を LUFS にする（0 は −∞） */
const msToLufs = (ms) => (ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity);

/** 400ms の窓（100ms ごとにずらす）の平均二乗 */
function blockMeanSquares(y, blockLen, hop) {
  const sum = new Float64Array(y.length + 1);
  for (let i = 0; i < y.length; i++) sum[i + 1] = sum[i] + y[i] * y[i];
  const out = [];
  for (let s = 0; s + blockLen <= y.length; s += hop) out.push((sum[s + blockLen] - sum[s]) / blockLen);
  return out;
}

/** 絶対 −70 LUFS、相対 −10 LU の二段のゲートを通した積分ラウドネス */
function gatedIntegrated(ms) {
  const abs = ms.filter((m) => msToLufs(m) > -70);
  if (abs.length === 0) return -Infinity;
  const rel = msToLufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const kept = abs.filter((m) => msToLufs(m) > rel);
  return kept.length === 0 ? -Infinity : msToLufs(kept.reduce((a, b) => a + b, 0) / kept.length);
}

/**
 * ラウドネス（LUFS）。400ms 未満の音は無音を足して 400ms にして測る。
 * @param {ArrayLike<number>} samples
 * @param {number} sampleRate
 * @returns {{ momentaryMax: number, integrated: number }}
 */
export function loudness(samples, sampleRate) {
  const blockLen = Math.round(0.4 * sampleRate);
  const padded = new Float32Array(Math.max(samples.length, blockLen));
  padded.set(samples);
  const c = sampleRate === 48000 ? K_48K : kCoefsFor(sampleRate);
  const y = biquad(biquad(padded, c.stage1), c.stage2);
  const ms = blockMeanSquares(y, blockLen, Math.round(0.1 * sampleRate));
  const momentaryMax = ms.length === 0 ? -Infinity : Math.max(...ms.map(msToLufs));
  return { momentaryMax, integrated: gatedIntegrated(ms) };
}

// ---------------------------------------------------------------------------
// 帯域の割合（FFT の電力。窓は掛けない＝全エネルギーに対する割合）
// ---------------------------------------------------------------------------

const BANDS = Object.freeze([
  { label: '0-200', lo: 0, hi: 200 },
  { label: '200-500', lo: 200, hi: 500 },
  { label: '500-4k', lo: 500, hi: 4000 },
  { label: '4k-8k', lo: 4000, hi: 8000 },
  { label: '8k+', lo: 8000, hi: Infinity },
]);

/** 基数 2 の FFT（その場で計算）。長さは 2 のべき乗 */
function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const ang = (-2 * Math.PI * k) / len;
        const wr = Math.cos(ang);
        const wi = Math.sin(ang);
        const a = i + k;
        const b = a + half;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/**
 * 5 つの帯の電力の割合 [%]。2 のべき乗へ無音で延ばして FFT する。
 * @param {ArrayLike<number>} samples
 * @param {number} sampleRate
 * @returns {Record<string, number>}  キーは '0-200' など
 */
export function bandShares(samples, sampleRate) {
  let n = 1;
  while (n < samples.length) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(samples);
  fftInPlace(re, im);
  const power = BANDS.map(() => 0);
  for (let k = 0; k <= n / 2; k++) {
    const f = (k * sampleRate) / n;
    const band = BANDS.findIndex((b) => f >= b.lo && f < b.hi);
    if (band >= 0) power[band] += re[k] * re[k] + im[k] * im[k];
  }
  const total = power.reduce((a, b) => a + b, 0);
  const out = {};
  BANDS.forEach((b, i) => {
    out[b.label] = total > 0 ? (100 * power[i]) / total : 0;
  });
  return out;
}

// ---------------------------------------------------------------------------
// 包絡・立ち上がり・末尾
// ---------------------------------------------------------------------------

/** 包絡：絶対値の 5ms 窓の最大（現在の標本を含む直前の 5ms） */
function envelope(samples, sampleRate) {
  const w = Math.max(1, Math.round(0.005 * sampleRate));
  const env = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    let m = 0;
    for (let j = Math.max(0, i - w + 1); j <= i; j++) m = Math.max(m, Math.abs(samples[j]));
    env[i] = m;
  }
  return env;
}

const maxOf = (arr) => arr.reduce((m, v) => (v > m ? v : m), 0); // 配列の最大（大きな配列でスプレッドは使わない）
/** 立ち上がり：包絡がピークの 10% から 90% に達するまでの時間 [ms] */
export function attackMs(samples, sampleRate) {
  const env = envelope(samples, sampleRate);
  const peak = maxOf(env);
  if (peak <= 0) return 0;
  const t10 = env.findIndex((v) => v >= 0.1 * peak);
  const t90 = env.findIndex((v) => v >= 0.9 * peak);
  return ((t90 - t10) * 1000) / sampleRate;
}

/**
 * 末尾：包絡がピークの −40dB を最後に超えた点から終わりまでの長さ [ms]。急に切れると 0 に近い。
 * @param {ArrayLike<number>} samples
 * @param {number} sampleRate
 * @returns {number}
 */
export function tailFadeMs(samples, sampleRate) {
  const env = envelope(samples, sampleRate);
  const thr = maxOf(env) * 10 ** (-40 / 20);
  let last = env.length - 1;
  while (last >= 0 && env[last] <= thr) last--;
  if (last < 0) return 0;
  return ((env.length - 1 - last) * 1000) / sampleRate;
}

/**
 * 1 つの音の全項目を測る。キーは規範の key と同じ（帯域は band0_200 のように書く）。
 * @param {ArrayLike<number>} samples
 * @param {number} sampleRate
 * @returns {Record<string, number>}
 */
export function measure(samples, sampleRate) {
  const ld = loudness(samples, sampleRate);
  const b = bandShares(samples, sampleRate);
  return {
    durationMs: (samples.length * 1000) / sampleRate,
    peakDbfs: peakDbfs(samples),
    truePeakDbtp: truePeakDbtp(samples, sampleRate),
    lufs: ld.integrated,
    momentaryMaxLufs: ld.momentaryMax,
    band0_200: b['0-200'],
    band200_500: b['200-500'],
    band500_4k: b['500-4k'],
    band4k_8k: b['4k-8k'],
    band8k_plus: b['8k+'],
    attackMs: attackMs(samples, sampleRate),
    tailFadeMs: tailFadeMs(samples, sampleRate),
  };
}

// ---------------------------------------------------------------------------
// WAV の読み込み（16 bit PCM・32 bit float。モノラル・ステレオ。ステレオは平均）
// ---------------------------------------------------------------------------

/** 標本 1 つを読む */
function readSample(view, off, fmt, bits) {
  if (fmt === 3 && bits === 32) return view.getFloat32(off, true);
  if (fmt === 1 && bits === 16) return view.getInt16(off, true) / 32768;
  throw new Error(
    `対応していない WAV です（形式 ${fmt}・${bits} bit）。16 bit PCM か 32 bit float を使ってください`,
  );
}

/** fmt チャンクを読む（WAVE_FORMAT_EXTENSIBLE は中身の形式を見る） */
function readFmt(view, p) {
  let fmt = view.getUint16(p, true);
  if (fmt === 0xfffe) fmt = view.getUint16(p + 24, true);
  return {
    fmt,
    channels: view.getUint16(p + 2, true),
    sampleRate: view.getUint32(p + 4, true),
    bits: view.getUint16(p + 14, true),
  };
}

/**
 * WAV を読む。
 * @param {Uint8Array | Buffer} buffer  ファイルの中身
 * @returns {{ samples: Float32Array, sampleRate: number }}
 */
export function readWav(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const tag = (off) => String.fromCharCode(...new Uint8Array(buffer.buffer, buffer.byteOffset + off, 4));
  if (buffer.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('WAV ではありません');
  let fmt = null;
  let p = 12;
  while (p + 8 <= buffer.byteLength) {
    const id = tag(p);
    const size = view.getUint32(p + 4, true);
    if (id === 'fmt ') fmt = readFmt(view, p + 8);
    if (id === 'data') {
      if (!fmt) throw new Error('WAV の fmt がありません');
      return decodeData(view, p + 8, Math.min(size, buffer.byteLength - p - 8), fmt);
    }
    p += 8 + size + (size & 1);
  }
  throw new Error('WAV の data がありません');
}

/** data チャンクをモノラルの Float32Array にする（チャンネルは平均） */
function decodeData(view, start, size, f) {
  const bytes = f.bits / 8;
  const frameBytes = bytes * f.channels;
  const out = new Float32Array(Math.floor(size / frameBytes));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let c = 0; c < f.channels; c++)
      sum += readSample(view, start + i * frameBytes + c * bytes, f.fmt, f.bits);
    out[i] = sum / f.channels;
  }
  return { samples: out, sampleRate: f.sampleRate };
}
