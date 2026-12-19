// 共通の型（約束事）。このファイルは指揮役だけが変更する（tasks/_protected.json）。
// 座標系：x（中心線からの横ずれ、右が正）・z（中心線に沿った弧長 s、前が正）。単位はメートル。
// コースが曲がっていても判定・状態はこの (z=s, x) で持ち、画面へは core/course.js の toCamera で変換して描く。
// 直線コースでは s はそのまま奥行きになる。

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
 * @typedef {Person & { vx: number, side: -1 | 1 }} Walker  横断歩行者。speed は前進速度（Person と同じ）、vx は横の速さ [m/s]、side は出てきた壁（-1 左、1 右）。kind は常に 'crowd'
 */

/**
 * @typedef {'gem' | 'choco' | 'curry' | 'acorn'} ItemKind
 * 床に落ちている茶色い物体の種類（宝石・チョコレート・カレーライス・どんぐり）
 */

/**
 * @typedef {object} TrailStamp  床に落ちている物 1 つ。犯人が残すウンコ（擬態物）と、本物の物体がある
 * @property {number} x
 * @property {number} z
 * @property {number} bornAt  生成時刻 [s]
 * @property {ItemKind} [kind]  見た目の種類（省略時は mimicKindOf(seed)＝そのラウンドの擬態の種類）
 * @property {boolean} [fake]   true＝ウンコの擬態（踏むと減速と失敗）、false＝本物（拾うと点数）。省略時は true
 * @property {'poop' | 'smear'} [form]  犯人の跡の形。'poop'＝ウンコそのもの、'smear'＝だれかに踏まれて潰れたウンコ（どちらも踏んだらアウトで判定は同じ。見た目だけが違う。省略時は 'poop'）
 * @property {-1 | 1} [side]  'smear' の潰れ方の向き（-1＝左へ、1＝右へ引きずる）
 */

/**
 * @typedef {object} PrintMark  自分の足跡 1 つ（床に残る。描画は render/player/player-prints-view.js）
 * @property {number} x
 * @property {number} z
 * @property {-1 | 1} side  足の左右（sole）、または飛沫・引きずりの向き（splat）
 * @property {number} bornAt  残した時刻 [s]
 * @property {'splat' | 'sole'} form  'splat'＝ウンコを踏みつぶした跡（飛沫つき）、'sole'＝そのあと数歩残る靴底の跡
 * @property {number} level  濃さの段（1＝はっきり。sole は歩くたびに薄れる）
 */

/**
 * @typedef {object} Player
 * @property {number} x
 * @property {number} z        プレイヤーの足元の位置（世界座標）
 * @property {number} focus    焦点距離 [m]（目からの距離）。プレイヤーは操作せず、sim が近い人に自動で合わせる
 * @property {number} speedLevel 速さレバー（BRAKE.min〜1）。下げるほどゆっくり歩く
 * @property {number} stepped  跡を踏んだ回数
 * @property {number} targetX  横に向かっている位置 [m]。指のドラッグ（moveTo）が決め、キーを押している間（steer）は動き続ける
 * @property {number} vx       横の速さ [m/s]（右が正）。x は targetX へ、加速と減速をつけて滑らかに近づく
 * @property {-1 | 0 | 1} steer  横のキーを押している向き（0＝押していない）
 * @property {number} footOffset 足の前後のずれ [m]（前が正、±FOOT.range）。踏む判定の点は目の前 FOOT.ahead + footOffset（foot.js の footDepth）
 * @property {number} footTarget 足が向かっている前後のずれ [m]。footOffset はここへ FOOT.speed で近づく
 * @property {number} slowUntil  ウンコを踏んだ減速が終わる時刻 [s]（time がこれ未満の間は減速。0＝減速なし）
 * @property {number} pickedAt    最後に本物を拾った時刻 [s]（-1＝まだ）。手応えの表示に使う
 * @property {number} pickedPoints 最後に拾った本物の点数
 * @property {number} pick       指名した人の id（-1＝まだ）。指名モード（残り designateSeconds 秒）のあいだだけ変えられる
 * @property {boolean} locked    指名を確定したか（確定したら、取り消し猶予 CANCEL_SECONDS 秒のあいだだけ取り消せる）
 * @property {number} lockedAt   確定した時刻 [s]（-1＝未確定）。取り消し猶予の計算に使う
 * @property {number} steppedAt   最後にウンコを踏んだ時刻 [s]（-1＝まだ）
 * @property {{ at: number, sx: number, sy: number, why: 'hidden' | 'none' }} [tapMiss]  最後に「選べない」タップをした時刻・位置・理由（hidden＝手前に隠れた人、none＝人がいない）。指名の返事の表示に使う
 */

/**
 * @typedef {object} CourseSegment  コースの1区間。中心線は直線か円弧
 * @property {'straight' | 'arc'} kind
 * @property {number} length  区間の弧長 [m]
 * @property {number} [turn]  円弧で曲がる角度 [rad]（右が正）。半径は length / |turn|
 * @property {'platform' | 'corridor'} [zone]  区間の種類（省略時は platform）。platform＝左が線路・右が壁のホーム、corridor＝両側が壁の連絡通路（幅は CORRIDOR）
 */

/**
 * @typedef {object} Course  ホームの中心線。s=0 から区間を順につなぐ。最後の区間より先は直線が続くとみなす
 * @property {readonly CourseSegment[]} segments
 */

