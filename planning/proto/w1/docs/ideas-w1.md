# 検討中のアイデアと、AI Studio・サブエージェントへの指示（ライブウンコ７）

作成日: 2026-12-13。前提：1 ラウンド 90 秒、残り 30 秒から「犯人を指名」モード（`designateSeconds` 30。0 で従来）。
共通の約束は `docs/aistudio-prompts-w1.md` の AIS-1〜10 と同じ（日本語コメント・ESLint の複雑さ 10・色や字の直書きなし・画面を揺らさない）。
**サブエージェントに渡すときの必須文**：「`git stash`・`git checkout`・`git add`・`git commit`・`git push` をしない／自分以外のプロセスを止めない／セッション操作の道具を使わない／スクラッチのファイル名は固有にする（担当名を付ける）」。担当ファイルは重ならないよう下の表のとおりに分ける。

## 検討中のアイデア（ユーザーの判断待ち）

| #   | アイデア                                                                   | ねらい                             | 担当           |
| --- | -------------------------------------------------------------------------- | ---------------------------------- | -------------- |
| A   | ピントの「合い具合」ヒント（犯人まで 5m 以内のとき、ずれを 3 段で示す）    | 「ピントがわかりづらい」を直接解く | AIS-12 → SA-4  |
| B   | 指名モードの見た目の確定（枠・確定ボタン・案内帯）                         | いまは仮の見た目                   | AIS-11         |
| C   | 結果画面で正解を見せる（指名の正誤・犯人の靴底の欠け）                     | 指名の納得感                       | AIS-13 → SA-5  |
| D   | 横断者を横向きに描く・横断者の足音                                         | 見た目と音のずれ                   | AIS-14・SA-1   |
| E   | 横道の口と横断者の位置合わせ                                               | 口のない壁から人が湧かない         | SA-2（了解後） |
| F   | 90 秒・指名ルールでの難しさ再調整（`stepLimit`・`itemGoal`・`crowdCount`） | 下の検証結果：生き残りが主な壁     | SA-3           |
| G   | ラウンドが進むほど指名の時間を短くする（30→20→15 秒）                      | 後半の緊張                         | AIS-15         |

## 検証結果（`node tools/designate-check.mjs 40 <focusRate>`・40 シード）

- 従来（見抜き満了で即クリア）：クリア 12（focusRate 0）／24（0.5・1）。見抜きの満了は中央値 25〜33 秒で起きる。
- 指名ルール：クリア 9〜11。ただし**失敗のほとんどが「踏みすぎ」**（30/40）。従来は見抜いた時点で終わるので踏む時間が短い。指名ルールは 90 秒ずっと生き残る必要がある。
- 生き残った人だけで見ると：当てずっぽうは約 10%（1/17 の見込み）、気づいていれば 9/9 〜 11/11 が当たる。**指名そのものは機能している**。
- 示唆：指名ルールの難しさの主因は踏まない力。人が遊んだ感想で決める（F）。

---

## AIS-11　指名モードの見た目（見本 HTML・白黒）

読むファイル：`planning/proto/w1/src/render/designate.js`（今の仮の見た目）、`src/render/ui-tokens.js`、`docs/ui-system-w1.md`

```
あなたは HTML と Canvas 2D の JavaScript で、見本を 1 つ作ります。接続済みの GitHub リポジトリ desirelabo/unc9 の planning/proto/w1 の src/render/designate.js と src/render/ui-tokens.js、docs/ui-system-w1.md を読んでから始めてください。
【作るもの】docs/ui-mock-w1/designate-preview.html（単独で開ける 1 ファイル。外部通信なし）。390×844 の画面に、人が 6 人並ぶ場面（四角と丸で作った仮の人でよい）を描き、次の 4 状態を並べて見せる：
 1. 指名モードに入った瞬間（残り 30 秒。案内帯「犯人だと思う人をタップ」）
 2. 1 人を指名した状態（その人を囲む枠。「確定」ボタンが押せる見た目）
 3. 確定した状態（「確定した。あと N 秒で判定」。ボタンは消える）
 4. 残り 10 秒以下で反転する（既存の HUD の反転と同じ規則）
【条件】白・黒・灰のみ。色は ui-tokens.js の名前だけを使う。画面を揺らさない。確定ボタンは親指で押せる大きさ（高さ 48px 以上）で、操作域（下 1/4＝y 633 以降）には置かない。枠は人の絵の上に重ねても、人の顔や足元の靴を隠しすぎない。
【返してほしいもの】HTML の全文と、設計メモ（日本語 5 行以内）。
```

