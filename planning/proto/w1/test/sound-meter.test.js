// 音を測る道具（tools/sound-meter-lib.mjs）の性質を確かめる。
// 既知の信号（正弦波・ランプ・指数の減衰）と、手で組み立てた WAV のバイト列で確かめる。
import { describe, expect, it } from 'vitest';
import {
  attackMs,
  bandShares,
  loudness,
  peakDbfs,
  readWav,
  tailFadeMs,
  truePeakDbtp,
} from '../tools/sound-meter-lib.mjs';

const RATE = 48000;

/** 正弦波を作る（振幅・周波数・長さ [s]・初期位相 [rad]） */
function sine(freq, amp, sec, phase = 0) {
  const sr = RATE;
  const n = Math.round(sec * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr + phase);
  return out;
}

describe('peakDbfs（ピークの dBFS）', () => {
  it('振幅 0.5 の 1kHz 正弦波 1 秒は約 −6.02 dBFS', () => {
    expect(peakDbfs(sine(1000, 0.5, 1))).toBeCloseTo(-6.02, 1);
  });
});

describe('loudness（BS.1770 の K 特性と積分ラウドネス）', () => {
  it('振幅 0.5 の 1kHz 正弦波 1 秒の integrated は約 −9.0 LUFS（±0.3）', () => {
    const { integrated } = loudness(sine(1000, 0.5, 1), RATE);
    expect(integrated).toBeGreaterThan(-9.3);
    expect(integrated).toBeLessThan(-8.7);
  });
});

describe('bandShares（帯域の割合）', () => {
  it('12kHz の正弦波は 8k+ の割合が 95% 以上', () => {
    const shares = bandShares(sine(12000, 0.5, 1), RATE);
    expect(shares['8k+']).toBeGreaterThanOrEqual(95);
  });

  it('100Hz の正弦波は 0-200 の割合が 95% 以上', () => {
    const shares = bandShares(sine(100, 0.5, 1), RATE);
    expect(shares['0-200']).toBeGreaterThanOrEqual(95);
  });
});

describe('attackMs（立ち上がり）', () => {
  it('10ms の直線のランプは 10%→90% の 8ms 前後（±2ms）', () => {
    const rampLen = Math.round(0.01 * RATE);
    const x = new Float32Array(Math.round(0.06 * RATE));
    for (let i = 0; i < x.length; i++) x[i] = Math.min(1, i / rampLen);
    expect(attackMs(x, RATE)).toBeGreaterThan(6);
    expect(attackMs(x, RATE)).toBeLessThan(10);
  });
});

describe('tailFadeMs（末尾の終わり方）', () => {
  it('最後が急に切れる音は末尾が 10ms 未満', () => {
    expect(tailFadeMs(sine(1000, 0.5, 0.2), RATE)).toBeLessThan(10);
  });

  it('50ms の指数の減衰で終わる音は 10ms 以上', () => {
    const n = Math.round(0.3 * RATE);
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      x[i] = Math.exp(-t / 0.05) * Math.sin(2 * Math.PI * 1000 * t);
    }
    expect(tailFadeMs(x, RATE)).toBeGreaterThanOrEqual(10);
  });
});

/** 16 bit PCM の WAV のバイト列を組み立てる（テスト用） */
function makeWav16(values, channels, sampleRate) {
  const dataBytes = values.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  values.forEach((v, i) => buf.writeInt16LE(v, 44 + i * 2));
  return buf;
}

describe('readWav（WAV の読み込み）', () => {
  it('16 bit のモノラルは値と標本化周波数が一致する', () => {
    const values = [0, 16384, -16384, 32767, -32768];
    const { samples, sampleRate } = readWav(makeWav16(values, 1, 22050));
    expect(sampleRate).toBe(22050);
    expect(samples.length).toBe(values.length);
    const expected = [0, 0.5, -0.5, 32767 / 32768, -1];
    expected.forEach((v, i) => expect(samples[i]).toBeCloseTo(v, 6));
  });

  it('16 bit のステレオは左右の平均になる', () => {
    // 1 フレーム目は (16384, −16384)、2 フレーム目は (0, 32767)
    const { samples } = readWav(makeWav16([16384, -16384, 0, 32767], 2, 44100));
    expect(samples.length).toBe(2);
    expect(samples[0]).toBeCloseTo(0, 6);
    expect(samples[1]).toBeCloseTo(32767 / 2 / 32768, 6);
  });
});

describe('truePeakDbtp（標本の間のピーク）', () => {
  it('標本の間にピークが来る信号では、真のピークが標本のピークより大きい', () => {
    // fs/4 の正弦波を位相 45° ずらすと、全標本は ±0.707 になり、真のピークは 1 に近い
    const x = sine(RATE / 4, 1, 0.01, Math.PI / 4);
    const tp = truePeakDbtp(x, RATE);
    expect(tp).toBeGreaterThan(peakDbfs(x));
    expect(tp).toBeGreaterThan(peakDbfs(x) + 2);
  });
});
