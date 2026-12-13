# W1「ピント」引き継ぎメモ（2026-12-13・ライブウンコ５へ）

次のスレッドはこのメモから始める。**返答は必ず日本語で書くこと**。
作業は `claude/adoring-planck-gji24a` の最新から（`main`・`aistudio/w1` も同じ内容に揃えてある）。最初に `git rev-parse --is-shallow-repository` を確かめ、true なら `git fetch --unshallow origin claude/adoring-planck-gji24a`。作業フォルダに `node_modules` が無ければ `cd planning/proto/w1 && npm ci`。
遊べる版：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（バージョン 15。更新は `src` の全 `.js`（`find src -name '*.js'`）を `files` で渡し、`index.html` を `file_path` に。新しいファイルを足したら `overwrite_unread` にも書く）。

## ライブウンコ５の最初にやること

**状態（2026-12-13 終了時）**：実装は一区切り。`claude/adoring-planck-gji24a`・`main`・`aistudio/w1` は同じ内容（`8a6f616` 以降）。`npm run verify` 合格。遊べる版は **バージョン 15**（新しい UI・足跡・規則・ラウンドの難しさを反映）。

1. **ユーザーに遊んでもらい、感想を聞く**（最優先。模擬プレイヤーでは測れない）：(1) 足の前後の操作（画面をなぞって足を前へ出すと速く、ピントの上限が 2.5〜9m に変わる）が分かるか、(2) ピントの上限が分かるか、(3) 潰れたウンコ（'smear'）がウンコに見えるか、(4) ラウンドが進む感じ（3 面で急に難しくないか。模擬プレイヤーでは 3 面で clear 0.35 に落ちる）、(5) 新しい UI の見た目と読みやすさ。感想で、難しさ（`ramp.js` の `RAMP`・`constants.js` の既定値）と UI を調整する。
2. **未実装・要判断の小さな点**：
   - ラウンドの説明文（`rampSummary`：例「3 面：跡が密になり、見抜きに 27 秒」）を画面に出す場所（結果画面の「次は N 面」の下など）。
   - 足の目盛りに、今の倍率（1.1 倍など）の数字を出すか（今は位置だけ）。
   - 結果画面の「ラウンド」の「面」・見出しの字は、Dela Gothic One に無い漢字（例：顔）を使わない（無い字は細い代替字に化ける）。見出し・数字に新しい漢字を使うときは確認する。
   - 模擬プレイヤーの足の方針（`paceRate`）は既定 0。足を使うと踏む数が増えてクリア率が下がった（方針が単純なため）。
   - `npm run tune` は、新しい規則（見抜き優先・本物で救済・ラウンド）では未実行。必要なら `tune-targets.json` の目標（clearRate 0.6・spottedRate 0.4）と `tunables` を見直して回す。
3. **次の機能の候補**（ユーザーと相談）：拾う演出の第 2 段（所持欄へ飛ぶ）、素数の紋章・ポスターなど世界の作り込み、音（BGM の層）と新しい規則の同期、WebGL（インポスター方式。`webgl-plan-w1.md`）、自分の靴の図柄（`docs/footprint-candidates/` の B・D 案を取り入れるか。任意）。
4. **AI Studio へ出す作業が無い状態**（AIS-1〜6 は取り込み済み）。新しく出すときは下の「AI Studio の運用」と `docs/aistudio-prompts-w1.md` の形式に従う。

## UI の構造（実装済み）

`docs/ui-system-w1.md` が正（診断・原則・トークン・実装ルール・描画リストの形）。3 層：トークン（`src/render/ui-tokens.js`・`ui-font.js`）→ 配置（`ui-layout.js`・`ui-layout-hud.js`・`ui-layout-result.js`：状態から描画リスト＝DrawItem[] を作る純粋関数）→ 描画（`ui-draw.js` の `drawItems`）。`hud.js`・`hud-model.js`・`result.js`・`result-fake.js`・`tutorial.js` が、状態 → モデル → 配置 → 描画をつなぐ薄い層。`test/ui-rules.test.js` が、UI の描画ファイルに字（px sans-serif）・色（#rrggbb）の直書きが無いことを検査する（`LEGACY` は空）。配置だけを描いて確認するページ：`docs/ui-mock-w1/layout-preview.html`（作業フォルダを http で配って開く）。見本：`docs/ui-mock-w1/recommended.html`。字体は Google Fonts（Zen Kaku Gothic New・Dela Gothic One）。読めないときは sans-serif。