## AIS-12　ピントの合い具合ヒント（純粋関数＋見本）

読むファイル：`src/core/sim.js` の `clueGain`、`src/core/constants.js` の `CLUE`・`FOCUS`、`src/render/ui-layout-hud.js`（ピントのリング）

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、純粋関数を 1 ファイルと見本 HTML を作ります。接続済みの GitHub リポジトリ desirelabo/unc9 の planning/proto/w1 の src/core/sim.js（clueGain）・src/core/constants.js（CLUE・FOCUS）・src/render/ui-layout-hud.js を読んでから始めてください。
【背景】ゲームはカメラのピントを合わせて犯人の靴底の欠けを見抜く。犯人が目から CLUE.range（5m）以内にいて、|1/犯人の距離 − 1/焦点| が CLUE.maxDiopter（0.06）以下のあいだ「見抜き」が貯まる。ユーザーから「ピントの合わせ方・合っているかがわかりづらい」と言われた。
【作るもの】src/core/focus-hint.js と test/focus-hint.test.js
 export function focusHint(q)：q = { dz: number | null（見えている犯人までの距離。見えない・5m より遠いなら null）, focus: number }。戻り値 { band: 'none' | 'far' | 'near' | 'on', direction: -1 | 0 | 1, error: number }。
  - none：dz が null。far：ずれ（ディオプター）が 0.06 の 4 倍超。near：0.06 の 1〜4 倍。on：0.06 以下。
  - direction：もっと遠く（焦点を上げる）なら 1、近く（下げる）なら -1、on なら 0。
  - error：|1/dz − 1/focus|。
 ヒステリシスは持たない（純粋関数）。入力を書き換えない。
 テスト：各境界（0.06 ちょうど・4 倍ちょうど）、direction の符号、dz が null、dz <= 0。
【見本】docs/ui-mock-w1/focus-hint-preview.html：ピントのリング（縦の目盛り）の横に、帯（none/far/near/on）に応じた表示を 4 つ並べる。白黒のみ。「合っている」は一目でわかり（反転など）、「もっと遠く／近く」は矢印で示す。点滅は 1 秒に 2 回以下。画面を揺らさない。
【返してほしいもの】ファイル 3 つの全文と設計メモ（日本語 5 行以内）。
```

## AIS-13　結果画面で正解を見せる（見本 HTML・白黒）

読むファイル：`src/render/ui-layout-result.js`、`src/render/result.js`、`src/core/types.js`（`Score`・`Player.pick`）

```
あなたは HTML と Canvas 2D の JavaScript で見本を作ります。接続済みの GitHub リポジトリ desirelabo/unc9 の planning/proto/w1 の src/render/ui-layout-result.js と result.js、src/core/types.js を読んでから始めてください。
【背景】結果画面は「見抜いた（次へ）」「取り逃がし」「踏みすぎ」の 3 種。新ルールでは、指名した人が犯人なら次へ、違えば「取り逃がし」になる。
【作るもの】docs/ui-mock-w1/result-designate-preview.html（単独 1 ファイル）。次の 4 状態を並べる：
 1. 正解（指名した人＝犯人。犯人の靴底の欠けの絵を見せる）
 2. 不正解（指名した人と本当の犯人を並べ、本当の犯人に「犯人」の印。靴底の欠けの絵）
 3. 指名しなかった（時間切れ）
 4. 踏みすぎ（既存どおり。指名の話は出さない）
