# W1「ピント」引き継ぎメモ（2026-12-12・ライブウンコ３へ）

次のスレッドはこのメモから始める。**返答は必ず日本語で書くこと**（ユーザーから何度も指摘あり）。
作業はこのブランチの最新から始める：`claude/adoring-planck-gji24a`（ライブウンコ２の作業はすべてここに push 済み）。
遊べる版（アーティファクト）：https://claude.ai/artifact/QXAU43oFaustiyZYQ4e5RY（slug be78560f-43f7-43f8-8894-68ddb80bca37。変えたファイルだけ publish_files で差し替える）。
音の聞き比べページ：https://claude.ai/artifact/Msn5593BKCYg7HXruHBGWA（ユーザーの評価は「全部だめ」）。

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
