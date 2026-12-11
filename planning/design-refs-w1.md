# W1 ピント試作：見た目づくりの参考リポジトリ集（GitHub）

- 作成日：2026-12-11
- 対象：`planning/proto/w1`（このファイルを書いた以外、リポジトリの中は変えていない）
- 取得物の置き場：`/tmp/claude-0/s/264036045157/scratchpad/design-refs/<owner>_<repo>/`（`git clone --depth 1`。コードは読んだだけで、実行・npm install・ビルドはしていない）
- 書き方：**【確認】** は clone したファイル（LICENSE・ソース）で確かめた事実。**【推測】** は自分の見立て（試作への効き方・重さの見積もり。実測はしていない）。
- 星の数・最終更新日は確かめていない。

## 0. 先に結論

- 最初に取り入れたいのは **(1) crowds-system-js の「切り分けて揺らす歩行＋色版の事前焼き」**、**(2) RampenSau の「色相をずらす明度の段階」**、**(3) javascript-racer の「指数フォグと区間の交互塗り」**（理由は 7 章）。
- 3 件とも MIT で、Canvas 2D のまま入り、毎フレームの負荷はほぼ増えない【推測】。
- 色は「明度の設計図（`palette.js` の `LUMA_BANDS`）を崩さずに色相だけを載せる」という現行方針（`organic-materials-w1.md` 2 章）と合うものを優先した。
- 流用してはいけないもの：javascript-racer の**画像と音楽**（README に、スプライトは旧作ゲームからの借り物、音楽はこの作品専用の許諾と明記）、Hextris（GPL-3.0）、webgbcam（独自の条件付きライセンス）。2048 は UI の考え方だけを参考にし、見た目は真似しない。

---

## 1. Canvas 2D の軽いぼけ・粒状感・色調補正（LUT）

### 1-1. flozz/StackBlur

- URL：https://github.com/flozz/StackBlur
- 見る場所：`src/stackblur.js` の `processCanvasRGBA`（185 行付近）、`processImageDataRGBA`（209 行付近）、`BlurStack`
- 何に効くか【推測】：`sprites.js` の絵づくりで `ctx.filter = blur()` が効かない端末の代わり。`screen-review-w1.md` 2.3 で既に候補に挙がっている。ぼけを作るのはキャッシュ生成時だけなので、毎フレームの負荷にはならない。
- ライセンス【確認】：`LICENSE-MIT.txt`（MIT、Mario Klingemann 原作）、`package.json` も MIT → **流用可**（著作権表示を残す）
- 重さ【推測】：CPU で画素を回すので、手前の大きな人（DPR 3 で数百 px 四方）では 1 枚数 ms かかりうる。キャッシュのミスが続くと焦点操作の直後に引っかかる。`ctx.filter` が使えるならそちらを優先し、こちらは代わりにとどめる。

### 1-2. kig/canvasfilters

- URL：https://github.com/kig/canvasfilters
- 見る場所：`filters.js` の `Filters.applyLUT`（229 行）、`Filters.createLUTFromCurve`（246 行）、`Filters.brightnessContrastLUT`（275 行）、`Filters.separableConvolve`（409 行）、`Filters.gaussianBlur`（546 行）
- 何に効くか【推測】：「トーンカーブを 256 要素の 1 次元 LUT（チャンネルごとの変換表）にして、画素に当てる」最小の実装。`grade.js` を合成モード（`color`・`soft-light`）だけでなく「カーブ」でも調整したくなったとき、**スプライトや床の質感タイルを焼くときに**チャンネルごとのカーブを掛ける形で使える。分離フィルタ（横→縦の 2 回）の書き方も `sprites.js` のぼけの理解に役立つ。
- ライセンス【確認】：README に「LICENSE: MIT」とあるが、LICENSE ファイルは無く、`package.json` にも license 欄が無い → **参考止まり**（数十行の考え方なので自分で書き直す）
- 重さ【推測】：`getImageData`／`putImageData` を全画面に毎フレーム掛けると重い（DPR 3 で約 300 万画素）。**焼くとき 1 回だけ**に限る。

### 1-3. meltingice/CamanJS

