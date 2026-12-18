> **これは履歴です。今の状態は `handoff-w1.md` を見てください。** 2026-12-18 に、それまでの引き継ぎメモをそのまま移しました。古い記述どうしの食い違いも残しています。新しい内容はここに足しません。

# W1「ピント」引き継ぎメモ（2026-12-16・ライブウンコ12へ。11 以前の内容は下）

次のスレッドはこのメモの先頭から読む。**返答は必ず日本語で書くこと**（親しみやすく洞察のある同僚として。決めつけず、よい提案は積極的に。デザインの決め事は選択肢で出し、ユーザーが決める）。

## ライブウンコ12・最新の状態（v24 公開済み）

- ブランチ `claude/hopeful-rubin-zlnl3i`（最新コミットは `git log -1`）。artifact「W1 ピント試作（白黒）」slug `be78560f-43f7-43f8-8894-68ddb80bca37`、**v24 公開済み**（version `1797409244-ec91`、https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY ）。公開はコミット ac096b4 の内容。実機での確認はまだ。
- この期間に入ったもの：デザインルール集 `docs/ui-rules-w1.md`（37 条＋裁定表。7〜9 章が実施の記録）、調査 SA-16/17/18/21（`docs/sa16〜21-*.md`）、AIS-31/32（`docs/aistudio-prompts-w1.md`、返答は貼り付け済みで反映済み）。
- 実装済み：ヒント 2 行・指名の窓のヒント切替・上限値での重なり解消（U-K9/10/11）、結果ボタンの待ちを「あと N 秒」で見せる・踏みすぎは待ち 0.5 秒（U-S4）、動きを減らす設定でも 1 面ヒントを出す（U-S9）、犯人より奥にいる群衆の人数を一様にばらす（`core/crowd-layout.js`、AHEAD_LIMIT 30）、判定を絵の外形に（`PAINT_PAD`、傾き 8°）、種明かしの顔の見比べ 2.5 秒（`T.end` 7.4 = `REVEAL_SECONDS`）。
- 指名の流れ（案 A）：確定＝すぐ判定（取り消さず `CANCEL_SECONDS` 5 秒で判定、`isJudgeTime`）、指名中もコックピットは通常表示（足・速さは効く）、選べないタップの返事（`player.tapMiss`、帯の文言 1 秒＋輪 0.3 秒）、早押しボーナス（当たりを確定した時点の残り秒数×3 点、`EARLY_BONUS`・`score.bonus`、結果カードに「早押し +N」）、顔カード 104×136。
- 検証：`npm run verify:quiet` 全緑（lint・format・typecheck・deps・knip・dup・test）。tune（模擬プレイヤー、60 シード）の clearRate は約 0.40（目標 0.5 に届かない。調整できる knob は roundSeconds・designateSeconds・stepLimit・findRate）。

## ライブウンコ12の最初に確認・判断待ち

1. v24 を触ったユーザーの感想（種明かしの速さ、早押し 3 点/秒、ヒント文、指名の流れ）。
2. 未実施：U-P5（かがみで判定矩形の上端が空く。矩形が姿勢を知らない）、`boundsOf` の係数整理、R2（結果ボタンの判定が画面全体）、画面の実画面確認（結果カードの「早押し +N」・待ち表示・動きを減らす設定の種明かし）。
3. 未決のデザイン判断：AIS-28 の推奨（perSecond 0.28、指名の窓の縮み 1 秒・下限 11、stepLimit 4、取り消し猶予 3 秒）、AIS-26 の決定事項（チュートリアルを初回のみにするか・ハイスコア保存）、`FOOT.ahead` のかかと切れ、床マーカー、`focusTick`→`leverTick` の改名、`tasks/*.json` の `owns` に `sim-*.test.js` を足すか、219 行ぎりぎりのファイルの分割（`prints.js`・`fx.js`・`toes.js`・`smear.js`・`wall-posters.js`・`music-voices.js`）、音楽の層の入り方（未試聴）。
4. 公開は、ユーザーが言ったときだけ。公開は `publish_files`（変更ファイルだけ、`mode` は省略＝patch）。消えたファイルがあれば `remove` を使う。

## 作業の約束（再掲）

- 保護ファイル（指揮役だけが触る）：`src/core/{types,constants,perspective,state,update,foot,body,tunables,sim}.js`、`src/app/main.js`、`src/render/floor.js`、`tools/{task,tasklib,tasklib-merge,brief}.mjs`、`test/{architecture,task-tool,core-contract,tunables}.test.js`。サブエージェントには触らせず、git の書き込みもさせない。サブエージェントは、ユーザーが頼んだときだけ使う。
- 行数：src は 220 行（実質 200 行）、test は 400 行まで。複雑度 10、引数 4 まで。コミットは `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` と `Claude-Session: …` で終える。PR はユーザーが言ったときだけ。push は `claude/hopeful-rubin-zlnl3i` だけ。
- AI Studio は直接呼べない。依頼文を `docs/aistudio-prompts-w1.md` に書き、ダウンロードできる artifact ページにして渡す（`index.html` を作って `publish_files`、続けて `declare_capabilities` で `{"downloads": {}}`）。返答はユーザーが貼る。

## 以前の内容（ライブウンコ11・10・9…）

## ライブウンコ11・模擬プレイヤーの指名と tune（完了）

- tools/tune-pick.mjs（新）：待ち（犯人を見つけて追い越したら速さレバーを下限へ、抜き返されたら 1）と、指名（見つけた犯人が見えていれば tapAt で指名→確定ボタン。見つからなければ最後の 2 秒に当てずっぽう）。実プレイと同じ tapAt・speedTo だけを使う。DEFAULT_BOT は designate・wait とも false（今までと同じ結果）、tune-targets.json の bot は両方 true、findRate 0.5。
- 較正（シード 60 個、既定の調整値 crowdCount 17・printStride 1.3）：findRate 0.3→clear 0.38、0.4→0.43、0.5→0.45。findRate が上がると頭打ち（0.5 前後）。
- `npm run tune` の結果（crowdCount 16・printStride 4）は採用しなかった：clearRate は crowdCount・printStride にほとんど左右されず（地図が平ら）、最良点はノイズへの当てはめで、printStride 4 は跡がほぼ消えてゲームの味が変わる。調整値は据え置き（17・1.3）。clearRate を動かすつまみは、模擬プレイヤーの腕（findRate）・roundSeconds・designateSeconds・stepLimit が候補。

## ライブウンコ11・旧ルール clue の撤去（完了）

