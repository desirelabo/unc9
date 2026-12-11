// 画面と世界の定数。指揮役だけが変更する。

/** 論理解像度（縦画面スマホ） */
export const SCREEN = Object.freeze({ width: 390, height: 844 });

/** 親指の操作域の上端（画面の下 1/4 は操作域） */
export const THUMB_ZONE_TOP = Math.round(SCREEN.height * 0.75);

/** 透視投影のパラメータ（モック build3.mjs と同じ見え方） */
const HORIZON_Y = 185; // 地平線（天井と床の境）の高さ [px]。上げるほど床が広く見える

export const CAMERA = Object.freeze({
  horizonY: HORIZON_Y,
  floorScale: THUMB_ZONE_TOP - HORIZON_Y, // z=1m の床が操作域の上端に来る
  lateralScale: 95,
  near: 0.5, // これより手前は描かない [m]
});

/** ホームの形 [m] */
export const PLATFORM = Object.freeze({ trackEdgeX: -1.9, tactileWidth: 0.35, rightX: 5 });

/** @type {import('./types.js').Tunables} */
export const DEFAULT_TUNABLES = Object.freeze({
  crowdCount: 19,
  trailInterval: 1.15,
  blurStrength: 5,
  roundSeconds: 60,
  stepLimit: 4,
  culpritSway: 1.45,
  crowdWidth: 2.6,
  clueSeconds: 15,
  curviness: 1,
  crowdWander: 0.5,
});

/** 群衆が歩く帯の中心 [m]（線路側の点字ブロックと右端の間） */
export const LANE_CENTER_X = 0.3;

/** よける操作：矢印キー1回で半歩（step）横へ。横へ動く速さ speed は、指の追従に遅れない速さ。点字ブロックより線路側には出ない [m, m/s] */
export const SIDESTEP = Object.freeze({ step: 0.5, speed: 8, minX: -1.35, maxX: 1.9 });

/** 人の胴体の画面上の大きさ（dz = 1m のときの px。実際は scale 倍）。描画・当たり判定・隠れ判定で共通。
 * 幅 84px は世界で約 0.9m（横の縮尺 95px/m）。モックの 120px（1.26m）だと手前の人が奥をすべて隠すため細くした */
export const PERSON_BODY = Object.freeze({ halfWidth: 42, height: 330 });

/** 人同士が保つ間隔 [m]（横・奥行き）。これより近いと横へよけ、よけきれなければ後ろの人が詰まる */
export const CROWD_GAP = Object.freeze({ x: 1.1, z: 0.9 });

/** 制限時間の終わりに犯人とぶつかる距離 [m]（犯人はこの距離まで少しずつ近づいてくる） */
export const CATCH_GAP = 0.6;

/** 焦点距離の範囲 [m] */
export const FOCUS = Object.freeze({ min: 0.8, max: 12 });

/** 見抜き：犯人が目からこの距離以内 [m] で、焦点とのずれ |1/犯人の距離 − 1/焦点| がこの値以下 [ディオプター] のあいだ player.clue が増える。
 * ぼけの強さ（blurStrength）に左右されないよう、ぼけ量ではなくディオプターで判定する */
export const CLUE = Object.freeze({ range: 5, maxDiopter: 0.06 });

/** 既定のコース（まっすぐなホーム）。どこまでも直線が続く
 * @type {import('./types.js').Course} */
export const STRAIGHT_COURSE = Object.freeze({
  segments: /** @type {import('./types.js').CourseSegment[]} */ ([]),
});

/** 連絡通路（両側が壁）の壁の位置 [m]（中心線からの横ずれ）。よける範囲 SIDESTEP と群衆の帯がこの内側に収まる幅 */
export const CORRIDOR = Object.freeze({ leftX: -1.7, rightX: 2.3 });

/** 壁の高さの画面上の大きさ（dz = 1m のときの px。実際は scale 倍）。人の背丈 PERSON_BODY.height の約 1.6 倍 */
export const WALL_HEIGHT_PX = 540;

/** 床の茶色い物体の種類（順番は mimicKindOf の割り当てに使う） */
export const ITEM_KINDS = /** @type {readonly import('./types.js').ItemKind[]} */ (
  Object.freeze(['gem', 'choco', 'curry', 'acorn'])
);

/** 本物を拾ったときの点数 */
export const ITEM_POINTS = Object.freeze({ gem: 30, choco: 15, curry: 20, acorn: 10 });

/** 本物の物体の置き方：1 秒あたりの個数（ラウンドの始めの値。残り時間に比例して減らすので 60 秒で約 15 個）と、プレイヤーの前方に置く距離 [m] */
export const REAL_ITEM = Object.freeze({ perSecond: 0.5, aheadMin: 8, aheadMax: 12 });

/** ウンコを踏んだときの減速：速さ [m/s]・続く時間 [s]・元の速さに戻るまでの時間 [s] */
export const SLOW = Object.freeze({ speed: 0.6, seconds: 2.5, recover: 1.5 });