【条件】白黒灰のみ・既存の結果画面の字と配置の規則を守る・誤タップ防止の 0.8 秒は変えない・責める言い方をしない（「次は見つかる」のような軽い口調）。靴底の欠けは手描きの簡単な形（円の一部が欠けた靴底）。
【返してほしいもの】HTML の全文と、設計メモ（日本語 5 行以内）。
```

## AIS-14　横向きに歩く人（見本 HTML・白黒）

読むファイル：`docs/sprite-mock-w1/people-back.html`（後ろ姿の見本）、`src/render/person-pose.js`

```
あなたは HTML と Canvas 2D の JavaScript で見本を作ります。接続済みの GitHub リポジトリ desirelabo/unc9 の planning/proto/w1 の docs/sprite-mock-w1/people-back.html と src/render/person-pose.js を読んでから始めてください。
【背景】横断歩行者は、通路を左右に横切る。今は後ろ姿のまま横にすべるだけで、向きも脚の振りも進行方向に合っていない。ゲームの人は 100px 前後なので細部は見えない。
【作るもの】docs/sprite-mock-w1/people-side.html（単独 1 ファイル）。people-back.html の 8 人（髪型・コート丈・かばんで見分ける）を、右向き・左向きの横向きで、歩きの 4 コマ（脚の入れ替わり）ずつ描く。100px と 40px の実寸の並びも付ける。
【条件】白黒灰のみ。シルエット・髪型・かばんの差で 8 人が見分けられる。左向きは右向きの鏡像でよい（かばんの持ち手の側だけ注意）。腕は体に添えた簡単な形でよい。
【返してほしいもの】HTML の全文と、設計メモ（日本語 5 行以内）。
```

## AIS-15　ラウンドが進むほど指名の時間を短くする（純粋関数）

読むファイル：`src/core/ramp.js`、`test/ramp.test.js`、`src/core/designate.js`

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、既存の純粋関数 rampTunables（src/core/ramp.js）に項目を 1 つ足します。接続済みの GitHub リポジトリ desirelabo/unc9 の planning/proto/w1 の src/core/ramp.js・test/ramp.test.js・src/core/designate.js を読んでから始めてください。
【変えること】ラウンドが 1 つ進むごとに designateSeconds を 2 秒ずつ減らす（基準が 0＝指名なしのときは触らない）。下限は 12 秒。RAMP の定数に名前を付けて足す。範囲は TUNABLE_RANGES（0〜60）に収める。他の項目の結果は変えない。describeRamp（あれば）の説明文にも「指名の時間が N 秒に」を足す。
【テスト】基準 30 で 1 面＝30、2 面＝28、10 面＝12（下限）、基準 0 は常に 0、他の項目が今までと同じ、入力を書き換えない。
【返してほしいもの】変更した全ファイルの全文と、設計メモ（日本語 3 行以内）。
```

---

## サブエージェント向け指示

共通の頭書き（毎回つける）：

```
あなたは W1「ピント」(planning/proto/w1) の作業者です。リポジトリは /home/user/unc9、ブランチは変えない。
禁止：git stash・git checkout・git add・git commit・git push／自分以外のプロセスを止める／セッション操作の道具／共有のスクラッチファイルの上書き（ファイル名に担当名を付ける）。
触ってよいのは【担当ファイル】だけ。終わったら `npm run verify:quiet` が全部 ✓ になるのを確かめ、変えたファイルと検査の結果を日本語で報告する。コメントは日本語。モデル名はどこにも書かない。
先に docs/ideas-w1.md の「検証結果」と src/core/designate.js を読む。
```

### SA-1　横断者の足音（案 D）

【担当ファイル】`src/audio/mix.js`、`test/audio-mix.test.js`

```
src/audio/mix.js の足音の集計は state.people だけを数えるので、横断者（state.crossers、省略時は空）が無音になっている。state.crossers も、近い人ほど大きく数えに入れる。ただし人の群れの音を支配しないよう、横断者の寄与は群衆の 1 人分と同じ重みにする。テスト：crossers 省略時は今と同じ結果、crossers を足すと足音の量がわずかに増える、遠い横断者は寄与が小さい。
```

### SA-2　横道の口と横断者の位置合わせ（案 E。ユーザーの了解後に投げる）

【担当ファイル】`src/render/side-opening.js`・`test/side-opening.test.js`（`docs/aistudio-imports/*.txt` から戻す）、`src/render/walls.js`、`src/core/crossing.js`、`test/crossing-sim.test.js`、`test/walls.test.js`

