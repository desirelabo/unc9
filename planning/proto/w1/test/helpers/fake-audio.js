// 試験用の偽の AudioContext。生成したノードを nodes に、接続の向きを各ノードの edges に記録する。
import { vi } from 'vitest';

export function fakeAudioContext(sampleRate) {
  const nodes = [];
  const param = () => ({
    value: 0,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = (kind, extra = {}) => {
    const n = { kind, edges: [], disconnect: vi.fn(), gain: param(), frequency: param(), ...extra };
    n.connect = vi.fn((to) => {
      n.edges.push(to);
      return to;
    });
    nodes.push(n);
    return n;
  };
  return {
    sampleRate,
    currentTime: 0,
    nodes,
    // 出力先は AudioContext が用意するもので、こちらが作るノードではないので記録しない
    destination: { kind: 'destination', edges: [] },
    suspend: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve()),
    createGain: () => node('gain'),
    createBiquadFilter: () => node('biquad', { Q: param() }),
    createConvolver: () => node('convolver'),
    createDynamicsCompressor: () => node('compressor'),
    createWaveShaper: () => node('shaper', { curve: null, oversample: 'none' }),
    createOscillator: () => node('osc', { type: 'sine', start: vi.fn(), stop: vi.fn() }),
    createBufferSource: () => node('source', { start: vi.fn(), loop: false, buffer: null }),
    createBuffer: (channels, length, rate) => {
      const data = new Float32Array(length);
      return { channels, length, rate, getChannelData: () => data };
    },
  };
}
