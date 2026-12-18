# 関数の約束（形を変えてはいけないもの）

作業者は、ここに書かれた**関数の名前・引数・戻り値の形を変えない**。中身だけを実装する。
形を変える必要があると思ったら、変えずに報告すること（指揮役が判断する）。

## 座標系

- 状態の座標：`x`＝中心線からの横ずれ（右が正）、`z`＝中心線に沿った弧長 s（前が正）。単位はメートル。直線コースでは z がそのまま奥行き。
- 区間の種類：`CourseSegment.zone`（`'platform'`＝左が線路・右が壁のホーム、`'corridor'`＝両側が壁の連絡通路。幅は `CORRIDOR`）。駅の通路らしく、角は小さな半径の円弧で 90°／45° に折れる。壁は高さ `WALL_HEIGHT_PX` で立てて描き、人と一緒に奥から描いて曲がり角の先を隠す。
- コース：`state.course`（`Course`＝直線・円弧の区間の列。空なら直線。既定は `STRAIGHT_COURSE`）。曲がりは描画時だけ `toCamera(course, eye, s, x) → { x, dz }`（`src/core/course.js`）で目の位置・向き基準に直し、`project` に渡す。踏む・見抜きの距離も course.js の変換を通す。
- 投影：`project(x, dz)`（`x` は目からの横位置＝`x − player.x`、`dz` は目からの奥行き＝`z − player.z`）→ `{ sx, sy, scale }`。手前 0.5m 未満は `null`。
- 足：踏む判定の点とつま先の絵は、目の前 `footDepth(player)`＝`FOOT.ahead`（1.25m）＋`player.footOffset`（±`FOOT.range`、`src/core/foot.js`）の床。目（カメラ・`player.z`）は動かさない。前後は `{ type: 'footTo', offset }` で行き先を決め、`footStep` で `FOOT.speed` 以下で近づく。
- 画面：論理解像度 390×844。ゲーム画面は上 633px（`THUMB_ZONE_TOP`）、下は操作域。

## 担当ごとの関数

| ファイル                           | 関数                                                                                                        | 担当 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---- |
| `src/app/loop.js`                  | `startLoop({ step(dt), render() }) → { stop() }`                                                            | T1   |
| `src/render/scene.js`              | `drawScene(ctx, state, tunables) → void`                                                                    | T2   |
| `src/core/focus.js`                | `blurForDepth(depth, focus, strength) → number`（px, 0〜12）                                                | T3   |
| `src/input/gestures.js`            | `attachGestures(canvas, dispatch, getState) → detach()`                                                     | T4   |
| `src/core/sim.js`                  | `advance(state, dt, tunables) → WorldState`                                                                 | T5   |
| `src/core/rules.js`                | `applyRuleAction(state, action, tunables) → WorldState`、`evaluateRound(state, tunables) → WorldState`      | T6   |
| `src/render/result/result.js`      | `drawResult(ctx, state, tunables?, nowMs?) → void`                                                          | T6   |
| `src/debug/panel.js`               | `createDebugPanel(container, initial, onChange) → detach()`                                                 | T7   |
| `src/core/course.js`               | `toWorld(course, s, x) → { X, Y }`、`toCamera(course, eye, s, x) → { x, dz }`、`headingAt(course, s) → rad` | C1   |
| `src/core/course-gen.js`           | `generateCourse(seed, curviness) → Course`（まっすぐなホームと、90°・45° で折れる連絡通路）                 | C2   |
| `src/render/world/course-floor.js` | `drawCourseFloor(ctx, state, blurStrength?) → void`（床・ホーム端・壁・天井照明）                           | C3   |
| `src/render/effects/post.js`       | `drawPost(ctx, time) → void`（周辺減光・粒状感）                                                            | G3   |
| `tools/tune-lib.mjs`               | `runEpisode(tunables, seed, dt, player?) → metrics`、`scoreOf(metrics, targets) → number`                   | T9   |
| `src/audio/cues.js`                | `cuesFor(prev, next, tunables) → Cue[]`（前と今の状態の差から鳴らす出来事。純粋関数）                       | T53  |
| `src/audio/synth.js`               | `renderPatch(patch, sampleRate, seed) → Float32Array`（音色の数値表 `PATCHES` から波形。純粋関数）          | T54  |
| `src/audio/mix.js`                 | `mixFor(state, tunables) → Mix`（焦点に連動する 3 帯のローパスなど、続けて変わる値。純粋関数）              | T55  |
| `src/audio/index.js`               | `createAudio(makeContext?) → { unlock(), setHidden(h), update(state, tunables) }`（音の入口）               | T56  |