- player.clue・clueGain・CLUE・clueSeconds・指名なしモード（designateSeconds 0）・HUD の見抜きゲージ・spotted 音・designate-check.mjs を撤去。音楽の緊張度は「経過時間の割合＋点数」。tunables の designateSeconds の下限は 5。
- 残り：tune-bot.mjs は VIEW*RANGE 5・SHARP_DIOPTER 0.06 を自前の定数にした（ピントが自動なので意味は薄い。模擬プレイヤーの指名とブレーキ方針を足すとき整理）。result.js・designate.js の `designateSeconds > 0` は防御として残してある。AIS-30 の追加案（219 行ちょうどのファイル分割、focusTick→leverTick の改名）は未着手。tasks/*.json の owns に新しい sim-\_.test.js は未登録。

## ライブウンコ11：ピントを速さレバーに替えた（未公開・v23 は旧仕様のまま）

- ピント操作を廃止。操作域のリング（縦ドラッグ・↑↓キー）は「速さレバー」（`player.speedLevel`、`BRAKE.min` 0.1〜1、Action `speedTo`）。速さ＝ min(踏んだあとの減速, レバー) × 足 × BOOST。ピントは sim が近い前の人に自動で合わせる（ぼかしの見た目だけ）。
- `keepCulpritAhead`（犯人を前へ強引に押し戻す処理）を削除。追い越した犯人は後ろに残り、ゆっくり歩くと抜き返される。「後ろ ○m」の札は犯人が分かってしまうので廃止（focus-hint.js も削除）。隠れた人は指名できない（SA-15 の (b+) を実装：visibility.js hiddenIds・designate.js personAt）。AIS-29 の返答は組 C（アイテムGETで速くなる／追い越したら減速して待つ／手前に隠れると選べないよ）を推奨。1 面の結果の種明かしだけ、下帯に 1 秒ごと 1 枚出す（render/ui-layout-tips.js。実機の見た目は未確認）。
- ブレーキの下限：ユーザーが値を指定しなかったため 0.1 を採用（BOOST 込みで 0.15 m/s）。0.3 だと犯人（0.49 m/s）にほぼ抜かれず、6 シード中 4 で 25 秒以上待っても抜き返されなかった。0.1 なら全シード 2〜7 秒で抜き返される。要確認。
- 犯人が逃げ切った場合も、前方に映っている限り指名できる（personAt は変更なし。最小 44px の当たり）。後ろにいる間は指名できない。
- 模擬プレイヤー（tools/tune-bot.mjs）は setFocus をやめた。まだ指名しないので clearRate・spottedRate は 0。次の課題：模擬プレイヤーに指名とブレーキ方針を足して clearRate 0.5 を取り直す（npm run tune）。ゴールデン値は tune-bot-foot を取り直し済み。
- 残り：`clue`・見抜きゲージ（旧ルール用）、`src/core/pace.js` の focusReach / clampFocus、`src/core/focus.js` の整理。音は `focusTick` の名前のまま、レバー 0.1 刻みで鳴る。

## ライブウンコ10で進んだこと（push 済み・ブランチ `claude/hopeful-rubin-zlnl3i`、`sleepy-brahmagupta` の続き）

- **犯人の逃げ方（AIS-27 案 C）**：`culprit-speed.js`。開始 14m（60 秒未満は時間に比例）、前半 1.15 m/s→後半 約 0.49 m/s（コサインで滑らかに）、基準の速さで制限時間ちょうどに 1.8m。最初から 1.5 倍の最速でも 30.7 秒目まで 1.8m に届かない（5m に入るのは 26 秒目）。`state.js` の出発位置は `startGapFor`。**1 面は 60 秒（`roundSeconds`）に変更済み**。
  - 影響：基準の速さのプレイヤーが 5m に入るのは約 54 秒目なので、見抜き（clue 24 秒）は本物 3 個の加速が前提。ボット系の試験は制限時間 180 秒に変更、golden を取り直した。**`npm run tune` は未実施（難しさの目標 clearRate 0.5 は要再調整）**。
  - 本物のアイテムは、前方 6〜14m の人（犯人含む）の足元に出る（`item-drop.js`、落ちる弧 `render/item-arc.js`）。
- **足跡と飛沫の修正**：`render/prints.js`。足跡を床の透視と同じ縦の縮み（1.6/dz）で描き、靴底の跡は靴の長さ 0.27m の大きさに（`SOLE_M`）、足を前後に出した分（`footOffset`）も反映（`core/prints.js`）。踏んだ直後 0.6 秒は、飛沫を靴の手前にも重ねる（`drawSplatBurst`）。画面で確認：0.1・0.3・1.0 秒後は飛沫が見えた。**未確認**：靴底の跡の見え方、足を前に出した状態、実機。足の切れ（かかとが操作パネルで切れる、`FOOT.ahead` 1.35 案）は未対応（保護ファイル）。
- **SA-12（ピント→速さ操作）調査結果**（`docs/sa12-speed-control-w1.md`）：指名モードでは clue が勝敗に使われない。犯人が 5m に入るのは基準速で約 53 秒目。`keepCulpritAhead` が強引な前移動の本体（模擬 40 件中 25 件で作動）。追い越すと犯人は画面から消え（dz<0.5）、指名もできない。推奨：ピントのリングを速さレバー（既定は最大、下げるとブレーキ、離しても保持）に差し替え、BOOST のみ加速、SLOW 最優先、`keepCulpritAhead` を外し、ぼけは見た目だけ残す。**ユーザーの判断待ち**：追い越し後の見え方（抜き返しを待つ／振り向き／追い越し禁止）、ブレーキの下限、ピントの廃止・見た目だけ残す・残す、逃げ切られの扱い。
- **AIS-28（調整値の検査）の返答を受領**（ユーザーが貼付）：推奨は perSecond 0.28、指名時間 -1 秒/面（下限 11）、stepLimit 4、リング目盛りをディオプター線形に、取消猶予 3 秒。**未適用**（要 `tune` と判断）。
- **ユーザー承認（1〜4）**：(1) 種明かし中の誤タップ防止 (2) 当たり判定を人の大きさに合わせる (3) v22 公開 (4) SA-10・SA-11 実施。サブエージェントと AI Studio にも振ってよいとの指示。
- (1) `core/rules.js`：再スタート待ちを 3.85 秒（種明かし 3.35＋カード 0.5）。動きを減らす設定でも同じ長さ（短縮は未対応）。
- (2) `core/person-size.js`（大きさを core へ）。`personAt` が倍率を掛ける。`render/person-look.js` は再 export。
- (3) **v22 公開済み**（版 `1797214153-7ada`、112 ファイル）。iPhone での確認は未了。
- (4) R1/R3（`core/rand.js`・`core/math.js`）、R2（`test/helpers/`）、P1（作り置き上限 600）、P5（`render/face-cache.js`）。保護ファイル側の複製（`update.js:43,50`・`state.js:14`）は未整理。
- **AIS-26 の返答を実コードで照合**：正しい＝チュートリアルが毎面出る（`tutorial.js` は `state.time` のみ）、失敗で 1 面へ全リセット（`rules.js nextRound`）、全クリ画面なし、`crossRate` 基準 0 なら 5 面とも 0、指名時間は R3 で下限 12 秒。返答は古いスナップショット前提で、時間の試算（最短 8:20・失敗込み 13:21）は粗い（失敗は 90 秒を使い切らない）。
- **ユーザーの判断待ち（5）**：①チュートリアルを初回だけに ②1 面の長さ／本物収集での指名早出し ③確定後の待ち（0 秒待ち）解消 ④失敗時の戻し方（その面から／チェックポイント） ⑤全クリ画面（案 1 コンタクトシート推奨）⑥指名時間の再配分 ⑦ハイスコア保存。

## ライブウンコ10の最初に確認

- ブランチ：`claude/sleepy-brahmagupta-y7767g`（リモートにある。最新コミット `baa433f` まで push 済み。`git log --oneline -15` で確かめる）。作業フォルダ：`planning/proto/w1`。`node_modules` が無ければ `npm ci`。検査：`npm run verify:quiet`（全項目 ✓ の状態で終えた）。
- **遊べる版は v21 のまま**（https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY ・スラッグ `be78560f-43f7-43f8-8894-68ddb80bca37`）。**v22（下の新機能すべて）は未公開**。公開は**ユーザーの了解を得てから**。`publish_files` の `mode: replace` は `index.html` と `src` の**全ファイル**（新規ファイルを含む。いま約 120 ファイル）を渡す。
- 守るルール（ユーザーの言葉）：設計の判断（歩数・指名時間・UI・絵の案）は選択肢と推奨を示して**ユーザーの決定を待つ**。既定（`stepLimit` 5・`roundSeconds` 90・`designateSeconds` 15・`itemGoal` 3）を勝手に変えない。サブエージェントは**ユーザーが言ったときだけ**（`tasks/_protected.json` の保護ファイルに触らせない・git の書き込みをさせない・他者のプロセスを止めさせない・`mcp__claude-code-remote__*` を使わせない・一意な scratch 名・`verify:quiet` で終える。完了後に指揮役が全検査してコミット）。コミットは commitlint（`feat(w1): …`）。末尾に `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` と `Claude-Session: https://claude.ai/code/session_01SF9SRWXhk2qp94LEQos4fY`（空行を 1 行入れる。入れ忘れると警告だが push は通る）。モデル名はメッセージに書かない。PR はユーザーが言うまで作らない。`gh api` のみ。**push の pre-push は作業ツリー全体を検査する**ので、サブエージェントの作業中は落ちる（終わるのを待つ）。md は開けないので文書は読み物ページ（artifact）で渡す。画面揺れ・重い検査（動画など）はしない。スクショは 1 枚ずつ自分で見て、見たもの・見ていないものを正直に報告する。録音音声・外部ライブラリは使わない（決定済み）。

## ライブウンコ９の後半で進んだこと（すべてコミット・push 済み）

- **人の形 5 種×大きさ 3 段**（ユーザー採用：案 3＝濃い墨のシルエット＋白い肩のリム。型はコート／ダウン／リュック／ワンピース／帽子・ロングコート・傘、大きさ 小 0.88・中 1.0・大 1.14）。`person-look.js`（`lookOf`/`sizeIndexOf`：seed と id だけで決める。kind は読まない）・`person-ink.js`・`person-looks*.js`。`palette.js` に `crowdInk`。
- **自分の足跡**（ユーザー採用：インク版の靴底＋踏みつぶしの飛沫）：`core/prints.js`（純関数）・`render/prints.js`・`sim.js` に `hits`。靴底の跡の見た目は**まだ画面で見ていない**（飛沫だけ確認）。
- **UI の共通部品**：`ui-parts.js`（`button` の primary／secondary／disabled・`banner`・`scrim`）・`ui-tokens.js`（`TYPE.hero`・`BUTTON`・`BANNER`・`ALPHA.mid`・`MOTION`）。薄い字のコントラストを改善。
- **指名の輪を人の大きさに合わせた**（`designate.js`）。当たり判定は core の `PERSON_BODY`＋`HIT_SLACK` のまま：大の人の頭・傘が 1.5〜3m で 10〜17px はみ出す（胴体は内側）。core の `personAt` に倍率を掛ける案は**ユーザーの判断待ち**（保護ファイルに触れる）。
- **3 秒カウントダウン（A1）**：`app/countdown.js`（`main.js` が `update` を 3 秒止める。core の位相・時間は動かない）・`render/ui-layout-countdown.js`・`render/screens.js`（画面の重ね順を集約）。`?count=0` で飛ばせる（`shot`・`golden`・`check-visual`・`fps` は既定で `count=0`）。数字そのものの拡大は無く、枠が広がる動きで代用（`ui-draw.js` に scale が要る）。チュートリアル（最初の 5 秒の案内）はカウント中は出さず「スタート」から出す（SA-8 の質問 5 は未決）。
- **作り置きの効率化（SA-9 の E1・E4・E5・E6）**：`sprites.js`・`sprite-size.js`・`sprite-tint.js`・`sprite-layout.js`。1 フレームの作成数に上限 3 枚。作成は約 26% 減（見込みの 4〜5 割には届かず）。`tune.test.js` を 5 ファイルに分割（全試験 47→31 秒）。`crowd.test.js` の「1ms 未満」は準備運転後の中央値で判定。
- **福笑いの顔**（ユーザー採用）：`core/face.js`（`faceOf(seed,id)`・`expressionFor(seed,id,outcome)`。kind は読まない）・`render/face-*.js`・`montage.js`（確定後の取り消し猶予のあいだ、指名した人の顔が neutral で組み上がる小カード。猶予後も確定中は出続ける）・`result-faces.js`（結果の顔：ハズレは指名した人=困った/悲しい、犯人=ニヤリ。当たりは犯人=驚き/ニヤリ。指名なしは犯人のみ）・`motion-pref.js`（`setReduceMotion` を `main.js` が呼ぶ）。
- **種明かし（ユーザー採用：案 1「人波が割れて顔がズーム」。ゲーム終了時の配置と連動）**：`render/reveal.js`・`reveal-camera.js`・`reveal-state.js`。結果位相では `main.js` が `drawScene` の代わりに `drawReveal` を呼ぶ。0〜0.95s で群衆が避け（描画だけの変位）、指名した人の顔→本物の犯人の顔へズーム、3.35s で結果カード。動きを減らす設定では完成形を即表示。画面（指名なし・時間切れ）で確認し、結果カードの顔が空になる不具合（無限大の経過が 0 に丸められていた）を直した。**未確認**：ハズレ・当たりの実ゲームでの流れ、動画としてのつながり、実機。犯人が画面外・壁の陰のときは頭へ寄れず画面中ほどに顔を出す（位置の連動が効かない）。ズームは scene 全体にかかり、足元のつま先も拡大される。
- **調査文書**（すべて `docs/`）：`sa9-efficiency-w1.md`・`sa10-refactor-w1.md`・`sa11-perf-w1.md`・`sa7-shape-footprint-w1.md`・`sa8-screen-structure-w1.md`。優先順の読み物ページ（SA-10＋SA-11）：https://claude.ai/artifact/JBn4bueoaa3n8VGY49RPpA 。AI Studio への依頼：AIS-25（種明かしのブレスト。返答は `docs/graphics-mock-w1/reveal-preview.html`、読み物ページ https://claude.ai/artifact/6ui9CaaBMWiFz1LGuGe6ct ）、AIS-26（5 ラウンド全クリまでの流れのチェック。依頼文ページ https://claude.ai/artifact/KAHai16BtGJ44wg3n7hPMp 。**返答はまだ**）。

## ライブウンコ10の最初にやること（ユーザーの判断待ちを先に聞く）

1. **種明かし中の誤タップ**：結果画面でタップすると 0.8 秒後（`canRestart`）から次ラウンド／やり直しが始まる＝種明かし（約 3.4 秒）を見ずに飛ばせる。案 A（推奨）：core の再スタート待ち（`RESTART_LOCK` 0.8 秒）を種明かし分に延ばす。案 B：`input/gestures.js:166` で結果直後のタップを無視。どちらも保護ファイル。「タップでスキップ」を残すか。
2. **当たり判定を見た目の大きさに合わせるか**（`core/designate.js` の `personAt` に倍率を掛ける案。保護ファイル）。
3. **v22 を公開してよいか**（新機能の全部。iPhone での確認は未了）。
4. **SA-10・SA-11 の実施**（読み物ページの「今やる」候補：作り置きの上限 300→600（メモリ増に注意）・顔の組み立てを完成後 1 回に・`constants.js` の注の直し・乱数／clamp／テストの偽 ctx の整理。束ね（vite build）は公開の手順が変わるので要判断）。担当を分けて進めてよいか。
5. **AIS-25 の案選び**（推奨：案 1 が主、案 2 の総ボケを軽く添える。ユーザーは案 1 を選択済み）。AIS-26 の返答が来たら、5 ラウンド全クリの仕様（全クリ画面・チェックポイント・種明かしの短縮など）を相談。現状コードに**全クリはなく、ラウンドは無限**（`rules.js` の `nextRound`）。
6. 残り：iPhone での確認（`blur.js` の代用ぼかしほか）、`npm run tune` の再実行（ユーザー「今はやらない」）、効果音の残り（指名・確定・合焦・取り消しの音は未接続）、SA-8 の未解決（案内の帯の統一・`fx.js` の字体・確定ボタンの位置が core にある件）、AIS-23／AIS-24（モンタージュ・カウントの AI Studio 依頼文は未送付。実装は自前で済み、不要かもしれない）。
7. **ユーザーが次に確認したいこと**：福笑いの顔・種明かし・足跡・人の 5 型の実機での見え方（スマホで v22 を見るまで評価できない）。

## 以前の引き継ぎ（ライブウンコ９の冒頭の内容。古い）

## 作業の場所（ライブウンコ９の最初に確認）

- ブランチ：`claude/sleepy-brahmagupta-y7767g`（ライブウンコ８の作業。リモートにある。`claude/lucid-carson-dfy210` の先頭から分かれた）。`git log --oneline -8` で最新のコミットを確かめる。
- 作業フォルダ：`planning/proto/w1`。`node_modules` が無ければ `npm ci`。shallow なら `git fetch --unshallow origin`。
- 検査：`npm run verify:quiet`。**`test/crowd.test.js` の「1ms 未満」は全体を並列で流すと落ちることがある**（単独では通る）。push のときは pre-push で全検査が走り、作業ツリーの未コミットの変更も含めて検査するので、**サブエージェントの作業中は push が落ちる**。コミットメッセージは commitlint の形式（`feat(w1): …`・`fix(w1): …` など）が必要。
- 遊べる版：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（**バージョン 20**。スラッグ `be78560f-43f7-43f8-8894-68ddb80bca37`。83 ファイル）。更新は `publish_files`（`mode: replace`）に、`index.html` と `find src -name '*.js'` の**全ファイル\*\*を `as`（相対パス）と `path`（絶対パス）で渡し、`base_version` に直前の版を指定する。
- 文書の読み物ページ（md が開けないため作った）：https://claude.ai/artifact/BzzrQPK8PL6WEVbF2xpBmF（ライブウンコ７の途中の内容。**最新ではない**）。AIS-17〜20 の指示文：https://claude.ai/artifact/976NrYGEnsAhhaL4naWibY。

## ライブウンコ９の最初にやること

1. **ユーザーに v20 を遊んでもらい感想を聞く**：(1) 犯人の追い越しが直ったか・簡単になりすぎていないか（`CATCH_GAP` 0.6→1.8。踏む回数が減った）、(2) 指名のタップ判定・「この人で確定」・二重枠、(3) 効果音（カチの音量・残り秒の高さ・ゆらぎ）、(4) 15 秒前に指名する案（`?t=designateSeconds:15`。ユーザーの案。既定は変えていない）、(5) 踏める回数（`?t=stepLimit:5`。既定は 3 のまま。**ユーザーの判断なしに変えない**）。
2. **iPhone で v20 を見てもらう**（`blur.js` の代わりのぼかしの見た目は未確認）。
3. **`npm run tune` の再実行**（`CATCH_GAP` を変えたので、難しさの指標が動いた。`--apply` は聞いてから）。
4. **効果音の残り**：`sfx.js` の立ち上がりの不合格（`stepFake` 28.5ms、複数音を重ねる音は測り方の問題かもしれない）、`pickup` は種類を区別せず鳴る仕様（pickReal 4 種の音色の別は `patches.js` にあるが**ゲームでは使われていない**）。指名・確定・合焦・取り消しの音は未接続（AIS-18 の案はユーザーが「ファミコンっぽくてダサい」と却下。取り消しは機能がまだ無い）。
5. **UI の残り**：確定後の「取り消す」猶予（`types.js` に触れる）、AIS-17 の採用できる提案（9・1・2・3。モックは未確認。5 は不採用）。
6. **グラフィック**：AIS-19（天井灯のボケ）は `bokeh.js` を kind ごとに登録する必要がある。AG-3（横断者の横向き。モックを先に見る）と AG-4（グラフィックの見本）は保留。
7. **AI Studio の成果物は repo に保存していない**（AIS-17〜21 の返答は会話に貼られただけ）。取り込むなら `docs/aistudio-imports/` に .txt で。AIS-21（心地よい効果音）の返答は、帯域・方向は妥当だが数値の表は再現できず（本物の合成器で測ると 10 件超が規範外）、そのままは採用しなかった。
8. （従来から）潰れたウンコの絵（AIS-9）・後ろ姿の人の絵（AIS-8）の採否・足の目盛りに倍率の数字を出すか（保留）。

## ライブウンコ９で進んだこと（2026-12-13）

- **v20 の感想**：追い越しは起きなかった（直った）。ほかの感想（指名の操作・効果音・iPhone）は未回答。
- **ユーザーの決定**：既定を `designateSeconds` 30→**15**、`stepLimit` 3→**5** に変えた（`constants.js`。`ramp.test.js` は「既定の指名時間＝30」の暗黙の仮定を外して直した）。`npm run tune` は「今はやらない」。ramp の下限（12 秒）は変えていない（15 秒からは 3 ラウンド目で下限）。HUD の残り丸 5 つは収まる（撮影で確認）。**`tune-*` の固定値テストは既定を使っていない（全部通った）が、難しさの指標は取り直していない**。
- **確定の取り消し猶予（実装済み）**：確定から 5 秒（`CANCEL_SECONDS`、ユーザーの決定）だけ、確定ボタンの位置が「取り消す（あと N 秒）」になる。`player.lockedAt` を足した（`types.js`・`state.js`）。取り消しても指名は残る。猶予後は確定のまま。撮影で確認（`?t=stepLimit:10,designateSeconds:60` で 30 秒台に撮れる。立っているだけだと 45 秒前後で踏みすぎになる）。`stepLimit:10` だと HUD の残りの丸が「残り」の文字に重なる（既定 5 では問題なし）。
- **サブエージェント SA-7**（`docs/sa7-shape-footprint-w1.md`）：人の形状と自分の足跡の全く違う 5 案（人間工学・最新ライブラリの意識。ライブラリは入れない方針）。**AIS-22**（同じ題の見本 HTML。`docs/ideas-w1.md`）を AI Studio 用に追加。返答は未取り込み。
- **v21 公開済み**（ユーザーの了解あり。全 83 ファイルで `replace`）：`prefers-reduced-motion`・既定（指名 15 秒・踏める 5 回）・確定の取り消し。公開物をビューアで開いての確認はしていない（手元の撮影のみ）。
- **v20 の感想**：追い越しは直った。指名の操作・効果音は「よい」。iPhone は未確認のまま。
- **AIS-22 の返答（見本 HTML）**は `docs/graphics-mock-w1/shape-footprint-preview.html` に保存（整形のみ。公開ページあり）。ユーザーは「モックを見ないと判断できない」ので、人の形状と足跡の 5 案の選択は**ユーザーの判断待ち**。返答の出典（arXiv の番号など）は未確認。perfect-freehand の版の日付は、SA-7 の npm 調査（1.2.3・2026-02-01）と食い違う。
- **新しい検討項目（ユーザーの依頼）**：(1) 指名したとき犯人の顔をモンタージュ形式でランダムに確定していく演出、(2) ラウンド開始時の 3 秒カウント画面。どちらも「検討」。AI Studio 用に **AIS-23**（モンタージュ。置き場所の 3 案 P・Q・R）・**AIS-24**（カウント 3 案）を `docs/ideas-w1.md` に追加。サブエージェント **SA-8**（`docs/sa8-screen-structure-w1.md`）が、画面の棚卸し・デザイン不統一の洗い出し・統一案・A/B の収め方を調べている。ユーザーは「画面の構造化とデザインの統一を図り、無いものはマッチしたものを組み込んでよい」と言っている。

## ライブウンコ８で進んだこと（2026-12-13）

**後半（v19・v20 まで）**

- **追い越しの修正**：犯人が目の 0.6m 先まで来られたが、足の判定は 1.0〜1.5m なので、犯人が靴より手前に入っていた（足を前に出す・ブーストで 2〜62 秒で発生、数値で確認）。`CATCH_GAP` を 1.8 に。固定値のテスト 2 本（`tune-bot-foot`・`tune-course`）を取り直し（踏む回数が毎分 9→0〜3 に減った）。見た目は未確認。
- **指名のタップ判定**を最小 44px に（`designate.js`）、ラベル「この人で確定」・案内帯の文言・枠の二重線・`mute #5f5f5f`（AG-1・AG-2）。
- **効果音**：ゲーム本体の音は `src/audio/sfx.js`（正弦波の部分音＋木の鍵盤）。`patches.js`・`synth.js` はゲームでは使われず、試聴・測定専用。`tools/sfx-measure.mjs`（`npm run sfx:measure`。Chromium の OfflineAudioContext で本物の経路を測る）を追加。実測で、カチが −36 dBFS で小さすぎ・立ち上がり 2.4ms・残り 5 秒の基音が低すぎ、を直した（カチ 0.08・6ms、残り秒は 1 オクターブ上、ピッチ ±2.5%・音量 ±1dB のゆらぎ）。測定の不合格は 12→9 件。`synth.js` には FM と小さな部屋の残響（任意項目）を足し、`patches.js` を高域を削った音に作り直した（最初の FM 版は 8kHz 以上が 66〜71% でうるさかった）。録音は使わない（ユーザーの決定）。外部ライブラリ（Howler など）は入れない（再生用で役目がない）。
- **見え方判定の統合**（AG-8）：`src/core/visibility.js` に、`hud-model.js` と `tools/tune-vis.mjs` の重複を集めた（挙動は変わらない：指標 30 行が小数 9 桁まで一致）。見抜き（`sim.js` の `clueGain`）が壁や手前の人の覆いを見ないのは**ユーザーが決めた仕様**（案 B。コメントに明記）。
- **`prefers-reduced-motion`**：`main.js` で、粒状感の 12fps のちらつきを止める（`?motion=reduced` でも確認できる）。
- **iPhone の計測**（iOS 18.7）：ぼかし 128px 2.3ms、ヒッチなし。AIS-20 の最適化は不要と判断。
- **公開**：v19（`blur.js` 入り）、v20（上のすべて）。

**前半**

- **バージョン 18 公開**（ユーザーの了解あり）。最初の公開で `files` を `index.html` 1 件だけにして `mode: replace` し、`src` を消した（約 30 秒）。全 81 ファイルで公開し直して復旧。**`replace` のときは、必ず全ファイルを渡す**。
- **iPhone 実機で `ctx.filter` が効かないと確定**（iOS 18.7、アプリ内表示。通常 canvas も OffscreenCanvas も、読み戻しは `blur(4px)` なのに画素は広がらない）。読み戻しは当てにならないので、検出は「描いて隣の画素を見る」。
- **代わりのぼかし**：`src/render/blur.js`（ユーザーが確認ページで C の `shadowBlur` を選んだ）。形は `shadowBlur`、色の濃淡は縮小→拡大でぼかした絵から重ねる（単色の影だけだとベタ塗りのシルエットになり、実画面で濃淡が消えたため）。`sprites.js` の分岐は `paintBlurred` 1 か所。`?blur=shadow` で、デスクトップでも代わりの経路を強制できる。テスト：`test/blur.test.js`。**iPhone での見た目は未確認**（Chromium で撮影し、通常のぼかしと比べて近いことを確認しただけ）。公開するなら、バージョン 19 として、ユーザーに iPhone で見てもらう。
- **調査（AIS-16 の返答）のレビュー**は、会話で済ませた（出典は検索の中継 URL で未確認。上位 5 つの半分は実装済み）。採否はユーザーの判断待ち。
- **AI Studio の新タスク AIS-17**（`docs/ideas-w1.md`）：パーツ・操作盤・UI の高品質化の調査と設計（Switch 2 世代の水準）。

## ライブウンコ７で進んだこと（2026-12-13）

このスレッドは、ユーザーの明示の指示（「提案のとおりすすめて」など）でサブエージェントを使った。

- **ルール**：1 ラウンドを **90 秒**（`roundSeconds` 90）。本物の出る数 `REAL_ITEM.perSecond` 0.17→0.34（90 秒で約 15 個）。
- **指名モード**（`src/core/designate.js`・`src/render/designate.js`、調整値 `designateSeconds` 30。0 で従来の「見抜けば即クリア」）：残り 30 秒（60 秒時点）から、人をタップして指名し、「確定」ボタン（`LOCK_BUTTON`）で確定。判定は時間が 0 になった時点（確定しなくても、指名中の人がいれば確定扱い）。指名モードでは見抜きの累計が満ちても途中で終わらない。踏みすぎは従来どおり即失敗。入力は `tapAt`（`gestures.js`）。`state.player.pick`・`locked`。人のタップ判定は胴体の矩形＋余裕 14px。
- **検証**（`tools/designate-check.mjs`。`STEP_LIMIT`・`ITEM_GOAL`・`CROWD_COUNT` の環境変数で上書き）：従来ルールのクリア 12〜24/40 に対し、指名ルールは 9〜11/40。**失敗の大半は踏みすぎ**（従来は見抜いた時点で終わるので踏む時間が短い）。生き残った人だけで見ると、気づいていれば 9/9〜11/11、当てずっぽうは約 10%。指名そのものは機能している。
- **足音**：横断者（`state.crossers`）を足音の集計に加えた（`src/audio/mix.js`）。1 人の重みは目の前で 1、4m で 0.5、10m で約 0.14。
- **壁の横道の口**：`src/render/side-opening.js`（AI Studio の AIS-10）をつなぎ、壁ごとに 12〜20m 間隔（seed で決まる）で描く（`walls.js`）。横断者の出る奥行きは直近の口の中心に丸める（`src/core/crossing.js`）。撮影で口は確認したが、**横断者が口から出る場面は画像で確認できていない**（テストでは一致を確認）。口の見た目は暗い灰色の長方形で奥行き感は弱い。
- **ピントの合い具合ヒント**：`src/core/focus-hint.js`（AIS-12）を HUD につないだ（`hud-model.js`・`ui-layout-hint.js`）。犯人が見えているとき（壁・人に隠れていない・5m 以内）だけ距離を渡す（見えているかの判定は `tools/tune-vis.mjs` の考え方を `hud-model.js` に約 50 行書き写した。**将来 tune-vis を変えるとずれる。`core/sight.js` に移して共有するのがよい**）。実画面で見たのは「対象なし」「ピント合致」だけ。「遠く」「少し遠く」などは未撮影。点滅はなし。
- **結果画面の指名の正誤**（`src/render/ui-layout-verdict.js`・`result.js`・`result-fake.js`）：正解・不正解（指名した人と本当の犯人を並べる）・未指名・踏みすぎ（従来）。`designateSeconds` 0 のときは従来表示。`main.js` が `drawResult` に調整値を渡す。撮影で見たのは「未指名」だけ。
- **ラウンドごとの指名時間**：`ramp.js`（AIS-15）で 1 ラウンドごとに 2 秒短く（下限 12 秒）。`ramp.test.js` (h) の「変えない値」の一覧に `designateSeconds` を加えた。
- **AI Studio**：AIS-11〜15 の成果物 8 ファイルを、別リポジトリ `desirelabo/aistudio-AIS-11-15`（`main`）から取り込んだ（自動書き換え部分と添付画像は取り込まない）。AI Studio の同期は、同じリポジトリの新ブランチでは成果物が届かなかった（空のブランチだった）ので、別リポジトリに push してもらった。
- **調査**：`docs/ui-research-w1.md`（SA-6）・`docs/graphics-research-ext-w1.md`（SA-7）。どちらも WebFetch が繋がらず、検索の要約が中心。
- **サブエージェントの注意**：行数の上限（`test/architecture.test.js`：src の全ファイルが 220 行以内。eslint の `max-lines` は 200）を、担当の作業者が全体のテストを流さないので見落とす。完了後に全体の `verify:quiet` を必ず流す。SA-3 は、ユーザーの決めたルール（`stepLimit` 3）を勝手に 5 に変えた。**指示文に「ユーザーが決めたルール（踏める回数・ラウンドの秒数など）の既定を変えない」を入れる**。

## ライブウンコ６で決まったルール（ユーザーの言葉）

- 「ウンコを踏むと **3 回でアウト**」（`stepLimit` 3）。
- 「アイテムを **3 個** 取ると最高速（歩く速さ 1.5 倍、`BOOST`）。**2:30 までに達成できれば、3 分の終了までに追いつく**」という仮説。
- 「1 ラウンドは **3 分**」（`roundSeconds` 180。ラウンド制のまま）。
- 「追いつく」は、今の「見抜く」判定のまま（`CLUE`：犯人が 5m 以内で焦点が合っている累計が `clueSeconds` に達する）。
- 計算（2:30 の境目）：ウンコ 1 回で約 1.3m 遅れる。最悪 3 回で約 3.9m。2:30 に速くなる時点の犯人との距離が約 5.07m。毎秒約 0.52m で詰まり、残り 30 秒で見抜きに要る 24 秒に対して 6 秒の余裕がある。

## ライブウンコ６で進んだこと（2026-12-13）

このスレッドは、ユーザーの明示の指示（「残ってるタスクはサブエージェントに分散処理させて」）で、サブエージェントを使った。

- **ルールの変更**：`stepLimit` 3・`roundSeconds` 180（範囲の上限を 240）・本物の出る数 `REAL_ITEM.perSecond` 0.5→0.17（180 秒で約 15 個）。音の試験は `roundSeconds` 60 に固定。golden は理由つきで更新。
- **犯人の歩き方（`src/core/culprit-speed.js`）**：以前は、制限時間の終わりに届く計画の補正が、残り時間に比例していた。180 秒だと補正が弱く、犯人は立ち止まる分（平均約 7%）遅れ、基準の速さで歩くだけで約 50 秒で 0.6m の後ろに着き、そのまま張り付いた（ピントの最短 0.8m では合わず、見抜けない）。新しい式は、距離が約 4m から制限時間いっぱいかけて縮む計画を持ち、ずれを 10 秒で取り戻す（補正は ±0.5m/s で頭打ち）。`sim.js` は `culpritPace` を呼ぶだけ。**残る点**：一部のシード（7 など）は 140〜160 秒で 0.6m に着く。最高速（1.5 倍）で追う場合は未計測。
- **模擬プレイヤー（`tools/tune-bot.mjs`）**：`focusRate`（既定 0。犯人までの距離へピントを合わせる確率）を追加。40 シードの見抜き数は、DEFAULT_BOT で 7→28、tune-targets の bot で 14→21（focusRate 0→1）。`tune-targets.json` の bot には `focusRate` を入れていない（入れると tune の結果が大きく変わる）。
- **HUD**：`HudModel.boosted`（`items >= itemGoal`）と、見抜き行の中ほどの「速い ×1.5」の印（ink 地・paper 字。`ui-layout-hud.js`・`hud-model.js`）。印の右端と「N%」の間が約 8px で窮屈。`docs/ui-mock-w1/layout-preview.html` に反映。
- **横断歩行者（AIS-7）**：`src/core/crossers.js`（出現と移動の純粋関数）を `src/core/crossing.js` の `crossingPatch` で配線した。横断者は `people` ではなく、別配列 `state.crossers`（任意項目）。理由：`tools/` の指標（ambiguity・visible・lookalikes）が `state.people` をそのまま数えるので、混ぜると指標がずれる。`separate`・端の押し戻し・再配置・犯人選出・`crowdCount` の対象外。ホーム（左が線路）には出ず、左壁がある連絡通路の区間だけに出る。`Tunables.crossRate`（範囲 0〜0.3、刻み 0.01、既定 0）。描画は `src/render/people.js` が `state.crossers` も人の絵で描く。
- **AI Studio**：AIS-5（`ramp.js`）・AIS-6（`ui-layout*.js`）は取り込み済み。AIS-7（`crossers.js`）取り込み・配線済み。AIS-8（後ろ姿）・AIS-9（ウンコ）は見本として `docs/sprite-mock-w1/` に置いた。AIS-10（横道の口）は `docs/aistudio-imports/` に保管（上の 2 を参照）。
- **サブエージェントの注意**：作業者の 1 人が `git stash -- src/core/sim.js` を誤って実行し、すぐ `git stash pop` で戻した。もう 1 人は、共有の撮影スクリプト `shot.cjs` を上書きした。指示文に「`git stash`・`git checkout` をしない」「スクラッチのファイル名は固有にする（例：自分の担当名を付ける）」を入れる。`test/crowd.test.js` の「人数 20 で 1 フレーム 1ms 未満」は、全体を並列で実行すると不安定（単独では通る）。

## 未解決・要判断（ユーザーの判断待ち）

- 壁の口と横断者の位置合わせの案（上の 2）。
- `crossRate` の既定。
- 潰れたウンコの絵、後ろ姿の人の絵の採否（上の 5・6）。
- 足の目盛りに倍率の数字を出すか（保留のまま）。
- 「自分の靴」の絵に、`docs/footprint-candidates/` の B・D 案を取り入れるか（任意）。

## ライブウンコ５で進んだこと（2026-12-13）

- **遊んでもらった感想**：(1) 足の前後がわからない、(2) ピントの上限がわからない、(3) 潰れたウンコがウンコに見えない、(4) 簡単すぎる、(5) UI は悪くない。
- **新ルール（`60d5da2`）**：
  - `stepLimit` 既定 4→1（`constants.js`）。
  - 救済を廃止（`progress.js` の `decideRound` は stepped → spotted → 時間切れなら escaped の 3 つだけ）。
  - 本物を `itemGoal`（既定 3）個拾うと、そのラウンドの残りは歩く速さ 1.5 倍（`BOOST`、`sim.js`）。
  - 結果画面の「見抜けなかった（救済）」を外した（`ui-layout-result.js`）。見出しは 3 通り。
  - `rampSummary` の説明を「速くなるまで N 個」に（`ramp.js`）。デバッグパネルの説明も直した（`panel.js`）。
  - テスト：`test/boost.test.js` を追加。模擬プレイヤーのテスト 3 ファイルは踏める回数 4 を固定（既定が変わったため）。golden の 1 シードを今の値に更新（速さの倍率の影響）。
- **AI Studio 用の指示文（`ce16f77`）**：`planning/proto/w1/docs/aistudio-prompts-w1.md` に AIS-7〜10 を追加。外部調査の出典もここに書いてある。ダウンロード用にも添付済み。
- **外部調査（人のシルエットとウンコの形）**：
  - ウンコ：ブリストル便形状スケール（1〜7）。ゲームの「ウンコ」は 3〜6 に近い。つぶれた形は 5〜6 の縁のほつれ。出典：Cleveland Clinic、Wikipedia（Bristol Stool Chart）。
  - 人：成人 7.5〜8 頭身（作画の目安）。日本人男性（20 歳）の平均身長 約 172cm（2008 年、SD 5〜6cm。AIST 資料）。女性の身長は未確認（国民健康・栄養調査で確認できる）。
  - 体：肩と腰の比は男性 約 1:1.18、女性 約 1:1.03（作画解説。数値の確かさは中程度）。
  - 見え方：ゲームの人は前へ歩くので、カメラからは多くが**後ろ姿**。後ろ姿（肩・後頭部・髪・かばん・腕の振り・足の運び）を中心に描く。

## 注意（ライブウンコ５で分かったこと）

- **サブエージェント（Agent）**：このスレッドでは、ユーザーの明示の指示がなかったため使わず、指揮役が直接実装した。作業者（Haiku）に分ける手順（`w1-director`・`task.mjs`）は、ユーザーが明示したときに使う。
- **tune 系のテスト**：`stepLimit` を 4 に固定している（`tune.test.js`・`tune-find.test.js`・`tune-bot-foot.test.js`）。既定を変えたら、このテストの値も見直す。
- **golden（`tune-bot-foot.test.js`）**：ルールを変えた値は、変えた理由とともに更新する。
- **コミットのメッセージ**：システム指示に従い、モデル名の Co-Authored-By は入れない。`Claude-Session:` の行は入れる。
- **停止フック**：未コミットの変更があると、commit と push を促される（この環境の指示）。作業ブランチにだけ push する。PR は作らない。
- **AI Studio の運用**：Push はしない（ブランチ `aistudio/` を作れなければ全文を回答に書かせる）。ワークスペースの `package.json`・`vite.config.js` は変更しない。取り込みは私が行う。
- **行数の上限**：`src` は 220 行、`test` は 400 行。`sim.js` は残りが少ない（新しい処理は新しいファイルに分ける）。
- **型や定義の変更**：`tasks/_protected.json` の保護ファイル（`types.js`・`constants.js`・`tunables.js`・`update.js`・`state.js` など）は指揮役が変える。
- **commitlint**：スコープは `w1`、`docs`、`tooling`、`deps`、タスク ID のいずれか。`AIS-1` などは拒否される。

## UI の構造（実装済み）

`docs/ui-system-w1.md` が正（診断・原則・トークン・実装ルール・描画リストの形）。3 層：トークン（`src/render/ui-tokens.js`・`ui-font.js`）→ 配置（`ui-layout.js`・`ui-layout-hud.js`・`ui-layout-result.js`：状態から描画リスト DrawItem[] を作る純粋関数）→ 描画（`ui-draw.js` の `drawItems`）。`test/ui-rules.test.js` が、字（px sans-serif）・色（#rrggbb）の直書きを検査する。字体は Google Fonts（Zen Kaku Gothic New・Dela Gothic One）。Dela Gothic One に無い漢字（例：顔）は見出しに使わない。

## 保留（ユーザーの判断待ち）

- 足の目盛りに、今の倍率（1.1 倍など）の数字を出すか（見本は位置だけ）。
- 潰れたウンコの絵の最終判断（AIS-9 の見本を見てから）。
- 「自分の靴」の絵に、候補図（`docs/footprint-candidates/`）の B・D のような図柄を取り入れるか（任意）。
- 速くなったことの表示の形（HUD のどこに、どう出すか）。

## 次の機能の候補（ユーザーと相談）

拾う演出の第 2 段（所持欄へ飛ぶ）、素数の紋章・ポスターなど世界の作り込み（`prime-patterns-w1.md`・`posters-w1.md`）、音（BGM の層）と新しい規則の同期（`sound-*-w1.md`）、WebGL（インポスター方式。`webgl-plan-w1.md`）。

## 進め方の約束

- push は作業ブランチにだけ。PR は作らない。既存アプリ（ルートの index.html・package.json・supabase）には触れない。
- 実在の駅名・鉄道会社のデザイン、既存作品の模倣、実在の商品名は使わない。
- 「検証して方向性を教えて」「ブレストして」は実装しない（案と推奨を返して、判断を待つ）。
- 画面を揺らす演出は不可（酔う・スマホ向きでない）。人や物の形・動きは揺らしてよい。
- 検証は要件に見合う重さで。動画の書き出しなど重い検証はしない。

## 主な文書

- 文書の場所：`planning/`（全体）と `planning/proto/w1/docs/`（試作の文書）。
- AI Studio 用の指示文：`planning/proto/w1/docs/aistudio-prompts-w1.md`（AIS-1〜10）。
- UI：`planning/proto/w1/docs/ui-system-w1.md`、`docs/ui-mock-w1/`。
- 以前の検討：`planning/` 直下の `*-w1.md`（音・見た目・素数・ピントなど）。過去の詳細は `git log` を見る。

## 完了したタスク（直近）

T91〜T99（ライブウンコ４）。ライブウンコ５は、タスクの仕組みを使わず、指揮役が直接実装した（新ルール・AIS-7〜10 の指示文）。

## 2026-12-16 追記：デザインルール集と着手 A

- 統合ルール集 `proto/w1/docs/ui-rules-w1.md`（U-K/U-P/U-S 37 条）。検査の予定表は `test/ui-rules-todo.test.js`（実装した条は実検査へ置換済み）。調査 SA-16〜18・21 は `docs/sa16/17/18/21-*.md`。AI Studio の依頼文は AIS-31（ルール集）・AIS-32（犯人の位置・ヒント・待ちボタン。返答は未受領）。
- 着手 A 実装済み：U-K9（ヒント 2 行「画面 縦＝足 横＝よける」「操作域 縦＝速さ」）、U-K10（指名の窓でヒント切替・足と速さの読み出しが中抜き）、U-K11（上限値で丸・菱形が字に重ならない）、U-S4（結果ボタンの待ちを「あと N 秒」の中抜きで見せる）、U-S9（動きを減らす設定でも 1 面ヒントを出す。1 面だけ種明かしを 3.35 秒に）。
- U-P10（犯人の位置の分布）実装：`src/core/crowd-layout.js` `placeBeyondCulprit`（群衆の id の小さい k 人、k は 0〜人数で一様、を犯人より奥へ）。`sim.js` の AHEAD_LIMIT 14→30。tune の clearRate は 0.45→0.417（60 シード、誤差内）。tune-bot-foot / tune-course の golden を取り直した。
- 判定矩形（U-P3・P4・P6）実施済み（docs/ui-rules-w1.md 8 章）。未実施：R2（結果ボタンの判定が全面タップ）、U-P5（かがみで上端が空く）、実画面での結果カード確認、v24 公開。
- **v24 公開（2026-12-16）**：artifact「W1 ピント試作（白黒）」（slug `be78560f-43f7-43f8-8894-68ddb80bca37`、version `1797395403-18c6`、115 ファイル、コミット 3d6becb 時点）。URL https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY 。v23 以降の全変更（足印・飛沫の修正、速さレバー、隠れ判定、ヒント、犯人の位置、結果ボタンの待ち、判定の外形）を含む。実機での確認はまだ。
- **種明かしを遅く（2026-12-16。5.8 秒版は v24 に再公開済み `1797400745-225f`。その後「見比べを 5 秒」に変更した `end` 9.9（顔が出来上がってから 5 秒）も公開済み `1797402792-0b5d`）**：「似顔絵の照合が速すぎる」への対応。`render/reveal-camera.js` の `T` を伸ばした（顔の組み立て 1.0→1.7 秒、犯人の顔まで見比べる間を約 0.9 秒足し、`end` 3.35→5.8）。`core/rules.js` の `REVEAL_SECONDS` も 5.8（結果カードの受付は 5.8+0.5 秒後。踏みすぎは従来どおり 0.5 秒）。値は目で見て調整する前提。
- **指名の流れ（案 A、2026-12-16、未公開）**：確定＝すぐ判定（取り消さず 5 秒で判定）、指名中のコックピットの中抜きをやめた。付帯：選べないタップの返事、早押しボーナス（残り秒数×3 点、当たりのみ）、顔カード縮小も実装済み。詳細は docs/ui-rules-w1.md 9 章。公開中の v24（`1797402792-0b5d`）には入っていない。種明かしの見比べは 2.5 秒（end 7.4）に変更済み・未公開。