## ライブウンコ４で進んだこと（2026-12-12〜13）

- **速さ（T91）**：絵の作り置きの大きさに上限 256px（`sprites.js` の `MAX_BUCKET`）。CPU 4 倍・DPR2 で約 12→24〜28fps。人数ごとの fps：11〜18 人は変わらず、20 人から下がる（28 人で約 18）。`tools/fps.mjs` に `--query`（例 `dev=0&sound=0&t=crowdCount:20`）を追加。
- **手がかりの距離（AIS-1）**：湯気・ハエ・曇りを、奥行き約 2.5m（画面上 22px）から描く（`crystal.js` の `levelOf`）。以前は足の位置（1.25m）より手前でしか見えず、踏む前に読めなかった。
- **跡の仕組み（AIS-2・T92〜T94）**：犯人の跡を、歩いた距離ごと（歩幅 `printStride`、既定 1.3m）に作る（`footprints.js`・`culprit-trail.js`）。形は 'poop'（結晶＝そのままの形）と 'smear'（だれかに踏まれて潰れたウンコ）。**どちらも踏んだらアウト**。靴型の足跡は不要（ユーザーが「自分の足の図柄」と誤解して承認していた。取りやめ）。旧 `trailInterval`・`trailJitter`・`trailBurst` は廃止。
- **足の前後（AIS-3）**：足を前へ出すと速く（0.6〜1.4 倍）、ピントの届く距離が 2.5〜9m に変わる（`pace.js`、`sim.js`・`update.js` に接続）。犯人は実際の速さに合わせず、基準の速さで歩く人に追いつくように歩く（遅いと逃げられ、速いと追いつく）。
- **規則（AIS-4）**：見抜けばすぐ次のラウンドへ。踏みすぎ（4 回）はゲームオーバー（救済しない）。時間切れで見抜けなくても、本物を `itemGoal`（既定 3）個以上拾っていれば次へ。足りなければ取り逃がし。点数は次へ進むときだけ持ち越し。`Score` に `items`・`reason`・`round` を追加。結果画面の文言を 4 つに分けた（見抜いた／救済／取り逃がし／踏みすぎ）。結果画面の振り返りは `result-fake.js` に分離。
- **難しさ**：既定値を `crowdCount` 17（fps に影響しない範囲）・`clueSeconds` 24・`printStride` 1.3 に（模擬プレイヤー別シード 40 個で clear 約 0.55・spotted 約 0.4）。**模擬プレイヤーは足を動かさないので、速さとピントの引き換えは測定に入っていない**（T96 で対応中）。初期の焦点は足の位置の届く距離（5m）に丸められる。
- **UI**：診断と、ルール（トークン・部品・実装の決まり・分担）を `docs/ui-system-w1.md` にまとめ、見本 3 案から「B を土台＋C の足の目盛り」に決定（`docs/ui-mock-w1/`）。U3 とT97 まで実装済み。
- **跡の絵（T94・T95）**：靴型の足跡はやめ、潰れたウンコ（'smear'。`smear.js`）と結晶（'poop'）の 2 形。ユーザーの指示『犯人の足型は不要。だれかに踏まれたウンコか、そのままの形はあってよい』。
- **遊べる版**：バージョン 14（2026-12-13）。足跡・規則・調整を反映。
- **AI Studio の運用**：後述。調査の結果、AI Studio は実際に Node・ESLint・Vitest を実行して検証している。

## AI Studio の運用（重要）

- AI Studio（Gemini 4 Neon）は GitHub に **Push できない**。Sync は接続先が `main` のみで、ブランチを選べない。**「Push changes to GitHub」は押さない**（`planning/` が無いワークスペースから `main` に同期すると壊すおそれ。一度、`package.json`・`vite.config.js` の変更が溜まって止めた）。ブランチ `aistudio/w1` は作ってあるが、今は使えない。
- 運用：**ファイルの全文を回答に書かせ、ユーザーが添付（または貼付）で渡す** → 私が取り込む。プロンプトは `docs/aistudio-prompts-w1.md`（AIS-1〜5）と `docs/ui-system-w1.md` の 6 節。指示には「Push しない・ワークスペースの `package.json`・`vite.config.js` を変更しない・検証用の取得は再利用（`git pull`）・テストは対象だけ・1 タスクずつ」を入れる。
- **分担の原則**：AI Studio＝見た目の探索（HTML の見本）と、自己完結した新規ファイル（純粋関数＋テスト）。画面を撮れないので見た目の判定は私が行う。Haiku＝既存ファイルの書き換え・撮影・fps・検査の調整。指揮役＝保護ファイルの変更・トークンの値の決定・見た目の最終判定。
- 取り込みの注意：AI Studio のテストは添付されないことがある（その場合は私が書く）。コードは読んで確かめる（`footprints.js` の連続制限のアルゴリズムは正しかった）。コミットのスコープは `w1`（`AIS-1` などは commitlint で拒否される）。