- URL：https://github.com/meltingice/CamanJS
- 見る場所：`src/lib/filters.coffee` の `curves`（328 行）・`channels`（274 行）・`noise`（226 行）・`gamma`・`sepia`、`src/core/calculate.coffee` の `bezier`（46 行、制御点からカーブを作る）。`dist/caman.full.js` の `vignette`（2633 行）・`rectangularVignette`（2664 行）・プリセット `vintage`（3105 行）・`lomo`（3124 行）・`crossProcess`（3178 行）
- 何に効くか【推測】：プリセットの中身が「白黒化→コントラスト→ノイズ→セピア→チャンネル加算→ガンマ→周辺減光」という**色調補正の順番の見本**になっている。白黒で作った絵に最後に色を載せるとき、`grade.js` に置く手順（どの順で何を掛けるか）を決める手がかりになる。ベジェで作るカーブは、明度の帯を崩さない色のカーブ設計にも使える。
- ライセンス【確認】：`LICENSE` は BSD 3 条項 → **流用可**（著作権表示と条件文を残す）。ただし CoffeeScript で古く、丸ごと入れるより**手順とカーブ計算だけを参考に**するのがよい【推測】。
- 重さ【推測】：画素単位の処理。全画面の毎フレームには向かない。焼くとき用。

### 1-4. meezwhite/p5.grain

- URL：https://github.com/meezwhite/p5.grain
- 見る場所：`p5.grain.js` の `applyMonochromaticGrain`（121 行）、`applyChromaticGrain`（164 行）、`textureOverlay`（359 行）、`textureAnimate`（305 行）
- 何に効くか【推測】：粒状感の 2 方式（画素を直接いじる方式と、ノイズ画像を重ねてずらす方式）の比較ができる。`post.js` は既に「128px のノイズ 4 枚を重ねる」方式で、後者と同じ考え方。色を入れたあと**白黒の粒（単色）にするか色の粒にするか**の判断材料になる（色の粒は有機的だが、擬態物の色の見分けを邪魔しうる）。`textureAnimate` の「重ねる位置を毎回ずらす」は、`post.js` のノイズ 4 枚を減らしたいときに使える。
- ライセンス【確認】：`LICENSE` は MIT（Joseph Miclaus, Gorilla Sun）→ **流用可**。ただし p5.js が前提なので、**関数の考え方を参考**にして素の Canvas に書き直す。
- 重さ【推測】：重ねる方式は軽い（`drawImage` 1 回）。画素の方式は重い。

### 1-5. mattdesl/glsl-film-grain

- URL：https://github.com/mattdesl/glsl-film-grain
- 見る場所：`index.glsl` の `grain()`（4 行〜）
- 何に効くか【推測】：フィルムの粒を「明るさに応じて粒の強さを変える」考え方。暗部と明部で粒の目立ち方を変えると写真らしくなる。Canvas 2D では、`post.js` のノイズを `overlay`／`soft-light` で重ねると似た効果が出る（明るさ中間で強く、白・黒で弱い）。
- ライセンス【確認】：`LICENSE.md` は MIT → **流用可**だが GLSL なので、Canvas 2D では**考え方の参考**。
- 重さ【推測】：Canvas 2D に移すなら合成モードを変えるだけで、負荷は今と同じ。

### 1-6. ShadowfaxRodeo/dither-me-this

- URL：https://github.com/ShadowfaxRodeo/dither-me-this
- 見る場所：`src/algorithms/ordered.js`（ベイヤー行列の秩序ディザ）、`src/data/threshold-maps.json`（しきい値表）、`src/algorithms/blue-noise.js`
- 何に効くか【推測】：`graphics-research-w1.md` の A9（ディザで階調の段差を消す）の実装例。色を入れたあと、天井や壁の**なだらかなグラデーションの縞（バンディング）**を消すのに、4×4 のしきい値表をパターンにして薄く重ねる。
- ライセンス【確認】：`license.txt` は MIT、`package.json` は ISC と食い違う → どちらも緩いので**流用可**だが、両方の表記を残すのが安全。しきい値表自体は数学的な定義なので自分で作れる。
- 重さ【推測】：表を `createPattern` にして 1 回重ねるだけなら軽い。

---

## 2. 一人称・疑似 3D の床・壁・遠近

### 2-1. jakesgordon/javascript-racer

