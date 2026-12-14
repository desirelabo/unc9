// 画面と世界の定数。指揮役だけが変更する。

/** 論理解像度（縦画面スマホ） */
export const SCREEN = Object.freeze({ width: 390, height: 844 });

/** 親指の操作域の上端（画面の下 1/4 は操作域） */
export const THUMB_ZONE_TOP = Math.round(SCREEN.height * 0.75);

/** 透視投影のパラメータ（モック build3.mjs と同じ見え方） */
const HORIZON_Y = 300; // 地平線（天井と床の境）の高さ [px]。目の高さ 1.6m の床が、足の点（1.25m）で y≈543 に来る位置

export const CAMERA = Object.freeze({
  horizonY: HORIZON_Y,
  // 正しい透視：横の縮尺 f = 190 px（人や壁の高さの縮尺と同じ）、床の縦は f × 目の高さ 1.6m = 304（以前は横 95・床 448 で、横が半分に潰れ床の縦が伸びていた）
  floorScale: 304,
  lateralScale: 190,
  near: 0.5, // これより手前は描かない [m]
});

/** ホームの形 [m] */
export const PLATFORM = Object.freeze({ trackEdgeX: -2.7, tactileWidth: 0.35, rightX: 5 });

/** @type {import('./types.js').Tunables} */
export const DEFAULT_TUNABLES = Object.freeze({
  crowdCount: 17,
  itemGoal: 3,
  printStride: 1.3,
  blurStrength: 5,
  roundSeconds: 60,
  designateSeconds: 15,
  stepLimit: 5,
  culpritSway: 1.45,
  crowdWidth: 2.6,
  clueSeconds: 24,
  curviness: 1,
  crowdWander: 0.5,
  bodyChaos: 0.7,
  peopleFps: 12,
  itemSpin: 5,
  crowdNear: 0.35,
  crossRate: 0,
});

/** 群衆が歩く帯の中心 [m]（線路側の点字ブロックと右端の間） */
export const LANE_CENTER_X = 0.3;

/**
 * 横の動き。点字ブロックより線路側には出ない（minX〜maxX [m]）。
 * - speed：横の速さの上限 [m/s]。accel：加速・減速の上限 [m/s²]（立ち上がりと止まり際を滑らかにする）
 * - follow：目標 targetX までの距離 1m あたりに出したい速さ [1/s]（大きいほど指にぴったりついてくる）
 * - keySpeed：キーを押している間に targetX が動く速さ [m/s]
 * - step：模擬プレイヤーの sidestep 1 回の量と、横移動の音の間隔 [m]
 */
/**
 * 足（踏む判定の点）の位置。目（カメラ）は動かさず、足だけが目の前 ahead m（＋前後のずれ）に立つ。
 * range：前後に動ける幅 [m]（基準から ±range）。speed：前後に動く速さの上限 [m/s]（指を離すと基準へこの速さで戻る）
 */
export const FOOT = Object.freeze({ ahead: 1.25, range: 0.25, speed: 0.6 });

/**
 * 踏む判定の形：2 つの靴の足裏を合わせた矩形（足の点 footDepth を中心に、奥行き ±depthHalf・横 ±halfWidth [m]）。
 * 判定の奥の縁が靴のつま先と一致するように、靴の絵も同じ寸法で描く（planning/foot-feel-w1.md 案2）。
 * shoeWidth は靴 1 つの幅、shoeGap は左右の靴の中心の間隔の半分 [m]。
 */
export const FOOTPRINT = Object.freeze({ halfWidth: 0.3, depthHalf: 0.135, shoeWidth: 0.28, shoeGap: 0.16 });

export const SIDESTEP = Object.freeze({
  step: 0.5,
  speed: 8,
  accel: 60,
  follow: 14,
  keySpeed: 3,
  minX: -2.15,
  maxX: 2.75,
});

/** 人の胴体の画面上の大きさ（dz = 1m のときの px。実際は scale 倍）。描画・当たり判定・隠れ判定で共通。
 * 幅 84px は世界で約 0.9m（横の縮尺 95px/m）。モックの 120px（1.26m）だと手前の人が奥をすべて隠すため細くした */
export const PERSON_BODY = Object.freeze({ halfWidth: 42, height: 330 });