## 注意（ライブウンコ４で分かったこと）

- `git push` は pre-push で全検査（lint・format・typecheck・deps・knip・dup・test）が走る。途中の不整合な状態（名前変更だけなど）のコミットは push できないので、まとめて整合させてから push する。`.md`・`.json`・`.html`（docs 配下）は prettier が検査する。
- ファイルの行数の上限：`src` は 220 行（architecture.test）、`test` は 400 行（eslint）。`sim.js`・`tune.test.js` は残りが少ない。新しい検査は新しいファイルに置く。
- `task.mjs start` は最後にコミットした状態から作業フォルダを作る。**型や定義の変更は、コミットしてから `start` する**。
- 作業者（Haiku）への指示には「自分以外のプロセスを止めない・セッションの道具を使わない」を必ず入れる。
- 作業者は報告に推測を混ぜる。画像は 1 枚だけ読み、見た目の判定は指揮役が行う。
- 難しさの目標は `tune-targets.json`（clearRate 0.6・spottedRate 0.4）。`npm run tune` は約 70 秒。

## 保留（ユーザーの判断待ち）

- 足の目盛りに、今の倍率（1.1 倍など）の数字も出すか（見本は位置だけ）。
- 潰れたウンコの絵の最終判断（遊んで見て）。
- 遊んでの感想（足の前後の操作が分かるか、ピントの上限が分かるか、ラウンドが進む感じ）。
- 「自分の靴」の絵に、候補図（`docs/footprint-candidates/`）の B・D のような図柄を取り入れるか（任意）。

## ライブウンコ３で進んだこと（2026-12-12）

- 速さ：仕上げの重ねを作り置き 1 枚にした（T69）。CPU 4 倍・DPR2 で 22→39〜45fps。FPS の計測は最大 3 秒（ユーザーの指示）。
- 群衆の壁際の張り付きを解消（T70。端 0.15m 以内 12.7%→3.4%）。難しさの既定値は据え置き（別シード 40 個で clear 0.625・spotted 0.375）。
- 音：測る道具（T71、`tools/sound-meter.mjs`）。試作 2 版目（`planning/sound-lab/`、設計 `sound-proto2-w1.md`）はユーザー評価「いいね」。ブラシは「FM のチープさ」で外した。ゲームへ組み込み済み（T72・T73：拾う音・3 層 BGM・ピンクノイズの環境音・圧縮器→軟クリップ）。残りの効果音も同じ方針で作り直し（T74。よける音は消した、残り秒は 5 秒から）。
- 聞き比べページ 2 版目：https://claude.ai/artifact/GXPmDwYkmawmkUgPePgsy4（作り直した効果音の WAV も載せた。WAV はリポジトリに入れていない）
- 素数の紋章：天井の照明を素数の差で並べ（T77）、通路の右の壁に星形 {p/q} の案内板（T78、seed で 5/2・7/3・11/4・13/5）。
- カーブ：半径 8m・横ずれでも実際の歩く速さ一定（T75）。壁の継ぎ目と幅木の段差を消した（T76）。
- 保留への回答（1Y 2Y 3Y 4N 5Y 6Y 7Y 8Y）：人のぬめる揺れ（T79）、拾う演出 第 1 段（T80）、HUD 18px・最初の 5 秒の案内・結果画面の偽物の振り返り（T81）、残り 10 秒の静けさ（T82）、調整パネルの日本語化と ?dev=0 の箱の削除、線路の溝・レール・枕木（T83）。人数は 11 のまま（4N）。BGM は合成のまま（7Y）。
- WebGL：`webgl-plan-w1.md`（3D で作って焼き、2D で置くインポスター方式を推奨）。次は S1 試作（人 1 体）。
- 難しさ：trailInterval 0.65→0.9→1.95（正しい透視と結晶の回転の後、別シード 40 個で clear 0.65・spotted 0.35）。
- 4 つの検討（素数のノイズ・ポスター・結晶・靴と判定）→ 実装：判定を靴の足裏の矩形に（T84、FOOTPRINT）、ポスター（T85、読めない文字と無意味標語）、壁のウラムの螺旋（T86）、結晶と回転（T87、itemSpin 既定 5 秒、模擬プレイヤーは見分け確率 p(itemSpin)）。
- **カメラを正しい透視に**（ユーザー判断「横が広がって自然」）：lateralScale 95→190、floorScale 448→304（目の高さ 1.6m）、horizonY 185→300。以前は横が半分に潰れ床の縦が伸びていた。見た目の調整 T88。見本 `mocks/camera-b/camAB.png`。
- 注意：作業者（Haiku）がセッション操作の道具（interrupt_session・send_message）を誤って呼んだことが 2 回あった（拒否済み）。指示文に「セッション操作の道具を使わない」を明記する。リポジトリが shallow だと task.mjs の状態判定が狂う（git fetch --unshallow で直る）。