- URL：https://github.com/jakesgordon/javascript-racer
- 見る場所：`common.js` の `Util.exponentialFog`（50 行）、`Util.project`（61 行）、`Render.segment`（240 行、区間ごとの台形と縁の帯）、`Render.fog`（327 行）、`Render.sprite`（294 行、遠近による拡大と `clipY` で丘の陰を切る）、`Render.rumbleWidth`／`laneMarkerWidth`（336 行）。`v4.final.html` の `render()`（329 行）と区間の色の交互（430 行の `rumbleLength`）
- 何に効くか【推測】：
  - `course-floor.js` は既に区間（0.5m 刻み）で床を塗っている。ここに**区間ごとの明暗の交互（目地のリズム）**と、**奥へ行くほど霧の色へ寄せる指数フォグ**を足すと、白黒のままでも奥行きが出る。色を入れたあとは霧の色が「空気の色」になり、画面の色調を一番安くまとめられる。
  - 人（`people.js`）にも同じ霧を薄く掛けると、ぼけ（焦点）とは別の「距離の手がかり」になる。ただし犯人の見分けを邪魔しない範囲に限る。
- ライセンス【確認】：コードは MIT（`LICENSE`、README）。**README に「音楽は購入した素材でこの作品専用」「スプライトは旧作ゲームから借りた仮の絵」と明記** → **コードの考え方だけ流用可。画像・音は絶対に持ち込まない。**
- 重さ【推測】：区間ごとの多角形 1 枚と、霧の帯 1 枚。今の `course-floor.js` と同程度の描画回数で入る。

### 2-2. andrew-lim/html5-raycast

- URL：https://github.com/andrew-lim/html5-raycast
- 見る場所：`raycaster.js` の `drawTexturedFloor`（542 行）・`drawTexturedCeiling`（573 行）、床までの距離の式の説明（479〜496 行のコメント：`floorDistance = eyeHeight * currentViewDistance / dy`）、`drawWallStrip`（445 行）
- 何に効くか【推測】：画面の行 `sy` から床までの距離を出す式の、図つきの説明。`graphics-research-w1.md` の B2（床の深度を行ごとに解析的に求めて床もぼかす）と、A7（床の質感を行単位で明るさを変えて描く）の裏付けになる。`perspective.js` の式と照らし合わせて読むとよい。
- ライセンス【確認】：LICENSE ファイルが無く、README・ソースにもライセンスの記載が無い → **参考止まり**（式の考え方だけ。コードは写さない）
- 重さ【確認＋推測】：この実装は画素ごとに床を貼る方式で、スマホでは重い（同種の実装で作者自身が遅いと書いている例もある）。**この試作では採らず、行（横帯）単位でまとめて塗る**のが妥当。

---

## 3. 群衆・歩く人のシルエット

### 3-1. dnomak/crowds-system-js

- URL：https://github.com/dnomak/crowds-system-js
- 見る場所：`index.html` の `bakeOne`（968 行、色相を差し替えた版を事前に焼く）、`rebakeVariants`（1028 行）、`drawPerson`（1384 行〜、横に薄く切った帯を歩行の位相の正弦でずらす：上下の弾み・胴の揺れ・頭の逆揺れ・脚の振り・着地のつぶれ・前傾）、`makePerson`（1065 行、人ごとの速さ・大きさ・歩調のばらつき）。README の「How it works」
- 何に効くか【推測】：
  - **`people.js` と `sprites.js` に最も直接効く**。静止した 1 枚絵を「腰の線」で上下に分け、横の帯ごとにずらすだけで歩いて見える。今の人は静止したシルエットなので、群衆が「生きている」感じが一番安く足せる。
  - 「人の種類 × 服の色」の数だけ絵を事前に焼いてキャッシュし、毎フレームは帯のコピーだけ、という作りが、`sprites.js` の「色の版（tint）をキャッシュのキーに入れる」設計とそのまま合う。
  - 歩調のばらつき（人ごとの位相と速さ）は、犯人だけ歩き方の癖を少し変える、といった**見抜きの手がかり**にも使える（ゲーム設計の判断が要る）。
