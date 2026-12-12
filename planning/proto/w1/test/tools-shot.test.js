// 撮影（tools/shot.mjs）と速さの計測（tools/fps.mjs）の引数の読み取りを確かめる。
// 純粋関数だけを調べ、ブラウザは起動しない。
import { describe, expect, it } from 'vitest';
import { parseShotArgs, parseCrop, parseTimes, readOptions } from '../tools/shot.mjs';
import { frameStats, parseSec } from '../tools/fps.mjs';

describe('shot の引数', () => {
  it('--times はカンマ区切りの秒を数にし、小さい順に並べる', () => {
    expect(parseTimes('2,6.5,30')).toEqual([2, 6.5, 30]);
    expect(parseTimes('30,2')).toEqual([2, 30]);
  });

  it('--times が空・数でない・負の値なら止める', () => {
    expect(() => parseTimes('')).toThrow();
    expect(() => parseTimes('2,x')).toThrow();
    expect(() => parseTimes('-1')).toThrow();
  });

  it('--crop は x,y,w,h を論理 px として読む。省略時は undefined', () => {
    expect(parseCrop('10,20,300,400')).toEqual({ x: 10, y: 20, width: 300, height: 400 });
    expect(parseCrop(undefined)).toBeUndefined();
  });

  it('--crop の要素が足りない・幅か高さが 0 以下なら止める', () => {
    expect(() => parseCrop('1,2,3')).toThrow();
    expect(() => parseCrop('1,2,0,4')).toThrow();
  });

  it('--key 値 の組を読み、値のない引数は止める', () => {
    expect(readOptions(['--times', '2', '--out', 'a.png'])).toEqual({ times: '2', out: 'a.png' });
    expect(() => readOptions(['--times'])).toThrow();
    expect(() => readOptions(['times', '2'])).toThrow();
  });

  it('既定値を補い、--sheet 0 で並べるのをやめる', () => {
    const opts = parseShotArgs(['--times', '2,6.5', '--query', 'seed=1&sound=0&dev=0']);
    expect(opts.times).toEqual([2, 6.5]);
    expect(opts.query).toBe('seed=1&sound=0&dev=0');
    expect(opts.dpr).toBe(1);
    expect(opts.sheet).toBe(true);
    expect(opts.crop).toBeUndefined();
    expect(parseShotArgs(['--sheet', '0']).sheet).toBe(false);
  });
});

describe('fps の引数と集計', () => {
  it('--sec は既定 1.5 秒で、上限は 3 秒', () => {
    expect(parseSec(undefined)).toBe(1.5);
    expect(parseSec('2')).toBe(2);
    expect(parseSec('3')).toBe(3);
    expect(parseSec('5')).toBe(3);
  });

  it('--sec が 0 以下や数でない値なら止める', () => {
    expect(() => parseSec('0')).toThrow();
    expect(() => parseSec('abc')).toThrow();
  });

  it('rAF の時刻から fps・p50・p95（ms）を出す', () => {
    // 間隔は 16・17・17 ms。3 間隔で 50 ms の窓なので 60 fps
    expect(frameStats([0, 16, 33, 50])).toEqual({ fps: 60, p50: 17, p95: 17 });
  });
});
