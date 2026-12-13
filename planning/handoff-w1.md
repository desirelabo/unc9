# W1「ピント」引き継ぎメモ（2026-12-13・ライブウンコ６へ）

次のスレッドはこのメモから始める。**返答は必ず日本語で書くこと**。

## 作業の場所（ライブウンコ６の最初に確認）

- ブランチ：`claude/peaceful-cannon-1ycbni`（最新は `60d5da2` 以降。push 済み）。ライブウンコ５の作業はここで行った。
- 作業フォルダ：`planning/proto/w1`。`node_modules` が無ければ `npm ci`。
- リポジトリは shallow ではない（解除済み）。`git rev-parse --is-shallow-repository` が true なら `git fetch --unshallow origin`。
- 検査：`npm run verify:quiet`（lint・format・typecheck・deps・knip・dup・test。731 テスト合格）。push のときは pre-push で全検査が走る。
- 遊べる版：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（**まだバージョン 15 のまま。旧ルール**）。新ルールを遊ぶには、`src` の全 `.js`（`find src -name '*.js'`）と `index.html` を渡して、バージョン 16 として公開する。

## ライブウンコ６の最初にやること

1. **新ルールを確かめてもらう**：読み取りが合っているか、ユーザーに確認する（未確認の 2 点）。
   - 「ウンコにあたらず」＝踏んだら即アウト（`stepLimit` 既定 1）
   - 「アイテムを一定取ると歩くのが早くなり」＝プレイヤーの歩く速さが 1.5 倍（犯人は基準の速さのまま）
   - 合っていれば、遊べる版をバージョン 16 にして遊んでもらう。
2. **難しさの再調整**：`npm run tune`（約 70 秒）。目標は `tools/tune-targets.json` の clearRate 0.6・spottedRate 0.4。新ルールでは未調整。模擬プレイヤーは速さの倍率（BOOST）を使わないので、必要なら bot 側も見直す。
3. **横断歩行者**（ユーザーの指示：横の道・斜めの道から歩行者が横断してくる。難しさを上げる）。AI Studio の AIS-7（出現と移動の純粋関数）と AIS-10（横道の口の形）の返答を取り込んでから配線する。
   - `sim.js` の `advance`：出現（`crossersBetween`）→ 作成（`crosserStart`）→ 移動（`stepCrosser`）→ 消去（`crosserDone`）。
   - 横断者は `separate`（人同士の押し合い）と端の押し戻しから外す。
   - `types.js`（protected）に `Person` の任意項目（横の速さ・横断中か）、`Tunables` に `crossRate` を足す。`constants.js`・`tunables.js`（範囲）・`ramp.js`（難しさの増え方）も直す。
   - 描画：`walls.js` で、横道の口（AIS-10）を壁に描く。人の絵は今のまま。
4. **速くなったことの表示**：HUD に「速い」などの印を出す（`ui-layout-hud.js`・`hud-model.js`）。今は見た目で分からない。
5. **遊んでの感想への対応**（ライブウンコ５の感想）：
   - (1) 足の前後の操作がわからない → 最初の案内、または足の目盛りに説明を足す。倍率の数字（保留）も検討。
   - (2) ピントの上限がわからない → HUD の「上限 6.5m」表示（`ui-layout-hud.js` の計画）が出ているか確認。
   - (3) 潰れたウンコがウンコに見えない → AIS-9（ウンコの形の見本）の返答を見て、`smear.js` と `trail.js` の絵を直す。
   - (4) 簡単すぎる → 横断歩行者と再調整（上の 2・3）で対応。
   - (5) 新しい UI は悪くない → 変えない。
6. **見た目の見本の判断**：AIS-8（歩く人の後ろ姿）と AIS-9（ウンコ）は画面で見てユーザーが判断する。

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