- ライセンス【確認】：`LICENSE` は MIT → **コードの流用可**。ただし同梱の人物の PNG（`charachters/`・`sprites_sp1/`）は出所の記載がなく、**絵は持ち込まない**（自前のシルエットに手法だけ当てる）。
- 重さ【推測】：帯の数（例：8〜12）× 人数（19 人）の `drawImage`。1 フレームで数百回になるので、遠くの小さい人は帯を減らす（または揺れなし）にする。ぼけた絵を帯に切ると、帯の境目でぼけが切れる可能性がある → ぼけ済みの絵を切るより、**揺れを小さく（数 px）にとどめる**か、遠景は全体の弾みだけにする。

### 3-2. fukuchi/WalkingMotion

- URL：https://github.com/fukuchi/WalkingMotion
- 見る場所：`Walker.pde`（頭・肩・腰・腕・脚の関節位置を、0〜1 で回る位相から三角関数の組み合わせで出す）、`SillyWalker.pde`（係数を変えた変な歩き方）、`Runner.pde`
- 何に効くか【推測】：関節の位置を式で出すので、**プロシージャルに描く人（棒人間・楕円の組み合わせ）**を作るときの歩行の動きの元になる。今のシルエットを「胴・頭・脚 2 本」の簡単な部品に分けて描き直すなら、こちらの方が 3-1 より形が正確。犯人の歩き方の癖を係数で作るのにも向く。
- ライセンス【確認】：`LICENSE` は CC0 1.0 → **流用可**（表示義務なし）。Processing で書かれているので JS に書き直す。
- 重さ【推測】：関節の計算は軽い。ただし部品を毎フレーム描いてぼかすと、ぼけの絵のキャッシュが効かなくなる → **歩行の位相を 8 段階程度に量子化してキャッシュ**する必要がある。

---

## 4. 有機的な質感（紙・布・手描き・ノイズ）

### 4-1. jwagner/simplex-noise.js

- URL：https://github.com/jwagner/simplex-noise.js
- 見る場所：`simplex-noise.ts` の `createNoise2D`（111 行）、`createNoise3D`（201 行）。乱数関数を渡せる（種を固定できる）
- 何に効くか【推測】：床のしみ・擦れ、壁の汚れ、服のむら、擬態物（チョコ・カレー・どんぐり）の表面のむら。種を固定できるので、`tools/golden.mjs` のゴールデン画像比較と相性がよい。`screen-review-w1.md` でも挙がっている。
- ライセンス【確認】：`LICENSE` は MIT、ES module で配布 → **流用可**
- 重さ【推測】：生成は初回だけ（`post.js` と同じ方式）にすれば、毎フレームは 0。

### 4-2. mrdoob/texgen.js

- URL：https://github.com/mrdoob/texgen.js
- 見る場所：`src/TexGen.js` の `TG.FractalNoise`（267 行）、`TG.CellularNoise`（368 行）、`TG.VoronoiFractal`（516 行）、`TG.SineDistort`（748 行）、`TG.GradientMap`（899 行）、`TG.Posterize`（975 行）。部品を足し引きして 1 枚の質感を作る「プログラム」方式（`TG.Program`）
- 何に効くか【推測】：「ノイズ → 歪み → 明度の地図（GradientMap）」の組み合わせで、**床のテラゾー（石の粒）・コンクリートのむら・布の織り目**を手続きで作るときの見本。`GradientMap` は明度→色の対応表なので、白黒で作った質感に最後に色を載せる段階（`organic-materials-w1.md` 2.3）とそのまま対応する。セル状ノイズはチョコやどんぐりの表面の割れにも使える。
- ライセンス【確認】：`LICENSE` は MIT → **流用可**（古い書き方なので、必要な部品だけ書き直すのがよい）
- 重さ【推測】：画素単位の生成。初回だけ、小さめ（128〜256px）のタイルで作れば軽い。

### 4-3. paper-design/shaders

- URL：https://github.com/paper-design/shaders
- 見る場所：`packages/shaders/src/shaders/paper-texture.ts`（紙の質感：細かい粒・繊維・しわ・折り目・水滴をパラメータで混ぜる）、`grain-gradient.ts`、`image-dithering.ts`、`shader-utils.ts`（ハッシュ関数）
- 何に効くか【推測】：紙の質感を「粒（roughness）・繊維（fiber）・しわ（crumples）・折り目（folds）」の 4 層に分けて考える整理が、そのまま Canvas 2D の重ね方の設計図になる。結果画面（`result.js`）の背景や、HUD の地の「紙っぽさ」に向く。
- ライセンス【確認】：`LICENSE` と各パッケージの `package.json` は Apache-2.0 → 流用は可能だが、WebGL のシェーダーなので**考え方の参考**にとどめるのが現実的。流用するなら NOTICE とライセンス文を残す。
- 重さ【推測】：シェーダーそのものは Canvas 2D では動かない。Canvas 2D で真似るなら、各層を初回に 1 枚ずつ焼いて重ねる。