## 1. ユーザーの好みと進め方

- 作業は **Haiku のサブエージェント** にさせる（明示の指示）。指揮役は設計・約束（保護ファイル）・検査・取り込み・画面確認・報告。
- 「検証して方向性を教えて」「ブレストして」は **実装しない**。案と推奨を返して、ユーザーの判断を待つ。
- 検証は要件に見合う重さで。**動画の書き出しなど重い検証はしない**（「周辺情報から組み立てれば良い、そんな大した要件ではない」と言われた）。
- 画面を揺らす演出は不可（酔う・スマホ向きでない）。人や物の形・動きは揺らしてよい。
- 決めつけず、提案は積極的に。ただし勝手に実装を広げない。

## 2. 決まっていること（ライブウンコ２で変わった点を含む）

- 遊び：駅の通路を進み、群衆から犯人を見抜き（ピント）、床のウンコの擬態物をよけ、本物を踏んで拾う。床の物はぼかさない。ぼけるのは人。
- **足の位置**：踏む判定とつま先の絵は「目の前 1.25m（＋前後 ±0.25m）」の床（src/core/foot.js、FOOT）。画面上は y≈543。以前は絵と判定が 1m ずれていた。
- **操作**：ゲーム画面をなぞる＝足を縦横に動かす（横は速度で滑らかに追従、縦は前後、離すと基準へ戻る）。操作域（下 1/4）の縦ドラッグ＝ピントリング（60px で焦点が e 倍）。キーは ←→ 横、W/S 前後、↑↓ とホイールはピント。
- **道幅** 6m（CORRIDOR -2.7〜3.3）。横移動は押している間ずっと滑らか（SIDESTEP の accel・follow・keySpeed）。
- **自分の図柄**：見下ろした靴（交互に前に出る足・接地の影、ぼけは最大 3px）。
- **人の振る舞い**（src/core/body.js の bodyPose、群衆と犯人に同じ規則）：ときどき立ち止まる・膝を曲げて腰を落とす・左右に傾く・呼吸。姿勢は peopleFps（既定 12）のコマ落とし。人には脚がある。犯人は目の前 CATCH_GAP より手前に来ない。
- **難しさの既定値**（npm run tune、別シード 40 個で clear 0.60・spotted 0.35）：crowdCount 11、trailInterval 0.65、bodyChaos 0.7、peopleFps 12、crowdWander 0.5。人の振る舞いで見抜きが難しくなり、人数が大きく減った。見た目の「群衆らしさ」が薄いと感じたら、人数を増やして別のつまみで難しさを戻す検討が要る（未確認）。

## 3. 検討中（ユーザーの判断待ち。実装していない）

- **音**：今の音も 3 案（Tone.js・plinkfx・自前改良）も「全部だめ。うるさい、心地よくない」。BGM は「点数に応じて雰囲気が変わる」想定。
  - 読む順：sound-review-w1.md（診断）→ sound-libs-w1.md（ライブラリと試聴）→ sound-ergonomics-w1.md（人間工学と設計規範。BGM は層を足す BG-1 推奨）→ sound-tech-survey-w1.md（最新の実装方法。技術より設計が効く）。
  - 指揮役の提案（返事待ち）：①音を測る道具を作り今の音を規範で採点 ②「基本は静か・環境音が主役・効果音は大事な出来事だけ・BGM は層で育つ」で、拾う音と 3 層 BGM の最小試作を作り聞き比べページ 2 版目 ③BGM の作り方（合成／素材／AI）は ② の後に決める。