/**
 * @typedef {'playing' | 'result'} Phase
 */

/**
 * @typedef {object} Score
 * @property {boolean | null} caught  結果（true＝次のラウンドへ進める、false＝ゲームオーバー、null＝プレイ中）
 * @property {boolean | null} spotted 犯人の靴底の手がかり（かたより・キズ）を見抜いたか（時間切れの時点で指名した人が犯人。null＝プレイ中）
 * @property {number} points  本物の物体を拾って得た点数
 * @property {number} items  このラウンドで本物の物体を拾った数（itemGoal 個以上で歩く速さが BOOST.factor 倍になる）
 * @property {'spotted' | 'escaped' | 'stepped' | null} reason  終わった理由（見抜いた／取り逃がし（時間切れ）／踏みすぎ。null＝プレイ中）
 * @property {number} round  ラウンド番号（1 から。次へ進むたびに増える）
 * @property {number} endedAt  結果が出た時刻 [s]（-1＝プレイ中）。結果画面の誤タップ防止に使う
 * @property {number} [bonus]  早押しボーナス（当たりを早く確定した点。points に加算済み。0 または未設定＝なし）
 */

/**
 * @typedef {object} WorldState  ゲーム全体の状態。更新は core 層だけが行う。
 * @property {number} time     経過時間 [s]
 * @property {number} seed
 * @property {Phase} phase
 * @property {Player} player
 * @property {Person[]} people
 * @property {Walker[]} [crossers]  通路を横断する歩行者（横道から出て反対の壁へ抜ける）。people とは別の配列で持ち、押し合い・犯人の選出・人数の指標には入らない。描画では人と同じ絵で描く。省略時は空
 * @property {'passing' | 'ahead'} [chase]  追い越された犯人の段階（culprit-chase.js）。一度も追い越されていなければ無し
 * @property {TrailStamp[]} trail
 * @property {PrintMark[]} [prints]  自分の足跡（踏みつぶし・靴底の跡）。省略時は空。core/player-prints.js が更新する
 * @property {Score} score
 * @property {Course} course  ホームの中心線（直線の既定は STRAIGHT_COURSE）
 */

/**
 * @typedef {{ type: 'speedTo', level: number }
 *   | { type: 'sidestep', dir: -1 | 1 }
 *   | { type: 'moveTo', x: number }
 *   | { type: 'steer', dir: -1 | 0 | 1 }
 *   | { type: 'footTo', offset: number }
 *   | { type: 'tapAt', sx: number, sy: number }
 *   | { type: 'restart' }} Action
 * 入力層は Action を作るだけ。状態は書き換えない。
 */

/**
 * @typedef {object} Tunables  デバッグ用スライダーで変えられる値
 * @property {number} crowdCount
 * @property {number} itemGoal このラウンドで本物をこの数だけ拾うと、歩く速さが BOOST.factor 倍になる（救済はしない）
 * @property {number} printStride 犯人の跡の歩幅 [m]（歩いた距離ごとに 1 歩ぶんの跡を作る。小さいほど跡が密）
 * @property {number} blurStrength  ぼかしの強さ [px/ディオプター]（1/距離 の差が 1 のときのぼかし量。例：焦点 1m で 2m 先は strength/2 px）
 * @property {number} roundSeconds  制限時間 [s]。これだけよけ続けると犯人に追いつく
 * @property {number} designateSeconds  残りこの秒数から「犯人を指名する」モードに入る。指名して確定した人が犯人なら、時間が 0 になった時点でクリア
 * @property {number} stepLimit     ウンコ（跡）をこの回数踏むと失敗（ライブウンコ５の既定は 1＝踏んだら即アウト）
 * @property {number} culpritSway  犯人が進路の左右に揺れる幅 [m]（大きいほど跡が自分の進路から外れる）
 * @property {number} crowdWidth   群衆が歩く帯の横幅 [m]（狭いほど犯人の近くに人が集まり紛らわしい）
 * @property {number} curviness  ホームの曲がり具合（0＝まっすぐ、1＝半径 10〜15m・30〜45° のカーブ）
 * @property {number} crowdWander  群衆が左右にふらつく幅 [m]（0＝まっすぐ歩く。犯人は culpritSway で揺れる）
 * @property {number} bodyChaos  人の体の振る舞い（立ち止まる・かがむ・傾く）の多さ（0＝ずっと普通に歩く。body.js の bodyPose）。群衆と犯人に同じく効く
 * @property {number} crowdNear    群衆のうち、ゆっくり歩く（プレイヤーより遅い）人の割合（0〜1）。プレイヤーが追いつき、目の前で床の物に被さる
 * @property {number} itemSpin  床の物（結晶）が 1 周回る秒数 [s]（0＝回らない）。遅いほど、面に付いた見分けの手がかり（曇り）が見える向きになる時間が長く空き、見分けが難しくなる
 * @property {number} crossRate  横断歩行者の出現数 [人/s]（0＝出ない。連絡通路の左右の壁から出て反対の壁へ抜け、視界を横切る。ラウンドが進むと増える）
 * @property {number} peopleFps  人の姿勢を描き直す回数 [回/s]（0＝毎フレーム滑らか。小さいほどコマ落としの人形劇のような動き）。描画だけに効く
 */

export {};