### 4-4. rough-stuff/rough（Rough.js）

- URL：https://github.com/rough-stuff/rough
- 見る場所：`src/renderer.ts`（線を 2 回ずらして描く・弓なりにする処理）、`src/fillers/`（斜線・点描などの塗り）、`src/canvas.ts`
- 何に効くか【推測】：手描き風の線と塗り。ゲーム域に使うと視認性を落とすので、**HUD の枠・操作案内の矢印・結果画面の丸印や下線**に限って使うと、白黒の画面に手の温かみが出る。`roughness`・`bowing` を小さく、種（seed）を固定する。
- ライセンス【確認】：`LICENSE` は MIT、ES module（`bundled/rough.esm.js`）→ **流用可**
- 重さ【推測】：線を描くたびに乱れを計算するので、**静的な部品は初回に焼く**。結果画面は 1 回描画で足りる（`graphics-research-w1.md` A3）。

### 4-5. steveruizok/perfect-freehand

- URL：https://github.com/steveruizok/perfect-freehand
- 見る場所：`packages/perfect-freehand/src/getStroke.ts`（20 行）、`simulatePressure.ts`、`getStrokeOutlinePoints.ts`
- 何に効くか【推測】：点の列から「筆圧で太さが変わる筆の輪郭」を作る。指でなぞる案内（最初の 5 秒の指の絵の軌跡）、結果画面で犯人を丸で囲む演出、擬態物の輪郭の手描き感に使える。
- ライセンス【確認】：`LICENSE` とパッケージの `package.json` は MIT → **流用可**
- 重さ【推測】：輪郭の計算は点の数に比例して軽い。`Path2D` で塗るだけ。

---

## 5. 縦画面モバイルの HUD・操作案内・結果画面

### 5-1. KilledByAPixel/LittleJS

- URL：https://github.com/KilledByAPixel/LittleJS
- 見る場所：`src/engineInput.js` のタッチ処理（507 行〜の `touchGamepad*`、`inputIsTouchMouseEvent` 156 行）、`vibrate`（431 行）、`src/engineSettings.js` の `touchGamepadAlpha = .3`（429 行）・`touchGamepadDisplayTime = 3`（436 行、触らないと消える時間）・`setTouchGamepadFloating`（974 行、指を置いた所に操作部が出る）
- 何に効くか【推測】：`screen-review-w1.md` 1.5 の「最初の 5 秒だけ操作案内を出し、操作したら消す」の作り方の見本。**半透明（0.3）で出し、数秒触らなければ消える**、**指を置いた位置を基準にする（浮動）**、**振動は対応端末だけ**、という 3 点は `hud.js` と `gestures.js` に移しやすい。
- ライセンス【確認】：`LICENSE` と `package.json` は MIT → **流用可**。ただしエンジン全体なので、**該当部分の考え方だけ**を取り入れる。
- 重さ【推測】：案内の描画は数個の円と文字。軽い。

### 5-2. gabrielecirulli/2048

- URL：https://github.com/gabrielecirulli/2048
- 見る場所：`js/html_actuator.js` の `updateScore`（106 行、加点の数字が浮いて消える）・`updateBestScore`（123 行）・`message`（127 行、終了の重ね表示）、`js/local_storage_manager.js` の `getBestScore`／`setBestScore`（43・47 行、localStorage が使えないときの代わりあり）、`style/main.scss` の `.score-addition`（95 行）とアニメーション
- 何に効くか【推測】：`result.js`（結果画面）と `screen-review-w1.md` 1.5 の「自己ベスト（localStorage）・すぐやり直し」の最小の見本。**加点が数字として浮いて消える小さな気持ちよさ**、**終了は画面の上に半透明を重ねて盤面を見せたまま**、**やり直しのボタンは 1 つ**、という作り。localStorage が無い環境（プライベートモード）で落ちない書き方も参考になる。
- ライセンス【確認】：`LICENSE.txt` は MIT → コードは流用可。ただし**見た目（色・字体・タイルの意匠）は有名作のものなので真似しない**。UI の振る舞いだけ参考。
- 重さ【推測】：DOM と CSS の作り。Canvas の試作では、結果画面を 1 回描いて止める形に置き換える。

