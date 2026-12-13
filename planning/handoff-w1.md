# W1「ピント」引き継ぎメモ（2026-12-13・ライブウンコ８へ）

次のスレッドはこのメモから始める。**返答は必ず日本語で書くこと**。

## 作業の場所（ライブウンコ８の最初に確認）

- ブランチ：`claude/lucid-carson-dfy210`（リモートにある。ライブウンコ７の作業はここで行った）。`git log --oneline -5` で、最新のコミット「結果画面に指名の正誤を出し、グラフィック改善の外部調査を追加」があることを確かめる。`claude/intelligent-clarke-9xgbld` は古い（ライブウンコ６まで）。
- 作業フォルダ：`planning/proto/w1`。`node_modules` が無ければ `npm ci`。shallow なら `git fetch --unshallow origin`。
- 検査：`npm run verify:quiet`。**`test/crowd.test.js` の「1ms 未満」は全体を並列で流すと落ちることがある**（単独では通る。push は 2 回目で通ることが多い）。push のときは pre-push で全検査が走り、作業ツリーの未コミットの変更も含めて検査するので、**サブエージェントの作業中は push が落ちる**（終わってから push する）。
- 遊べる版：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（**バージョン 17**：90 秒・指名モード。スラッグ `be78560f-43f7-43f8-8894-68ddb80bca37`、公開時の版 `1797151691-a017`）。**足音・壁の口・ヒント札・結果画面の正誤は、まだ公開していない**（公開するならバージョン 18。ユーザーの了解を得る）。更新は `publish_files`（`mode: replace`）に、`index.html` と `find src -name '*.js'` の全ファイルを `as`（相対パス）と `path`（絶対パス）で渡し、`base_version` に直前の版を指定する。
- 文書の読み物ページ（md が開けないため作った）：https://claude.ai/artifact/BzzrQPK8PL6WEVbF2xpBmF（案と指示文・引き継ぎメモ・AIS-1〜10。ライブウンコ７の途中の内容。**最新ではない**ので、更新するなら `docs/ideas-w1.md`・`handoff-w1.md`・`aistudio-prompts-w1.md` から作り直す）。

## ライブウンコ８の最初にやること

1. **ユーザーに遊んでもらい（バージョン 18 の公開の了解を得て）感想を聞く**：(1) 残り 30 秒の指名モード（人をタップ→確定→0 秒で判定）が分かるか・気持ちよいか、(2) ピントの合い具合の札（「ピント合致」など）でピントが分かりやすくなったか（指名中も出している。簡単すぎれば指名中だけ消す：`hud-model.js` の 1 か所）、(3) 踏める回数の重さ（下の 3）、(4) 結果画面の正誤の表示、(5) 壁の口と横断者（`?t=crossRate:0.05`）。
2. **iPhone 実機でピントが成立するか確かめる（最優先）**：`docs/graphics-research-ext-w1.md`。Safari では `ctx.filter`（ぼけの元。`sprites.js`）が効かない可能性がある（Apple のリリースノートに記載がなく、ポリフィルの README は「WebKit は標準で実装していない」と書く。**実機での確認ではない**）。効かなければ iPhone でピントが成立しない。検出して自前のぼかし（縮小→拡大の多段・`shadowBlur`・ボックスブラー）に切り替える。ユーザーが iPhone で見られるか聞く。
3. **踏める回数**：既定は 3（ユーザーの言葉「3 回でアウト」）。指名ルールでは失敗の大半が踏みすぎ（60 シードの模擬：3 回でクリア約 0.2〜0.28、5 回で 0.40〜0.57）。`?t=stepLimit:5` で試せる。**ユーザーの判断なしに既定を変えない**。
4. **UI 調査（`docs/ui-research-w1.md`）の提案**：(1) 確定の誤タップ防止（ラベルを「この人で確定」・確定後 1.5 秒の「取り消す」猶予）、(2) 遠い人のタップ判定を画面上で 44px 相当まで広げる、(3) `mute` を `#5f5f5f` 程度に濃くして 4.5:1 に、(4) `prefers-reduced-motion`、(5) 指名枠を二重線に。1・2 は指名モードの手応えに直結。調査は WebFetch が全サイトで繋がらず、検索の要約だけ（日付を確認できた出典は 3 つ）。
5. **グラフィック提案（`docs/graphics-research-ext-w1.md` の上位 7）**：天井灯の円盤状のボケ・距離霧とハレーション・接地影のぼけ連動・粒状感の改良・群衆の個体差・スプライトの事前温め。
6. **AI Studio の返答待ち**：AIS-16（最新のアプリ・ゲームから取り込める候補。`docs/ideas-w1.md`）。返ってきたら出典（URL・日付）を確かめ、出典のない候補は採らない。
7. **未接続の成果物**：`src/core/ramp.js` の指名時間の短縮（ラウンドごとに 2 秒、下限 12 秒）は取り込み済みだが、検査上は問題なく、画面にはつながっている（`rampTunables` は `main.js` から呼ばれる）。見た目の見本 4 本（`docs/ui-mock-w1/designate-preview.html`・`focus-hint-preview.html`・`result-designate-preview.html`、`docs/sprite-mock-w1/people-side.html`）は、**まだ目で 1 枚ずつ見ていない**。`people-side.html`（横向きの人）は未接続（横断者を横向きに描く作業が残る）。
8. （従来から）潰れたウンコの絵（AIS-9）・後ろ姿の人の絵（AIS-8）の採否・難しさの再調整（`npm run tune`）・足の目盛りに倍率の数字を出すか（保留）。

## ライブウンコ８で進んだこと（2026-12-13）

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