- **見た目（ポリゴン）**：「美しいポリゴン（参考画像の考え方）」「もっと美しく有機的な形状」と言われた。poly-art-w1.md、organic-art-w1.md（Canvas 2D と three.js の試作。まだマネキン寄り）。指揮役の所感：手作業の曲線では届かない。光と色の設計＋作り込んだモデルが近道。方式（Canvas 2D／WebGL）は未決。
- **「ウ"ィ"エ"」**：ユーザーの仮説は「不快な揺れ・体を混乱させる動きが合う」。体の振る舞い（立ち止まる・かがむ・傾く・呼吸・コマ落とし）は実装済み（T67・T68）。形のぬめっとした呼吸やガタつき（wobble-w1.md の c・d）の追加は未決。
- **拾った物の見え方**：pickup-feedback-w1.md。第 1 段（床の輪・きらめき・+N の弾み・点数の数え上がり）→ 第 2 段（所持欄へ飛ぶ。種類の記録は types/state の変更が要る）。本物の種類を画面に出すと擬態の見分けがやさしくなる点が未決。
- **素数の模様**：prime-patterns-w1.md。指揮役の所感：床の地模様に薄く敷くと見えない。星形 {p/q}・ガウス素数の格子・フォード円を「紋章」として、ステージ n の素数 p で案内サイン・照明配置・扉絵・ピントリングに使う方が美しい。未決。
- **人の数と群衆らしさ**（上の既定値の注意）。

## 4. 残っている課題（小）

- CPU 4 倍遅延での fps は未再計測（人の脚・靴・リングを足した後）。
- HUD の文字の大きさ、最初の 5 秒の操作案内、結果画面の振り返り（screen-review-w1.md の残り）。
- 人が壁際に張り付く（separation が外へ押す）。未対応。
- ?dev=0 のとき「調整」の箱が空で残る（小さい）。

## 5. 進め方の約束

- push は作業ブランチにだけ。PR は作らない。既存アプリ（ルートの index.html・package.json・supabase）には触れない。
- 実在の駅名・鉄道会社のデザイン、既存作品の模倣、実在の商品名は使わない（参考画像も原理だけ）。
- タスクは `node tools/task.mjs validate|start|brief|check|finish`（planning/proto/w1 で）。担当が重なるタスクは depends で順序を付ける。作業者は `model: "haiku"`、指示文は brief の出力（ファイルに書いてパスを渡してよい）。
- 指示文に必ず「自分以外のプロセスを止めない・セッションの道具を使わない」。作業者がセッション作成の道具を呼ぼうとしたことが 2 回あった（拒否済み）。
- 保護ファイル（tasks/_protected.json：types.js・constants.js・state.js・update.js・tunables.js・foot.js・body.js・main.js など）は指揮役が変える。
- コミットは Conventional Commits、スコープ必須（タスク ID・w1・tooling・docs・deps）。
- `npm run verify`（約 50 秒、447 テスト）。`npm run tune -- --apply` で既定値を再調整（約 70 秒）。テストのタイムアウトは伸ばさない。

## 6. 主な文書（planning/）

これまで：game-goals.md／expert-review-w1.md／mimic-items-w1.md／sound-w1.md／screen-review-w1.md／difficulty-knobs-w1.md／design-refs-w1.md／color-mocks-w1.md／design-review-w1.md
ライブウンコ２：player-position-w1.md／player-figure-w1.md／poly-art-w1.md／organic-art-w1.md／pickup-feedback-w1.md／prime-patterns-w1.md／wobble-w1.md／sound-review-w1.md／sound-libs-w1.md／sound-ergonomics-w1.md／sound-tech-survey-w1.md。モックは planning/mocks/、試聴音は planning/sound-samples/。

## 7. 完了したタスク

T1〜T36、T38〜T68（T37 は取りやめ）。ライブウンコ２で T62（滑らかな横移動）、T63（踏む判定を足の位置へ）、T64（靴）、T65（操作の分割）、T66（ピントリング）、T67（立ち止まり）、T68（姿勢の描画）。