### 5-3. picosonic/js13k-2021-mobile

- URL：https://github.com/picosonic/js13k-2021-mobile
- 見る場所：`main.js` の自己ベストの保存（411 行・866 行付近、`localStorage`）、README の「縦画面に最適化」「完了時の紙吹雪」、`devdiary/diary.md`（縦画面対応の試行の記録）
- 何に効くか【推測】：13KB 制限の小さなゲームで、縦画面・タッチ・デスクトップ両対応・自己ベスト・完了演出を揃えた例。作業日誌に、端末の画面比への対応で悩んだ記録がある（`screen-review-w1.md` の結論 1「端末ごとの画面の大きさへの対応」の参考）。
- ライセンス【確認】：`LICENSE` は MIT → 流用可だが、**作りの参考にとどめる**（見た目の質は本作の目標より低い）。
- 重さ【推測】：軽い。

---

## 6. 白黒から色へ：パレットの作り方・配色の道具

### 6-1. meodai/rampensau

- URL：https://github.com/meodai/rampensau
- 見る場所：`src/core.ts` の `generateColorRamp`（48 行。開始の色相・色相の回転量・彩度と明度の範囲と緩急の関数を指定）、`src/colorUtils.ts` の `colorToCSS`（205 行、`oklch` で出力できる）、`colorHarmonies`（56 行）、`uniqueRandomHues`
- 何に効くか【推測】：**明度を段階的に変えながら、色相を少しずつ回す**（暗い所は寒色・青紫寄り、明るい所は暖色・黄寄り）という、有機的に見える配色の定番をそのまま式にしたもの。`palette.js` の `LUMA_BANDS`（役割ごとの明度の帯）に対して、「帯の中の明度 → 色」の対応表を作る道具として使える。`oklch` で出せるので、明度（L）を固定したまま色相だけ動かしやすい＝**白黒の段差を保ったまま色を載せる**という方針と合う。
- ライセンス【確認】：`LICENSE` は MIT、ES module 配布 → **流用可**。実行時に入れずに、**`tools/` で表を作って `palette.js` に数値で書き込む**使い方なら、ゲーム側の依存は増えない。
- 重さ【推測】：0（事前計算）。

### 6-2. meodai/fettepalette

- URL：https://github.com/meodai/fettepalette
- 見る場所：`src/index.ts` の `generateRandomColorRamp`（275 行。基準色から明るい側・暗い側の段階を、HSV 空間の曲線に沿って作る。`tintShadeHueShift` で明暗側の色相のずれを指定）、`pointOnCurve`（198 行）
- 何に効くか【推測】：「基準色 1 つ → 影色・中間・光の色」を作る。擬態物ごと（宝石・チョコ・カレー・どんぐり）に基準色を決め、影と光の色をこれで出す。`item.js`・`item-windows.js` の色付けの段階で使う。
- ライセンス【確認】：`LICENSE` は MIT → **流用可**（6-1 と同じく `tools/` で使う）
- 重さ【推測】：0（事前計算）。

### 6-3. meodai/poline

- URL：https://github.com/meodai/poline
- 見る場所：`src/index.ts` の `Poline` クラス、`pointToHSL`（24 行）・`hslToPoint`（65 行）・`randomHSLPair`（89 行）。色の「錨（アンカー）」を 2〜3 個置き、その間を曲線でつなぐ
- 何に効くか【推測】：場所ごとの空気の色（ホーム・連絡通路）を 2 点の錨で決め、その間を段階でつなぐ。`grade.js` の `THEME`（色相 1 つ）を「区間ごとに 2 色の間を移る」形に広げるときの設計の参考。
- ライセンス【確認】：`LICENSE` は MIT → **流用可**
- 重さ【推測】：0（事前計算）。

### 6-4. Evercoder/culori