/** 人同士が保つ間隔 [m]（横・奥行き）。これより近いと横へよけ、よけきれなければ後ろの人が詰まる */
export const CROWD_GAP = Object.freeze({ x: 1.1, z: 0.9 });

/** 制限時間の終わりに犯人とぶつかる距離 [m]（犯人はこの距離まで少しずつ近づいてくる）。
 * 足元の判定（FOOT.ahead 1.25 + range 0.25 = 最大 1.5m ＋ FOOTPRINT.depthHalf）より外にして、犯人が靴より手前に入り込まないようにする */
export const CATCH_GAP = 1.8;

/** 焦点距離の範囲 [m]。ringPxPerEfold：操作域（下 1/4）の縦ドラッグで焦点距離が e 倍になる移動量 [px]。
 * 約 60px で e 倍にすると、全範囲 0.8〜12m が操作域の目盛り（約 163px）とちょうど同じ長さになり、▶ が指と同じだけ動く。ホイール・↑↓キーは従来どおり gestures.js の 140px */
export const FOCUS = Object.freeze({ min: 0.8, max: 12 });

/** 速さレバー（旧ピントのリング）。min は下げられる速さの下限（基準速さに対する倍率）。0.1 ならほぼ止まる（0.3 だと抜き返しを待つ時間が 25 秒を超えることがあった）。fullPx は下端〜上端を指でなぞる距離 [px]（HUD のリングの長さ） */
export const BRAKE = Object.freeze({ min: 0.1, fullPx: 152 });

/** 見抜き：犯人が目からこの距離以内 [m] で、焦点とのずれ |1/犯人の距離 − 1/焦点| がこの値以下 [ディオプター] のあいだ player.clue が増える。
 * ぼけの強さ（blurStrength）に左右されないよう、ぼけ量ではなくディオプターで判定する */
export const CLUE = Object.freeze({ range: 5, maxDiopter: 0.06 });

/** 既定のコース（まっすぐなホーム）。どこまでも直線が続く
 * @type {import('./types.js').Course} */
export const STRAIGHT_COURSE = Object.freeze({
  segments: /** @type {import('./types.js').CourseSegment[]} */ ([]),
});

/** 連絡通路（両側が壁）の壁の位置 [m]（中心線からの横ずれ）。よける範囲 SIDESTEP と群衆の帯がこの内側に収まる幅。
 * 幅 6m（初めの 4m を中心 0.3m のまま 1.5 倍にした。狭く窮屈との指摘による） */
export const CORRIDOR = Object.freeze({ leftX: -2.7, rightX: 3.3 });

/** 壁の高さの画面上の大きさ（dz = 1m のときの px。実際は scale 倍）。人の背丈 PERSON_BODY.height の約 1.6 倍 */
export const WALL_HEIGHT_PX = 540;

/** 床の茶色い物体の種類（順番は mimicKindOf の割り当てに使う） */
export const ITEM_KINDS = /** @type {readonly import('./types.js').ItemKind[]} */ (
  Object.freeze(['gem', 'choco', 'curry', 'acorn'])
);

/** 本物を拾ったときの点数 */
export const ITEM_POINTS = Object.freeze({ gem: 30, choco: 15, curry: 20, acorn: 10 });

/** 本物の物体の置き方：1 秒あたりの個数（ラウンドの始めの値。残り時間に比例して減らすので 90 秒で約 15 個）と、プレイヤーの前方に置く距離 [m] */
export const REAL_ITEM = Object.freeze({ perSecond: 0.34, aheadMin: 8, aheadMax: 12 });

/** ウンコを踏んだときの減速：速さ [m/s]・続く時間 [s]・元の速さに戻るまでの時間 [s] */
export const SLOW = Object.freeze({ speed: 0.6, seconds: 2.5, recover: 1.5 });

/**
 * 本物を itemGoal 個（調整値）拾ったあと、そのラウンドの残りは歩く速さを factor 倍にする（ライブウンコ５の新ルール）。
 * 犯人の速さは基準の速さ（PLAYER_SPEED）のまま。速くなったプレイヤーが犯人に追いつける。
 */
export const BOOST = Object.freeze({ factor: 1.5 });
