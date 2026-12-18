// 画面の灰色の色見本（描画層の共通の色）。床・壁・天井の描画は course-floor.js（曲がるコースに対応）が行う。

export const GRAY = Object.freeze({
  ceil: '#c4c4c4',
  wall: '#b0b0b0',
  floor: '#d6d6d6',
  line: '#bdbdbd',
  edge: '#a6a6a6',
  track: '#3a3a3a', // 線路の溝（暗く。T83）
  crowd: '#8c8c8c',
  crowdLine: '#6a6a6a',
  trail: '#353535',
  sole: '#6e6e6e',
  light: '#e8e8e8',
  black: '#111111',
  white: '#ffffff',
});