- URL：https://github.com/Evercoder/culori
- 見る場所：`src/deficiency.js` の `filterDeficiencyProt`／`Deuter`／`Trit`（185〜189 行、色覚の多様性の見え方の模擬）、`src/index.js` の `wcagContrast`・`wcagLuminance`（153 行）、`src/clamp.js` の `clampChroma`・`toGamut`（117・190 行、表示できる色の範囲へ戻す）、`differenceCiede2000`（色差）
- 何に効くか【推測】：色を入れたあとの**検査**用。(1) 本物と偽物（ウンコ版）の擬態物が、色覚の型によっては区別できなくならないか、(2) HUD の文字と地のコントラスト、(3) `oklch` で作った色が sRGB からはみ出さないか、を `tools/` で自動検査する。`screen-review-w1.md` でも `tools/` 用として挙がっている。
- ライセンス【確認】：`LICENSE` は MIT → **流用可**（`tools/` で使う。実行時には入れない）
- 重さ【推測】：0（検査用）。

---

## 7. 最初に取り入れたい 3 件

1. **dnomak/crowds-system-js（3-1）**：群衆が今いちばん「止まった切り絵」に見える部分で、ここが動くと画面全体が生きる。手法（腰の線で上下に分けて帯をずらす、色の版を事前に焼く）が `people.js` と `sprites.js` の現行設計（ぼけ済みの絵のキャッシュ、tint をキーに入れる）にそのまま乗る。MIT で、Canvas 2D の `drawImage` だけで済む。絵は持ち込まず、自前のシルエットに当てる。注意は、帯の数を距離で減らすことと、焦点を合わせたときに帯の境目が見えないか確かめること。
2. **meodai/rampensau（6-1）**：色を入れる段階の土台になる「明度 → 色」の表を、`LUMA_BANDS` を崩さずに作れる。暗部を寒色、明部を暖色へ少し回すだけで「有機的」に寄る。`tools/` で表を作って数値で書き込めば、ゲームの実行時の依存と負荷は 0。白黒のうちに表だけ作っておき、`THEME.saturation` を上げる日に差し替えられる（`organic-materials-w1.md` 6 章の準備方針と同じ考え方）。
3. **jakesgordon/javascript-racer の指数フォグと区間の交互塗り（2-1）**：`course-floor.js` は既に 0.5m 刻みの区間で床を描いているので、`exponentialFog` の式 1 行と区間の明暗の交互を足すだけで奥行きが増す。色を入れたあとは霧の色が「その場所の空気の色」になり、`grade.js` の全画面合成より安く、奥ほど色が溶ける自然な見た目になる。人のぼけ（焦点）とは別の距離の手がかりなので、ゲームの見抜きを邪魔しない強さに抑える。コードは MIT、**画像と音楽は使わない**。

（次点：StackBlur（1-1）は `ctx.filter` が効かない端末の保険として重要だが、`screen-review-w1.md` で既に挙がっているため、新しく取り入れる 3 件からは外した。）

---

## 8. 取ったが採らないもの・注意

| リポジトリ                                          | 理由【確認】                                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hextris/hextris                                     | `LICENSE.md` は GPL-3.0。流用すると本作全体に GPL の条件がかかる。clone はしたが報告の対象外                                                            |
| Lana-chan/webgbcam                                  | 独自の条件付きライセンス（反ファシズム・反資本主義の条件を加えた改変 MIT）。利用条件が利用者の属性に依存するため使わない。ディザの考え方は 1-6 で足りる |
| jakesgordon/javascript-racer の `images/`・`music/` | README に、スプライトは旧作ゲームからの借り物、音楽はこの作品専用の許諾と明記。コード以外は使わない                                                     |
| dnomak/crowds-system-js の人物 PNG                  | 出所の記載なし。手法だけ使う                                                                                                                            |

## 9. 未確認のこと

- 各リポジトリの星の数・最終更新日（確かめていない）。
- 3-1 の帯ずらしを、ぼけ済みの絵に掛けたときに境目が見えるか（実機で確認が要る）。
- 6-1・6-2 で作った色が、擬態物の本物と偽物の見分けを崩さないか（6-4 の検査を通してから決める）。
- 1-2 の canvasfilters は README に MIT とあるが LICENSE ファイルが無い。流用する場合は作者に確認するか、自分で書き直す。