```
docs/aistudio-imports/side-opening.js.txt と side-opening.test.js.txt を src/render/side-opening.js と test/side-opening.test.js に戻してつなぐ。口は左右の壁ごとに 12〜20m 間隔（seed で決める）に置く。横断者は直近の口から出す（crosserStart に渡す奥行きを口の位置に丸める）。口は walls.js で描き、sideOpeningShapes に透視投影の関数を渡す。テスト：横断者の出る奥行きは必ず口の位置に一致する／口の間隔が 12〜20m に収まる／同じ seed で同じ配置。深さの丸めで横断者の出現数（crossRate）が変わらないこと。
```

### SA-3　90 秒・指名ルールの難しさ再調整（案 F）

【担当ファイル】`tools/designate-check.mjs`、`tools/tune-targets.json`、`src/core/constants.js`（`stepLimit`・`itemGoal`・`crowdCount` の既定の 1〜2 行だけ）、`test/tune*.test.js`（golden のみ）

```
node tools/designate-check.mjs 60 0.5 で、指名ルールのクリア率が 0.4〜0.6 になる stepLimit・itemGoal・crowdCount の組み合わせを探す（1 つずつ動かし、各 60 シード。重い tune は使わない）。踏みすぎが失敗の大半なので、stepLimit（3 を 4・5 に）と itemGoal（3 を 2 に）から試す。結果を表で報告し、推奨の既定を 1 つ示す。constants.js の変更は、推奨が確定してから最小限に。変更した場合は、影響を受ける golden を理由つきで更新する。
```

### SA-4　ピントの合い具合ヒントの接続（案 A。AIS-12 の取り込み後）

【担当ファイル】`src/core/focus-hint.js`・`test/focus-hint.test.js`（AIS-12 から）、`src/render/hud-model.js`、`src/render/ui-layout-hud.js`、`test/hud-model.test.js`、`test/ui-layout-hud.test.js`

```
AIS-12 の focusHint を、HUD モデルに hint（band・direction）として加え、ピントのリングの横に表示する。見えない犯人の距離は、プレイヤーが知らないはずの情報を漏らさないよう、人に隠れていない（tools/tune-vis.mjs の考え方）ときだけ渡す。漏らす懸念があれば報告して止まる。点滅は 1 秒に 2 回以下。
```

### SA-5　結果画面で正解を見せる（案 C。AIS-13 の取り込み後）

【担当ファイル】`src/render/ui-layout-result.js`、`src/render/result.js`、`test/ui-layout-result.test.js`、`test/result.test.js`

```
AIS-13 の見本に従い、結果画面に指名の正誤を出す。必要な値（指名した人の id・犯人の id）は state.player.pick と state.people から読む。core は変えない。
```

### SA-6　UI・デザインの最新の外部情報の調査と提案（案 H）

【担当ファイル】`docs/ui-research-w1.md`（新規。ほかは触らない）

```
W1（縦画面スマホ・白黒・Canvas 2D の一人称ゲーム。ピントを合わせて犯人を見抜き、残り 30 秒で犯人を指名する）の UI とデザインについて、最新の外部情報を調べて提案をまとめる。WebSearch で複数の検索を同時に出し、出典（URL と日付）を必ず付ける。古い情報（2 年以上前）や出典のない主張は採らない。
調べる項目：(1) モバイルゲームの HUD・親指操作域の最新の指針（片手操作・タップ目標の大きさ）(2) 白黒・低彩度・グレースケールのゲームの視認性とコントラストの設計 (3) 「選んで確定する」操作（指名・確認）の誤タップ防止と気持ちよさ (4) ピントやぼけを遊びにするゲームのフィードバック設計 (5) アクセシビリティ（色に頼らない・動きの少なさ・字の大きさ）(6) 縦長 Canvas の字体・文字描画の最新の工夫。
出力：docs/ui-research-w1.md に、項目ごとに「分かったこと（出典つき）」「W1 に当てはめた具体案（実装の大きさ：小・中・大）」「やらない方がよいこと」を書く。最後に、効果が大きく実装が小さい順に上位 5 つの提案を表にする。実装はしない（調査と提案だけ）。ユーザーの個人情報や、プロジェクトの内部の詳しい中身を検索語に入れない。
```
