# W1「ピント」引き継ぎメモ（2026-12-13・ライブウンコ７へ）

次のスレッドはこのメモから始める。**返答は必ず日本語で書くこと**。

## 作業の場所（ライブウンコ７の最初に確認）

- ブランチ：`claude/intelligent-clarke-9xgbld`（リモートにある）。ライブウンコ６の作業はここで行った。`git log --oneline -5` で、最新のコミット（「ライブウンコ６」の引き継ぎ）があることを確かめる。
- 作業フォルダ：`planning/proto/w1`。`node_modules` が無ければ `npm ci`。リポジトリが shallow なら `git fetch --unshallow origin`。
- 検査：`npm run verify:quiet`（lint・format・typecheck・deps・knip・dup・test。全部 ✓ の状態でコミットした）。push のときは pre-push で全検査が走る。
- 遊べる版：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（**バージョン 16 を公開済み。新ルール**。スラッグ `be78560f-43f7-43f8-8894-68ddb80bca37`、公開時の版 `1797149302-2e36`）。更新は `publish_files`（`mode: replace`）に、`index.html` と `find src -name '*.js'` の全ファイルを `as`（相対パス）と `path`（絶対パス）で渡し、`base_version` に直前の版を指定する。`git push` の `main` は、このブランチと同じ内容（`cee5f85` 以降）。
- この環境では、自動判定（auto mode）がコミットと push を拒否したことが 2 回あった。拒否されたら、ユーザーに「許可してほしい」と伝えて、作業の最後の呼び出しとして 1 回だけ再試行する。

## ライブウンコ７の最初にやること

1. **ユーザーに遊んでもらう**（模擬プレイヤーでは測れない）：バージョン 16 は公開済み。次を聞く。(1) 3 回踏むとアウト・3 個拾うと 1.5 倍のルールが分かるか、HUD の「速い ×1.5」の印が見えるか、(2) 3 分ラウンドで、2:30 までに速くなれば追いつけるという筋書きが成り立つか（体感）、(3) 犯人が 0.6m の後ろに張り付いて見抜けない状況が無くなったか、(4) 横断歩行者を出したときの難しさ（`?t=crossRate:0.05` を URL に足す）。
2. **壁の口と横断者の位置合わせ**（設計の判断が要る）：AIS-10 の `side-opening.js` は、`docs/aistudio-imports/side-opening.js.txt` と `side-opening.test.js.txt` に保管してある（未接続だと `deps` の no-orphans で落ちるため）。つなぐときに `src/render/side-opening.js` と `test/side-opening.test.js` へ戻す。横断者は今、時間のハッシュで好きな奥行きに出る（`src/core/crossing.js`）。口を決まった位置にしか描かないと、口のない壁から人が湧く。**推奨案**：口を一定の間隔（壁ごとに 12〜20m、seed で決める）に置き、横断者は直近の口から出す（`crosserStart` に渡す奥行きを口の位置に丸める）。口は `walls.js` で描く（`sideOpeningShapes` に透視投影の関数を渡す）。ユーザーの了解を得てから実装する。
3. **横断者の既定値**：`crossRate` の既定は 0（通常プレイでは出ない）。ラウンドが進むと増える（`ramp.js`：基準が正のときだけ）。既定を上げる（例 0.05）なら、`constants.js` の 1 行と、`test/crossing-sim.test.js` の「既定は 0」の 2 件を直す。遊んでもらった感想で決める。
4. **横断者の見た目と音**：人の絵のまま横にすべるだけ（向き・脚の振りは進行方向に合わせていない）。音（`src/audio/mix.js`）は `state.people` だけを数えるので無音。必要なら直す。
5. **潰れたウンコの絵**（AIS-9）：`docs/sprite-mock-w1/poop-shapes.html` を画面で見て決める。私の所見：上段（ブリストル 1〜6）のうち 3・4・5 はウンコに見える。下段（踏まれた 3 種）は魚の骨・羽根に見えて、ウンコに見えない。ゲームの `smear.js` は、4 や 5 を平たく潰し、短い 1 本の引きずりを付けるだけの単純な形に直すのが現実的。AI Studio に依頼するか、直接直すか、ユーザーに聞く。
6. **後ろ姿の人の絵**（AIS-8）：`docs/sprite-mock-w1/people-back.html`。私の所見：髪型・コート丈・かばんで 8 人は見分けられる。腕と脚が硬い。ゲームの人は 100px 前後なので細部は見えず、シルエット・髪型・かばんの差だけを使うのが現実的。採否はユーザー。
7. **難しさの再調整**：`npm run tune`（約 70 秒）。目標は `tools/tune-targets.json` の clearRate 0.5・spottedRate 0.5（救済廃止で 2 つは同値になるので、0.6/0.4 から変えた）。今の既定（crowdCount 17・printStride 1.3）は、模擬プレイヤーがピントを合わせないとき clear 0.45〜0.5、合わせる（`focusRate` 0.5）と 0.55〜0.7。20 シードの地図はばらつきが大きいので、`--apply` はしていない。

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
