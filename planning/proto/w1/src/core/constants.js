// 画面と世界の定数。指揮役だけが変更する。

/** 論理解像度（縦画面スマホ） */
export const SCREEN = Object.freeze({ width: 390, height: 844 });

/** 親指の操作域の上端（画面の下 1/4 は操作域） */
export const THUMB_ZONE_TOP = Math.round(SCREEN.height * 0.75);

/** 透視投影のパラメータ（モック build3.mjs と同じ見え方） */
export const CAMERA = Object.freeze({
  horizonY: 215,
  floorScale: THUMB_ZONE_TOP - 215, // z=1m の床が操作域の上端に来る
  lateralScale: 95,
  near: 0.5, // これより手前は描かない [m]
});

/** ホームの形 [m] */
export const PLATFORM = Object.freeze({ trackEdgeX: -1.9, tactileWidth: 0.35, rightX: 5 });

/** @type {import('./types.js').Tunables} */
export const DEFAULT_TUNABLES = Object.freeze({
  crowdCount: 20,
  culpritSpeed: 1.05,
  trailInterval: 0.5,
  blurStrength: 4.75,
  roundSeconds: 60,
  culpritSway: 1.45,
  crowdWidth: 2.5,
});

/** 群衆が歩く帯の中心 [m]（線路側の点字ブロックと右端の間） */
export const LANE_CENTER_X = 0.3;

/** よける操作：1回で半歩横へ。点字ブロックより線路側には出ない [m, m/s] */
export const SIDESTEP = Object.freeze({ step: 0.5, speed: 2.5, minX: -1.35, maxX: 1.9 });

/** 焦点距離の範囲 [m] */
export const FOCUS = Object.freeze({ min: 0.8, max: 12 });
