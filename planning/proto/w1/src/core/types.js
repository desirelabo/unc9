// 共通の型（約束事）。このファイルは指揮役だけが変更する（tasks/_protected.json）。
// 座標系：世界座標は X（横、右が正）・z（奥行き、前が正、プレイヤーの目は z=0）。単位はメートル。

/**
 * @typedef {'crowd' | 'culprit'} PersonKind
 * 犯人は見た目を群衆と同じにする。kind は判定にだけ使い、描画では区別しない。
 */

/**
 * @typedef {object} Person
 * @property {number} id
 * @property {PersonKind} kind
 * @property {number} x   横位置 [m]
 * @property {number} z   奥行き [m]
 * @property {number} speed  前進速度 [m/s]（負なら手前へ歩く）
 */

/**
 * @typedef {object} TrailStamp  跡の1押し分（靴底の模様つき）
 * @property {number} x
 * @property {number} z
 * @property {number} bornAt  生成時刻 [s]
 */

/**
 * @typedef {object} Player
 * @property {number} x
 * @property {number} z        プレイヤーの足元の位置（世界座標）
 * @property {number} focus    焦点距離 [m]（目からの距離）
 * @property {number} stepped  跡を踏んだ回数
 * @property {number} targetX  よける操作で向かっている横位置 [m]（x はここへ一定速度で近づく）
 */

/**
 * @typedef {'playing' | 'result'} Phase
 */

/**
 * @typedef {object} Score
 * @property {boolean | null} accused  指名結果（null は未指名）
 * @property {number} wrongAccusations
 */

/**
 * @typedef {object} WorldState  ゲーム全体の状態。更新は core 層だけが行う。
 * @property {number} time     経過時間 [s]
 * @property {number} seed
 * @property {Phase} phase
 * @property {Player} player
 * @property {Person[]} people
 * @property {TrailStamp[]} trail
 * @property {Score} score
 */

/**
 * @typedef {{ type: 'setFocus', focus: number }
 *   | { type: 'nudgeFocus', delta: number }
 *   | { type: 'accuse', personId: number }
 *   | { type: 'sidestep', dir: -1 | 1 }
 *   | { type: 'restart' }} Action
 * 入力層は Action を作るだけ。状態は書き換えない。
 */

/**
 * @typedef {object} Tunables  デバッグ用スライダーで変えられる値
 * @property {number} crowdCount
 * @property {number} culpritSpeed  [m/s]
 * @property {number} trailInterval [s]
 * @property {number} blurStrength  ぼかしの強さ [px/ディオプター]（1/距離 の差が 1 のときのぼかし量。例：焦点 1m で 2m 先は strength/2 px）
 * @property {number} roundSeconds
 * @property {number} culpritSway  犯人が進路の左右に揺れる幅 [m]（大きいほど跡が自分の進路から外れる）
 * @property {number} crowdWidth   群衆が歩く帯の横幅 [m]（狭いほど犯人の近くに人が集まり紛らわしい）
 */

export {};
