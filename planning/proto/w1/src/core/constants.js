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
  crowdCount: 10,
  culpritSpeed: 1.1,
  trailInterval: 0.25,
  blurStrength: 2.5,
  roundSeconds: 60,
});

/** 焦点距離の範囲 [m] */
export const FOCUS = Object.freeze({ min: 0.8, max: 12 });