## 調整値（指揮役が管理）

- `src/core/tunables.js`：`TUNABLE_RANGES`（範囲と刻み）、`formatTunables(t)`、`parseTunables(text, base)`、`clampTunable(key, v)`。
- 文字列の形は `crowdCount:10,culpritSpeed:1.1,...`。URL の `?t=`、デバッグパネルの書き出し、`npm run tune` の出力で共通。
- 範囲や刻みを数値で書き写さず、必ず `TUNABLE_RANGES` を読む。

## 指揮役だけが変更するファイル

`tasks/_protected.json` を参照（型・定数・投影・初期状態・update・main.js・床の描画・タスク管理ツール・土台のテスト）。

## ルール（指揮役が管理）

- 指名（`designateSeconds` > 0）：残り `designateSeconds` 秒から、画面の人をタップして指名し、「確定」で決める（確定後 `CANCEL_SECONDS` 秒のあいだは取り消せる）。時間が 0 になった時点で、指名した人（`player.pick`）が犯人なら成功。手前の人に隠れた人（`visibility.js` の `hiddenIds`）は指名できない。`designateSeconds` が 0 なら指名はなく、見抜きの累計で成功する（上の見抜き）。
- 跡を `stepLimit` 回踏むと失敗。時間切れまで成功していなければ失敗（救済なし）。結果は `state.score.caught`（true / false / プレイ中は null）。
- 見抜き：犯人が目から `CLUE.range` m 以内で、焦点とのずれ |1/距離 − 1/焦点| が `CLUE.maxDiopter` 以下のあいだ `player.clue` が増える（sim）。焦点は sim が近い人に自動で合わせ、プレイヤーは操作しない。`designateSeconds` が 0 のときだけ、`clue >= clueSeconds` で `score.spotted = true`（即成功）。成功＋見抜きで真相（跡は前の自分のもの）を見せる。
- 犯人は制限時間の終わりに目の前 `CATCH_GAP` m まで近づくよう、sim が速さを決める。追い越した犯人は前へ押し戻さず、後ろに残す（置き直さない）。
- 床の物（`TrailStamp`）：犯人が残す跡はウンコの擬態物（`fake: true`、種類は `mimicKindOf(seed)` で 1 ラウンド 1 種類）。本物（`fake: false`）は sim が前方に散らす。踏む＝拾う。本物は `score.points` に `ITEM_POINTS` を足す。ウンコは `stepped` +1 と減速（`player.slowUntil`、`SLOW`）。`kind`・`fake` の省略時は擬態の種類・ウンコとみなす。

## 音（audio 層）の約束

- audio は render と同じく状態を読むだけ。core に音のための値を足さない。型（`Cue`・`Mix`・`Patch`）は audio 層の JSDoc で持つ。
- `Cue` は `{ type: string, ... }`。type は `leverTick`・`sidestep`・`pickReal`（`kind` 付き）・`stepFake`・`slowStart`・`spotted`・`countdown`・`caught`・`failed`・`restart`。
- 犯人の `kind` は接近と見抜きの計算にだけ使い、犯人だけ違う音を出さない。ウンコの音は「空気が抜ける」程度まで（排泄を思わせる音は使わない）。
- 実在の駅の発車メロディ・案内放送・既存作品の有名な効果音を真似しない。音声ファイルは使わず、すべてその場で合成する。
- 設計は `planning/sound-w1.md`。

## 守ること

- core の関数は引数の状態を書き換えず、新しい状態を返す。
- render / input は状態を読むだけ。
- 犯人と群衆は描画で区別しない（`kind` は判定にだけ使う）。
- 色は白黒のみ（`src/render/shared/grays.js` の `GRAY` を使う）。
