# AI Studio 用プロンプト（確定版）

作成日: 2026-12-12　元の検証は `docs/aistudio-tasks-w1.md`（このファイルが最新。AIS-2 は Q2 の回答で作り直した）

## 確定した判断

- **Q1**：足を前へ出すと速く進み、ピントが遠くまで届く。ゆっくりだと遅く、近くまでしか届かない。遠くの犯人にピントが合わず見抜けなければ取り逃がし（失敗）。
- **Q2**：床の跡は「ウンコそのもの」か「ウンコを踏んだ足跡」の 2 形。**どちらも踏んだらアウト**（今のウンコと同じ罰：減速＋踏んだ回数が増える）。無害な足跡はない。
- **Q3**：見抜いたら次のラウンド。見抜けなくても本物を 3 個以上拾っていれば次へ。3 個未満はゲームオーバー。踏みすぎ（4 回）は救済しない。点数は次へ進む時だけ持ち越し、ゲームオーバーで 0。

## 投げる順序

4 つとも独立（互いのファイルを使わない）なので、順不同で並行して投げてよい。AI Studio は GitHub に接続済みなので、ファイルを貼る必要はない。各指示文の【読むファイル】をリポジトリから読ませる。返ってきた「全文」（または AI Studio が作ったブランチ）を私に渡してください。取り込みと `verify:quiet`、画面確認、`sim.js` などへの接続は私が行う。

---

## AIS-1　手がかり（湯気・ハエ・曇り）を、足の位置より手前から描く

読むファイル（リポジトリ内、`planning/proto/w1/` から）：`src/render/crystal.js`、`src/render/item.js`、`test/crystal.test.js`

```
あなたは Canvas 2D の JavaScript（ES モジュール、JSDoc 型つき）のコードを直します。接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、src/render/crystal.js・src/render/item.js・test/crystal.test.js を読んでから始めてください。ブラウザゲームの床にある「結晶」の絵の仕組みの不具合を 1 つだけ直してください。他は変えないでください。

【不具合】
結晶には本物と擬態（ウンコ）があり、擬態にだけ見分けの手がかり（湯気・ハエ・曇り）があります。手がかりは「近距離の段（stage 'near'）」でしか描かれません。段は画面上の大きさ size [px]（= 56 / 奥行き[m]）から levelOf(size) で決まります。今は size が 48px 以上（奥行き約 1.17m 以内）でないと near になりません。しかしプレイヤーが踏む位置は奥行き 1.25m なので、手がかりを読める前に物を踏んでしまい、手がかりが実質ありません。

【直してほしいこと】
1. crystal.js の levelOf の閾値を変え、size が約 22px 以上（奥行き約 2.5m 以内）で near の段（level 64 以上）になるようにする。
   - 新しい対応：size < 10 → 12（far）、size < 22 → 32（mid）、size < 96 → 64（near）、それ以外 → 128（near）。
   - 数値は定数（例 NEAR_PX = 22, MID_PX = 10, CLOSE_PX = 96）として名前を付けて先頭に置く。
   - stageOfLevel は今のまま（12 は far、32 は mid、それ以外は near）。
2. far（size 10px 未満）では、本物と擬態が同じ絵（手がかりなし）である今の約束は保つ。mid でも同じ絵のまま。
3. 画面上の size が 22〜48px の near は、level 64 の絵を縮めて使うことになる。このとき手がかり（湯気・ハエ・曇り）が小さくても判別できるよう、paintFake の中の描画寸法（半径・線幅）が size に比例して小さくなりすぎないかを確認し、必要なら最小の大きさ（実画素）を下回らないようにクランプする。クランプしたら理由をコメントに書く。
4. 作り置きの絵の総数（種類 4 × 本物/擬態 2 × コマ 8 × 段の数）が、今と同じ上限 300 以内であることを、コメントかテストで示す。段の数（LEVELS）は増やさない。
5. test/crystal.test.js の levelOf のテスト（今は [4, 15, 16, 47, 48, 95, 96, 400] → [12, 12, 32, 32, 64, 64, 128, 128]）を新しい閾値に合わせて書き直し、境界値（9, 10, 21, 22, 95, 96）を足す。「奥行き 1.25m（足の位置、size 44.8）で stage が near になる」テストを追加する。
6. item.js は変更が必要な場合だけ変える（変えない方が望ましい）。

【返し方】リポジトリへ直接コミットできるなら、ブランチ aistudio/（作業名。例 aistudio/AIS-1）を新しく作ってそこへ。main には直接コミットしない。できなければ、下のものを回答に書く。
【返してほしいもの】
- 変更した各ファイルの「全文」（差分ではなく全文）。変更していないファイルは出さない。
- 変更の理由を日本語で 5 行以内。
- 自信がない点、確かめられなかった点。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4・関数 60 行・ファイル 200 行（テストは 400 行）。白黒のみ（色を入れない）。画面全体を揺らさない。他のファイルや関数の名前・形は変えない（呼び出し側が壊れる）。
```

---

## AIS-2　犯人の跡（ウンコ／ウンコを踏んだ足跡）を、距離ベースで作る

読むファイル：`src/core/sim.js`（`hash01` 117〜120 行と `culpritTrail` 130〜147 行が乱数の作り方の参考）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの純粋関数を 1 ファイル書きます。接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、src/core/sim.js（hash01 と culpritTrail）を読んで乱数の作り方を参考にしてください。

【背景】
ゲームは駅の通路を前へ歩く。「犯人」が歩いた跡として、床に跡が残る。今は犯人が一定の時間ごとにウンコを落とす作りだが、これを「犯人の歩いた距離ごとに、1 歩ぶんの跡を残す」作りに変える。跡には 2 つの形がある。
- 'poop'：ウンコそのもの（床に落ちている塊。位置は犯人の中心付近）。
- 'print'：ウンコを踏んだ足跡（左右の足で交互に付く。位置は犯人の左右）。
**どちらの形も、プレイヤーが踏んだらアウト（同じ罰）**。無害な足跡はない。形の違いは見た目だけで、判定は同じ。

【作ってほしいもの】新規ファイル src/core/footprints.js と test/footprints.test.js
export function printsBetween(prevZ, nextZ, culpritX, seed, options)
- prevZ から nextZ（単位 m、通路に沿った距離）の間に、歩幅 stride [m] ごとに 1 歩ぶんの跡を作って返す。区切りは「stride の整数倍の位置」（k × stride）。区間 (prevZ, nextZ] に入る整数 k だけを作る。同じ区間を細かく分けて呼んでも（どう分けても）、合計の結果が同じになること（フレームの刻みに依存しない）。
- 戻り値：{ x: number, z: number, side: -1 | 1, form: 'poop' | 'print' }[]（z の昇順）。
  - z は k × stride。side は k が偶数なら -1（左足）、奇数なら +1（右足）。
  - form は、seed と k から決まる決定的な乱数が options.poopRate（既定 0.4）未満なら 'poop'、そうでなければ 'print'。ただし同じ形が 4 回連続しないようにする（k-1・k-2・k-3 がすべて同じ形なら k は逆の形にする）。この判定は k の前の値を再計算して行い（再帰は最大 3 段まで）、状態を持たない。
  - x：'print' は culpritX + side × options.halfGap（既定 0.12）+ 小さな乱れ。'poop' は culpritX + 小さな乱れ（side は付けるが x には効かない）。乱れは seed と k から決まる決定的な値で、'print' は ±options.jitterX（既定 0.03）、'poop' は ±options.poopJitterX（既定 0.1）。
- 乱数は Math.random を使わない。seed と k から決まる hash を使う（sim.js の hash01 を参考に、同じ形の関数を footprints.js の中に自分で書く。import しない）。塩（salt）を変えて、形・x の乱れ・連続制限に別々の乱数を使う。
- options の既定値は定数 DEFAULTS として export（stride 0.65, halfGap 0.12, jitterX 0.03, poopJitterX 0.1, poopRate 0.4）。options は部分指定でき、足りない値は DEFAULTS で埋める。
- 入力は書き換えない。副作用なし。

【テスト（vitest。1 件 1 秒以内）】
(a) 同じ入力は同じ結果（決定的）。
(b) 区間を 2 つ・10 個に分けて呼んだ結果の連結が、1 回で呼んだ結果と完全に一致する（culpritX が同じなら）。
(c) side が左右交互。z の間隔が stride。
(d) 10000 個作ったとき、'poop' の割合が poopRate ± 0.05 以内で、同じ形が 4 回連続する箇所がない。（連続制限で割合が少しずれる場合は、実測値をコメントに書き、許容範囲を実測に合わせる。）
(e) nextZ <= prevZ のとき空配列。
(f) seed が違えば結果が違う。
(g) 'print' の x が culpritX ± (halfGap + jitterX) の範囲内、'poop' の x が culpritX ± poopJitterX の範囲内。

【返し方】リポジトリへ直接コミットできるなら、ブランチ aistudio/（作業名。例 aistudio/AIS-1）を新しく作ってそこへ。main には直接コミットしない。できなければ、下のものを回答に書く。
【返してほしいもの】
- src/core/footprints.js と test/footprints.test.js の全文。
- 設計メモを日本語で 5 行以内。(d) で実測した 'poop' の割合も書く。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4（options はオブジェクトで渡す）・関数 60 行・ファイル 200 行。外部ライブラリなし。ファイル名・関数名・戻り値の形は上のとおりにする（私が sim.js へつなぐため）。
```

私の接続作業：`TrailStamp` に `side`・`form` を足し、`sim.js` の `culpritTrail` を距離ベースへ、描画 `trail.js` に足跡の絵（`paintSole` の再利用）を足す。踏む判定は今のまま（全部ウンコ扱い）。

---

## AIS-3　速さとピントの届く距離の関数

読むファイル：`src/core/constants.js`（`FOOT`・`FOCUS`・`CLUE`・`SLOW` の定義）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの純粋関数を 1 ファイル書きます。

【作業場所】
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、src/core/constants.js の FOOT・FOCUS・CLUE・SLOW を読んでから始めてください。

【背景】
プレイヤーは足を前へ出す（footOffset：-range〜+range [m]、range = 0.25）と速く進み、引くと遅くなる。速いほど遠くにピント（焦点距離 focus [m]）を合わせられ、遅いほど近くにしか合わせられない。速く進むと床の物が速く迫ってくるので、よける余裕は減る（リスクと見返りの引き換え）。ゲームの基準の速さは 1.0 m/s。

【作ってほしいもの】新規ファイル src/core/pace.js と test/pace.test.js
- export const PACE = Object.freeze({ base: 1.0, gain: 0.4, reachSlow: 2.5, reachBase: 5, reachFast: 9 })（定数。意味は下）
- export function speedFactor(footOffset, range)：footOffset を -range〜range に丸め、1 + gain × (footOffset / range) を返す。範囲は 0.6〜1.4。range が 0 以下なら 1。
- export function paceSpeed(footOffset, range)：PACE.base × speedFactor。
- export function focusReach(footOffset, range)：ピントの届く最大距離 [m]。footOffset = 0 で reachBase、-range で reachSlow、+range で reachFast。0 を挟んで 2 つの線形補間（折れ線）。単調増加。
- export function clampFocus(focus, footOffset, range, minFocus)：focus を minFocus（呼び出し側が 0.8 を渡す）〜focusReach の間に丸めて返す。minFocus が focusReach より大きいときは minFocus を返す。
- 入力は書き換えない。NaN・Infinity が来たら 0 として扱う（focus が NaN のときは minFocus を返す）。

【テスト（vitest）】境界値（-range、0、+range、範囲外、NaN、range 0）、focusReach の単調増加（細かく 50 点）、clampFocus が minFocus 以上で focusReach 以下になること（minFocus が大きい場合も含む）。

【返し方】リポジトリへ直接コミットできるなら、ブランチ aistudio/（作業名。例 aistudio/AIS-1）を新しく作ってそこへ。main には直接コミットしない。できなければ、下のものを回答に書く。
【返してほしいもの】2 ファイルの全文と、設計メモ（日本語 5 行以内）。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4・関数 60 行・ファイル 200 行。外部ライブラリなし。名前・戻り値の形は上のとおりにする（私が sim.js・update.js へつなぐため）。
```

私の接続作業：`sim.js` の `PLAYER_SPEED` 固定を `paceSpeed` に、ピントの最大距離を `clampFocus` に。犯人のゴム紐（`culpritSpeed`）を外し、遅いと逃げられるようにする。

---

## AIS-4　ラウンド終了後の分岐の判定

読むファイル：`src/core/rules.js`（`evaluateRound` と `finish`）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの純粋関数を 1 ファイル書きます。

【作業場所】
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、src/core/rules.js の evaluateRound と finish を読んでから始めてください。

【背景】
1 ラウンドが終わったとき、次に何をするかを決める。入力は次の値。
- spotted: 犯人を見抜いたか（boolean）
- stepped: ウンコを踏んだ回数（number）、stepLimit: 踏める上限（4）
- timeUp: 制限時間に達したか（boolean）
- items: このラウンドまでに拾った本物の数（number）
- itemGoal: 見抜けなかった時に、次へ進むために必要な本物の数（3）

【規則】上から順に判定する。
1. stepped >= stepLimit → { result: 'gameover', reason: 'stepped' }（見抜いていても、物が多くても救済しない）。
2. spotted → { result: 'next', reason: 'spotted' }。
3. timeUp かつ spotted でない：items >= itemGoal なら { result: 'next', reason: 'items' }、そうでなければ { result: 'gameover', reason: 'escaped' }。
4. それ以外（まだ終わっていない）→ { result: 'playing', reason: null }。

【作ってほしいもの】新規ファイル src/core/progress.js と test/progress.test.js
- export const ITEM_GOAL = 3（既定値の定数）。
- export function decideRound({ spotted, stepped, stepLimit, timeUp, items, itemGoal })：上の規則で { result: 'playing' | 'next' | 'gameover', reason: 'spotted' | 'items' | 'escaped' | 'stepped' | null } を返す。itemGoal を省略したら ITEM_GOAL を使う。
- export function carryOver(points, result)：result が 'next' なら points をそのまま、'gameover' なら 0、'playing' なら points をそのまま返す。
- 入力は書き換えない。数値が NaN・負の場合は 0 として扱う。

【テスト（vitest）】上の全分岐。具体的に：踏みすぎが見抜きより優先されること、見抜いても踏みすぎなら gameover、itemGoal ちょうど（3 個）で next、itemGoal - 1（2 個）で gameover、timeUp でなく見抜いていないときは playing、items が多くても stepped >= stepLimit なら gameover、itemGoal の省略時は 3、carryOver の 3 通り。

【返し方】リポジトリへ直接コミットできるなら、ブランチ aistudio/（作業名。例 aistudio/AIS-1）を新しく作ってそこへ。main には直接コミットしない。できなければ、下のものを回答に書く。
【返してほしいもの】2 ファイルの全文と、設計メモ（日本語 5 行以内）。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4（引数はオブジェクト）・関数 60 行・ファイル 200 行。外部ライブラリなし。名前・戻り値の形は上のとおりにする（私が rules.js へつなぐため）。
```

私の接続作業：`Score` に `items`（拾った本物の数）を足し、`rules.js` の `evaluateRound`・`finish`・`startRound` を `decideRound` と `carryOver` につなぐ（点数の持ち越し、ラウンド番号の表示、結果画面の文言）。その後、`npm run tune` で見抜き率・クリア率を再調整する。

---

## AIS-5　ラウンドが進むごとの難しさ（純粋関数）

**返し方（現在の運用）**：AI Studio は GitHub へ Push しない。ファイルの全文を回答に書く（添付で渡してよい）。ワークスペースの package.json・vite.config.js は変更しない。検証用の取得フォルダは毎回消さず `git pull` で再利用し、テストは対象だけ実行する。

読むファイル：`src/core/constants.js`（`DEFAULT_TUNABLES`）、`src/core/tunables.js`（`TUNABLE_RANGES` など、調整値の範囲）、`src/core/types.js`（`Tunables`）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの純粋関数を 1 ファイル書きます。
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、
src/core/constants.js の DEFAULT_TUNABLES、src/core/tunables.js の調整値の範囲、src/core/types.js の Tunables を読んでから始めてください。

【背景】
ゲームは「ラウンド」を重ねて進む。見抜けば（または本物を集めれば）次のラウンドへ進む。ラウンドが進むほど少しずつ難しくする。
難しさは調整値（Tunables）の一部を、ラウンド番号（1 から）に応じて変えることで作る。ラウンド 1 は基準の値そのまま。

【作ってほしいもの】新規ファイル src/core/ramp.js と test/ramp.test.js
export const RAMP = Object.freeze({ ... })：次の 4 つの変化の規則。
- printStride（犯人の跡の歩幅 [m]。小さいほど跡が密で難しい）：1 ラウンドごとに 0.08 ずつ減る。下限 0.7。
- clueSeconds（見抜きに必要な秒数。大きいほど難しい）：1 ラウンドごとに 1.5 ずつ増える。上限 34。
- itemGoal（見抜けなかった時に次へ進むのに必要な本物の数）：2 ラウンドごとに 1 つ増える（ラウンド 1・2 は基準、3・4 は +1、5・6 は +2 ...）。上限 6。
- culpritSway（犯人の横の揺れ [m]。大きいほど読みにくい）：1 ラウンドごとに 0.1 ずつ増える。上限は基準の 2 倍。
export function rampTunables(base, round)：
- base（Tunables）とラウンド番号 round（1 以上の整数。1 未満・NaN・小数は 1 とみなし、小数は切り捨て）から、新しい Tunables を返す。
- 変えるのは上の 4 つだけ。他の値は base のまま。base は書き換えない（新しいオブジェクトを返す）。
- round が 1 なら、返す値の中身は base と完全に等しい（toEqual で一致）。
- 変えた値は、src/core/tunables.js の調整値の範囲（min・max）に収める。範囲は import して使う（値を直書きしない）。
- 規則の数値（0.08・0.7 など）は RAMP に置き、関数の中に直書きしない。
export function rampSummary(round)：ラウンド番号から、画面に出す 1 行の説明（日本語）を返す。例：「3 面：跡が密になり、見抜きに 27 秒」。ラウンド 1 は「1 面」だけ。数値は基準（DEFAULT_TUNABLES）と rampTunables の差から作る。

【テスト（vitest。1 件 1 秒以内）】
(a) ラウンド 1 は base と完全に一致し、base は変わらない。
(b) ラウンドが進むほど printStride は単調に減り、下限 0.7 で止まる。
(c) clueSeconds は単調に増え、上限 34 で止まる。
(d) itemGoal はラウンド 1・2 が基準、3・4 が +1、5・6 が +2、上限 6 で止まる。
(e) culpritSway は単調に増え、基準の 2 倍で止まる。
(f) 変えた値がすべて調整値の範囲内（ラウンド 1〜100）。
(g) round が 0・-3・NaN・2.7 のとき、1・1・1・2 として扱う。
(h) 変えない値（crowdCount・stepLimit など）はすべてのラウンドで base のまま。
(i) rampSummary(1) は「1 面」、rampSummary(3) に「3 面」が含まれる。

【返してほしいもの】2 ファイルの全文と、設計メモ（日本語 5 行以内）。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4・関数 60 行・ファイル 200 行。外部ライブラリなし。名前・戻り値の形は上のとおり（私が update.js へつなぐため）。
```

私の接続作業：`update.js` の先頭で `rampTunables(tunables, state.score.round)` を使い、ラウンドごとの調整値で世界を進める。結果画面・HUD に `rampSummary` を出す。その後、`npm run tune` で 1〜6 面の clear 率を確かめる。

---

## AIS-6（U4）　UI の配置の計算（純粋関数）

**返し方**：Push しない。`src/render/ui-layout.js` と `test/ui-layout.test.js` の全文を回答に書く（添付で渡してよい）。ワークスペースの package.json・vite.config.js は変更しない。検証用の取得は再利用（`git pull`）し、テストは対象だけ実行する。

読むファイル：`docs/ui-system-w1.md`（特に 2・3・8 節）、`docs/ui-mock-w1/recommended.html`（目指す見た目）、`src/render/ui-tokens.js`（トークン）、`src/core/constants.js`（`SCREEN`・`THUMB_ZONE_TOP`・`FOCUS`・`FOOT`・`SLOW`）、`src/core/pace.js`（`focusReach`・`speedFactor`）、`src/core/types.js`（`WorldState`・`Score`）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの UI の配置を計算する純粋関数を 1 ファイル書きます。
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、
次を読んでから始めてください：docs/ui-system-w1.md（2・3・8 節）、docs/ui-mock-w1/recommended.html（目指す見た目）、
src/render/ui-tokens.js、src/core/constants.js、src/core/pace.js、src/core/types.js。

【背景】
画面は 390×844px（左上が原点）。上 3/4 がゲーム域、下 1/4（y 633〜844）が操作域。UI は「状態 → 描画リスト → Canvas」の 3 層で作る。
あなたが作るのは、真ん中の「状態から描画リストを作る純粋関数」。描画リスト（DrawItem）の形は docs/ui-system-w1.md の 8.2 の表のとおり。
色・字・線・透明度は、ui-tokens.js のトークンの「名前」で指定する（値を直書きしない）。座標は画面の座標。
見た目は docs/ui-mock-w1/recommended.html（B 案＋C 案の足の目盛り）に合わせる。

【作ってほしいもの】新規ファイル src/render/ui-layout.js と test/ui-layout.test.js

(1) export function hudLayout(m)：プレイ中の操作域の描画リスト（DrawItem[]）を返す。
  入力 m：{ round, secondsLeft, stepsLeft, stepLimit, points, items, itemGoal, clue, footOffset, focus }
   - round：ラウンド番号（1 から）／secondsLeft：残り秒（小数。表示は切り上げの整数）／stepsLeft：失敗までの残り回数／stepLimit：踏める回数の上限（4）
   - points：点数／items：このラウンドで拾った本物の数／itemGoal：次へ進む目標（3）／clue：見抜きの進み（0〜1）
   - footOffset：足の前後（-1〜+1。1 で最も前へ出している）／focus：今の焦点 [m]（0.8〜12）
  配置（HUD_COLUMNS の 3 列。ui-tokens.js から import して使う）：
   - 左の列（info）：1 行目＝左にラウンドのタグ（黒地 ink の rect に、白字 paper の「N 面」label。N は数字）、右に「犯人まで あと」（label）と残り秒の大きい数字（value。右寄せ）。
     2 行目＝「残り」（label）と、失敗の残りの丸（stepLimit 個。残りは塗りの黒丸 ink、失った分は輪郭だけの mute 色の丸）。
     3 行目＝「点数」（label）と点数（bodyBold）。右端に、拾った数の菱形 itemGoal 個（拾った分は ink で塗り、残りは輪郭だけ）。
     4 行目＝「見抜き」（label）と clue の百分率（label、右寄せ）。その下に細い帯（rect。外枠 ink2 の thin、中を ink で clue の割合だけ塗る）。
   - 中の列（foot）：縦の目盛り。上に「1.4」、下に「0.6」（labelBold）。中央に縦線（ink2、thin）と、細かい横の目盛り（mute、thin。0.6〜1.4 を等間隔に）。今の足の位置に、短い四角（ink で塗る。幅 14・高さ 6）。footOffset=+1 で上端（1.4）、-1 で下端（0.6）、0 で真ん中（1.0）。
   - 右の列（ring）：右端に縦の軸と目盛り（対数の目盛り：1m・2m・4m・8m。焦点 f の縦位置は、上端が 12m、下端が 0.8m として ln に比例）。目盛りの文字は labelBold の「1」「2」「4」「8」＋「m」を付けた文字で右寄せ。
     焦点の指標：tri（向きは right、先端を軸に付ける）。焦点の読み出し：黒地 ink の rect に、白字 paper の value「5.0」（小数 1 桁）＋ label「m」。その上に「ピント」（label）。
     ピントの届く上限（reach = focusReach(footOffset を FOOT.range 倍した値, FOOT.range) — src/core/pace.js を import して使う）：reach より遠い側の目盛りは alpha 'half' にし、軸の reach より近い側は bold の線（ink）、遠い側は thin の線（mute）。reach の位置に短い横線（ink、bold）を引き、読み出しの下に「上限 6.5m」（label）。
   - 最下段：操作の説明「なぞる＝足 ／ リング＝ピント」（label、中央、alpha 'half'）。上に thin の線（mute）。
   - 残り 10 秒以下（MOTION.urgentSeconds）：残り秒のブロックを、黒地 ink の rect に白字 paper に反転する（点滅しない）。
   - 操作域の上端に、細い線（ink2、thin）。背景は plate の rect（y = HUD_ZONE.top、高さ HUD_ZONE.height、幅 390）を最初の項目にする。
  すべての項目が、操作域（y が HUD_ZONE.top 以上、画面の高さ以下）の中に収まる（text の位置は基準線の位置。字の高さぶんを考えて、上端・下端から 4px 以上離す）。各列の x の範囲を越えない（列ごとの幅に収まる）。

(2) export function resultLayout(m)：結果画面（画面全体 390×844）の描画リストを返す。
  入力 m：{ reason, round, points, items, itemGoal, fakeHint }
   - reason：'spotted'（見抜いた）｜'items'（本物で救済）｜'escaped'（取り逃がし）｜'stepped'（踏みすぎ）
   - fakeHint：このラウンドの偽物の見分けの要点（1 行の文字列。呼び出し側が渡す）
  配置：next（spotted・items）は白地（paper の rect、地が黒の ink で字）、gameover（escaped・stepped）は黒地（ink の rect、字は paper）に反転。
   - 上：小さい見出し（label。next は「次のラウンドへ」、gameover は「ゲームオーバー」）、その下に大きい見出し（display）。見出しの文言：spotted「見抜いた」／items「顔は見えなかった」／escaped「取り逃がした」／stepped「踏みすぎた」。見出しの下に太い線（bold）。
   - 2 つの数字のセル：左に「ラウンド」（label）と round（title）＋小さく「面」（bodyBold）、下に small の補足（next は「次は N+1 面」、gameover は「1 面からやり直し」）。左のセルは反転した四角（next は ink 地に paper 字、gameover は paper 地に ink 字）。右に「点数」（label）と points（title）、補足（next は「持ち越し」、gameover は「持ち越しなし」）。
   - 理由の文（body。最大 2 行。2 行に分けて別の text にする）：spotted「その靴底の欠けは／自分の靴と同じだった。」／items「でも、N 個拾ったので先へ進める。」（1 行）／escaped「犯人にピントが届かず、／人波の中で見失った。」／stepped「踏みすぎた。／ウンコを踏んだ回数が上限に達した。」
   - 拾った本物：左に「拾った本物」（label。gameover は「拾った本物（目標 N）」）、右に菱形 itemGoal 個（拾った分は塗り）と「N / G 個」（bodyBold）。上下に thin の線（mute）。
   - 振り返り：囲み（bold の stroke の rect。地は next が plate、gameover が ink2）。左に偽物の結晶を置く場所（kind 'slot'、name 'fake'、96×96）、右に「このラウンドの偽物」（labelBold）と fakeHint（body。長ければ 18 字で 2 行に分ける）。
   - 下：大きいボタン（rect、ink 地 paper 字。gameover は paper 地 ink 字）に、next は「タップで次へ」、gameover は「タップでもう一度」（bodyBold、中央）。
  すべての項目が画面（390×844）の中に収まる。余白（左右）は MARGIN。

(3) export function introLayout(time)：最初の 5 秒の操作案内の描画リスト。time は経過秒。
   0〜4 秒は不透明、4〜5 秒で薄くなり、5 秒以降は空配列。薄さは alpha ではなく、ALPHA の 2 段（4〜4.5 秒は 'most'、4.5〜5 秒は 'half'）で表す。
   ゲーム域の下寄り（y 460〜600）に、囲みなしで、2 つの指示を中央に置く（paper の地は使わない。文字は ink の bodyBold。読みやすさのため、各行の下に paper の太い線（bold）を敷く）：
   「画面をなぞる → 足を動かす」「下のリングを上下に → ピントを合わせる」。それぞれの左に、指の印の丸（circle。paper で塗り、ink の thin の縁、r=11）。

【テスト（vitest。1 件 1 秒以内。ブラウザなし）】
(a) hudLayout：すべての項目が操作域の中。text の font は TYPE のキー、color・fill・stroke は UI_COLOR のキー、alpha は ALPHA のキーか省略。
(b) hudLayout：失敗の丸が stepLimit 個（塗りが stepsLeft 個）。拾った数の菱形が itemGoal 個（塗りが items 個）。
(c) hudLayout：footOffset の +1・0・-1 で、足の位置の四角の y が上端・中央・下端。
(d) hudLayout：焦点 12m・0.8m・対数の中点で、tri の y が上端・下端・中央。reach より遠い目盛りは alpha 'half'。
(e) hudLayout：secondsLeft が 10 以下で、残り秒のブロックが反転（ink の rect に paper の字）、11 以上は反転なし。
(f) hudLayout：clue 0・0.5・1 で、帯の塗りの幅が 0・半分・全部。
(g) resultLayout：reason ごとに見出しの文言が正しい。next は地が paper、gameover は地が ink。slot 'fake' が 1 つあり 96×96。
(h) resultLayout：すべての項目が画面の中。
(i) introLayout：0・3.9 秒で全部不透明、4.2 秒で 'most'、4.7 秒で 'half'、5 秒で空。
(j) すべての関数が入力を書き換えず、同じ入力で同じ結果を返す。

【返してほしいもの】2 ファイルの全文と、設計メモ（日本語 5 行以内）。自信がない点（見た目を画面で確かめられていない点など）も書く。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4・関数 60 行・ファイル 200 行（ui-layout.js が 200 行を超えそうなら、hudLayout を src/render/ui-layout-hud.js に、resultLayout・introLayout を src/render/ui-layout-result.js に分けてよい。その場合は 3 ファイルとそれぞれのテストを返す）。外部ライブラリなし。値（色・字・線・間隔）は ui-tokens.js から import する（#rrggbb や 'px sans-serif' を直書きしない。test/ui-rules.test.js が検査する）。座標の計算に使う数値（行の高さ、列内の余白など）は、GRID（4px）の倍数にする。
```

---

## 新ルールと横断・形の見本（AIS-7〜10）

2026-12-13 のユーザーの判断（ライブウンコ５）に合わせた追加。AIS-4 の判定は新ルールに置き換える（下の「新ルール」を正とする）。ルールの配線（rules.js・progress.js・速さの倍率）は私が行う。AIS-7〜10 は、互いのファイルを使わない独立した作業なので、順不同で並行して投げてよい。

**返し方（共通）**：AIS-7・AIS-10 は、リポジトリへ直接コミットできるなら、ブランチ aistudio/（作業名。例 aistudio/AIS-7）を新しく作ってそこへ。できなければ、ファイルの全文を回答に書く（添付で渡してよい）。main には直接コミットしない。AIS-8・AIS-9 は、1 つの HTML ファイルの全文を回答に書く。ワークスペースの package.json・vite.config.js は変更しない。

### 新ルール（ユーザーの判断。AIS-7 の前提）

- ウンコ（跡）を踏んだら即アウト（踏める回数の上限は 1）。
- 本物を itemGoal 個（既定 3）拾うと、そのラウンドの残りは歩く速さが 1.5 倍になる。
- 犯人を見抜けばクリア（次のラウンドへ）。
- 時間切れで見抜けなければ失敗（本物の数による救済はなし）。
- 点数は次へ進む時だけ持ち越す。ゲームオーバーで 0。

### 外部調査（参考。見た目の根拠）

- **ウンコの形**：ブリストル便形状スケール（7 段階）。1＝硬い小さな塊が分かれている、2＝ソーセージ状だが塊が連なる、3＝表面にひびのあるソーセージ、4＝なめらかなソーセージ・蛇状、5＝はっきりした縁の柔らかい塊、6＝縁がふわっとほつれた、7＝水様で固形物がない。出典：https://my.clevelandclinic.org/health/body/bristol-stool-chart 、https://en.wikipedia.org/wiki/Bristol_Stool_Chart
- **人の寸法**：成人は約 7.5〜8 頭身（頭の長さを単位にした作画の目安。男性 7.5〜8、女性 7〜7.5）。日本人の男性（20 歳）の平均身長は約 172cm（2008 年、標準偏差 5〜6cm）。出典：https://www.aist.go.jp/Portals/0/resource_images/aist_j/aistinfo/aist_today/vol03_11/vol03_11_p17.pdf（作画の頭身は一般的な目安で、正確な計測値ではない）
- **体の形**：肩と腰の幅の比は、男性で約 1:1.18（肩が広い）、女性で約 1:1.03（ほぼ同じ）。出典は作画解説（https://fiveable.me/drawing-foundations/unit-10/proportions-human-body/study-guide/bVYcw96jRRpCUZJk）で、数値の確かさは中程度。
- **見え方**：ゲームの人は前へ歩き、目（カメラ）からは多くが後ろ姿に見える。後ろ姿では、肩・後頭部・髪・かばん・腕の振り・足の運びが分かればよい。

---

## AIS-7　横断する歩行者（出現と移動の純粋関数）

読むファイル：`src/core/constants.js`（`CORRIDOR`・`CROSSERS` がない場合は、このタスクで決める数値を使う）、`src/core/footprints.js`（乱数の作り方の参考。同じ形の hash を自分で書く）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、ゲームの純粋関数を 1 ファイル書きます。
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、
src/core/constants.js の CORRIDOR（通路の左右の壁の位置）と、src/core/footprints.js の乱数の作り方を読んでから始めてください。

【背景】
駅の通路を前へ歩く。通路の左右の壁には「横道」（脇の通路）の口があり、そこから歩行者が出てきて、通路を横切って向こうの壁へ消える（斜めに歩くこともある）。
この歩行者は、跡を残さず、見た目は群衆と同じ。プレイヤーは踏んでもよい（何も起きない）。
出現は決定的（同じ seed なら同じ）。Math.random は使わない。

【作ってほしいもの】新規ファイル src/core/crossers.js と test/crossers.test.js

export const CROSSERS = Object.freeze({ rate: 0.2, speedMin: 0.9, speedMax: 1.4, vzMax: 0.4, aheadMin: 6, aheadMax: 10 })
  （rate：1 秒あたりの出現数の平均。speedMin/Max：横へ歩く速さ [m/s]。vzMax：前へ歩く速さの上限 [m/s]（斜め用。0 なら真横）。aheadMin/Max：出現するとき、プレイヤーの前方何 m か [m]）

export function crossersBetween(prevTime, nextTime, seed, options)
- 時刻 (prevTime, nextTime]（秒）の間に出現する歩行者を、時刻順に配列で返す。
- 出現の時刻は、k 番目（k = 0, 1, 2, ...）を t_k = (k + u_k) / rate とする。u_k は seed と k から決まる 0 以上 1 未満の値（hash）。
  → 区間を細かく分けて呼んでも、連結した結果が 1 回で呼んだ結果と完全に一致すること（時刻だけで決まる）。
- 戻り値の 1 件：{ k: number, time: number, side: -1 | 1, speed: number, vz: number, ahead: number }
  - side：-1 は左の壁から出て右へ横切る、+1 は右の壁から出て左へ横切る（hash で決める。どちらも約半分）。
  - speed：speedMin〜speedMax（hash）。vz：0〜vzMax（hash。0 は真横、vzMax に近いほど斜め）。ahead：aheadMin〜aheadMax（hash）。
- options は部分指定でき、足りない値は CROSSERS で埋める。rate 0 以下なら空配列。
- 入力は書き換えない。副作用なし。

export function stepCrosser(c, dt)
- c：{ x, z, vx, vz, side } を受け取り、dt 秒後の新しい { x, z, vx, vz, side } を返す。x は vx だけ、z は vz だけ進む（一定速度）。vx は、出現の side と speed から決まる（side −1 なら +speed、+1 なら −speed）。
- 出現の作り方は、この関数の外（呼び出し側）の仕事。ここでは vx の初期値の作り方を export する：export function crosserStart(event, wallX)：event（crossersBetween の 1 件）と壁の x（左なら CORRIDOR.leftX、右なら CORRIDOR.rightX）から { x: wallX, z: 0, vx: -event.side × event.speed, vz: event.vz, side: event.side } を返す（z は呼び出し側が ahead を足す）。

export function crosserDone(c, bounds)
- bounds：{ leftX, rightX }。c が反対側の壁を越えたら true（vx > 0 なら x >= rightX + 0.5、vx < 0 なら x <= leftX − 0.5、vx が 0 なら false）。

【テスト（vitest。1 件 1 秒以内）】
(a) 同じ入力は同じ結果。seed が違えば結果が違う。
(b) 区間 (0, 30] を 1 回で呼んだ結果と、(0, 7.3]・(7.3, 30] に分けた結果の連結が完全に一致する。
(c) 時刻は昇順で、すべて prevTime < time <= nextTime。
(d) 1000 秒の区間の出現数の平均が rate × 1000 の ±5% 以内（seed を 3 つ使って確かめ、結果をコメントに書く）。
(e) side が −1・+1 の両方が出る（それぞれ 30% 以上）。speed は [speedMin, speedMax]、vz は [0, vzMax]、ahead は [aheadMin, aheadMax] の中。
(f) rate 0 で空配列、nextTime <= prevTime で空配列。
(g) stepCrosser：dt を 2 回に分けた結果と 1 回の結果が一致する（浮動小数の誤差は 1e-9 以内）。入力を書き換えない。
(h) crosserStart の vx の符号が side と逆（左の壁 side −1 は vx > 0）。crosserDone：左の壁から出た人は、rightX + 0.5 を越えると true、その手前は false。

【返してほしいもの】ファイル 2 つの全文（またはブランチ名）と、設計メモ（日本語 5 行以内）。(d) で実測した出現数の平均も書く。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4（options はオブジェクトで渡す）・関数 60 行・ファイル 200 行。外部ライブラリなし。名前・戻り値の形は上のとおりにする（私が sim.js へつなぐため）。
```

私の接続作業：`sim.js` の `advance` で、出現（`crossersBetween`）を `crosserStart` で作って群衆に加え、`stepCrosser` で動かし、`crosserDone` で消す。横断者は `separate`（人同士の押し合い）と端の押し戻しの対象から外す（壁を通って出入りするため）。描画は、横道の口（AIS-10）を壁に描いてから、人の絵をそのまま使う。

---

## AIS-8　歩く人の後ろ姿（見本 HTML・白黒）

読むファイル：なし（外部の数値は上の「外部調査」を使う）。

```
あなたは Canvas 2D と HTML（1 ファイル、外部ライブラリなし、白黒のみ）で、人の後ろ姿の見本を 1 枚作ります。
目的は、駅の通路を前へ歩く人の「後ろ姿のシルエット」を、マネキンのような形から、実際の人に近い形にすることです。

【形の基準（外部調査の数値。守ってほしい）】
- 成人の身長は、頭の高さを 1 とすると 7.5〜8 頭身（男性 7.5〜8、女性 7〜7.5）。頭（後頭部）の幅は身長の約 1/9。
- 男性の肩幅は腰幅の約 1.18 倍、女性はほぼ同じ（約 1.03 倍）。男性は肩が張り、腰へ細くなる。女性は胸・腰・腰骨のあたりが緩やかに曲線になる。
- 脚は身長の約半分。歩くときは、片足が前、片足が後ろ。かかとが少し浮く。
- 腕は体の横で、歩くと前後に振れる（前の腕は肘がやや曲がる）。
- 頭・髪（短い、長い、結んだ、少し膨らんだ）・肩にかけたかばん・コートの裾の広がりなど、個人差がある形にする。

【作ってほしいもの】1 つの HTML ファイル（index.html 相当）。
- 上段：男性 4 人・女性 4 人の後ろ姿を、同じ身長（172cm 相当）で並べる（それぞれ、髪・かばん・コートの違いをつける）。
- 下段：同じ人 1 人の、歩行の 4 つの段階（右足が前、両足が揃う、左足が前、両足が揃う）。
- 各人は、ベジェ曲線（path）で作る。円や四角の寄せ集めにしない（マネキンに見えるため）。
- 色は白黒だけ（背景は薄い灰色、人は濃い灰色〜黒の塗りつぶし。細部は輪郭の線と影の濃淡）。
- 見本の下に、各人の寸法（頭の高さ・肩幅・腰幅の比）を小さい字で書く（検証のため）。
- 外部ライブラリを使わない。すべてのコードは HTML の中に書く。

【不合格の目安（私が見て判断する）】
- 子どもに見える（頭が大きい、脚が短い）。
- 男女の差が分からない。髪の形が同じ。
- 腕が体に貼り付いて見える。歩行の段階で体の動きがない。
- 同じ部品（円・箱）を組み合わせたように見える。

【返してほしいもの】HTML の全文。設計メモ（日本語 5 行以内）：どの寸法を使ったか、迷った点。

【約束】日本語。白黒のみ。画面は 390px 幅で見て読めること（小さい字は 11px 以上）。
```

私の接続作業：見本の中から 1〜2 人を選び、ゲームの人の絵（`src/render/people.js`・`person-pose.js`）の形を置き換える。見た目の判断は、ユーザーが画面を見て行う。

---

## AIS-9　ウンコの形（見本 HTML・白黒）

読むファイル：なし（外部の形は上の「外部調査」のブリストル便形状スケールを使う）。

```
あなたは Canvas 2D と HTML（1 ファイル、外部ライブラリなし、白黒のみ）で、床に落ちたウンコの見本を 1 枚作ります。
目的は、ゲームの床の「ウンコ」を、ぬいぐるみやマンガの渦のような形から、実物に近い形にすることです。

【形の基準（ブリストル便形状スケールの 7 段階）】
1：硬く分かれた小さな塊（ナッツ状）
2：ソーセージ状だが、塊が連なる（ごつごつ）
3：表面にひびのあるソーセージ
4：なめらかで柔らかいソーセージ・蛇状（ゆるい曲がり）
5：はっきりした縁の柔らかい塊（ちぎれたような縁）
6：縁がふわっとほつれた、ぐずぐずの塊
7：水様（固形物がない。今回は描かない）

【作ってほしいもの】1 つの HTML ファイル。
- 上段：段階 1〜6 の見本を、床に落ちた姿として並べる（斜め上から見下ろす角度。床の影を薄く入れる）。
- 下段：「踏まれてつぶれたウンコ」を 3 つ。段階 3〜6 のどれかを、横に引きずられた形（縁がのびて、中央が薄い）にする。
- 各見本は、形を決める乱数に seed（数値）を使う（同じ seed なら同じ形。ランダムに見えても、再描画で変わらないこと）。
- 表面の質感：なめらかな光沢は使わない（水っぽく見えるため）。ほのかな凹凸の影だけ。
- 色は白黒だけ（床は薄い灰色、ウンコは中くらいの灰色〜濃い灰色）。
- 外部ライブラリを使わない。

【不合格の目安】
- 渦・ハート・うねり（マンガの定番）に見える。
- 段階 3 と 4 の違い（ひび）が見えない。段階 5 と 6 の違い（縁のほつれ）が見えない。
- 光って見える（ツヤ）。
- つぶれた形が、ただの黒いしみに見える。

【返してほしいもの】HTML の全文。設計メモ（日本語 5 行以内）：どの段階をどう描いたか、迷った点。

【約束】日本語。白黒のみ。画面は 390px 幅で見て読めること（小さい字は 11px 以上）。
```

私の接続作業：見本から選んだ形を、`src/render/smear.js`（踏まれた跡）と `src/render/trail.js`（床の跡）の絵の代わりにする。ユーザーが画面で判断する。

---

## AIS-10　横道の口（壁に描く開口部の形・純粋関数）

読むファイル：`src/render/walls.js`（壁の描き方）、`src/core/course.js`（`toCamera` の戻り値の形）、`src/core/constants.js`（`CAMERA`・`CORRIDOR`・`WALL_HEIGHT_PX`）。

```
あなたは JavaScript（ES モジュール、JSDoc 型つき）で、壁に開いた横道の口を描く形を計算する純粋関数を 1 ファイル書きます。
接続済みの GitHub リポジトリ desirelabo/unc9 の main ブランチの planning/proto/w1 を作業フォルダとし、
src/render/walls.js（壁の描き方）と src/core/constants.js（CAMERA・CORRIDOR）を読んでから始めてください。

【背景】
通路の左右の壁に、脇の通路（横道）の口がある。目から見ると、壁の面に開いた暗い四角（アーチ）として見える。
奥行き（z）の範囲と、壁の面（x の位置）を決めると、画面上の四角の 4 つの角が決まる。

【作ってほしいもの】新規ファイル src/render/side-opening.js と test/side-opening.test.js

export function sideOpeningShapes(opening, project)
- opening：{ wallX: number, z0: number, z1: number, height: number }
  - wallX：壁の面の x [m]（左の壁は CORRIDOR.leftX、右の壁は CORRIDOR.rightX）
  - z0・z1：口の手前と奥の奥行き [m]（z0 < z1）
  - height：口の高さ [m]（例：2.2）
- project(x, y, z)：世界の座標（x の横、y の高さ [m]、z の奥行き [m]）を画面の { x, y }（px）に変える関数を、呼び出し側が渡す。この関数は、透視（目から見て遠いほど小さい）の計算を含むと仮定する。この関数の中身は作らない。
- 戻り値：描く形の配列（描く順。後ろから前）。各要素は { points: [{x,y}, ...] の 4 点, shade: 'dark' | 'mid' | 'lintel' }。
  1. 口の奥の暗い面（shade 'dark'）：壁の面の 4 点（z0・z1、y 0・height）の、奥側（z1）の面。
  2. 口の床側の影（shade 'mid'）：床に接する細い帯（y 0 〜 0.12m、z0〜z1）。
  3. 口の上の縁（shade 'lintel'）：上の辺（y = height、z0〜z1）の、厚み 0.06m の細い帯。
- 口の縁の高さ（height）より上の壁の面は描かない（呼び出し側が壁を描く）。

export function openingVisible(opening, playerZ, nearLimit, farLimit)
- 口が「見えてよい」範囲にあるか（z0 が playerZ + nearLimit より手前にない、かつ z0 が playerZ + farLimit より遠くない）を true/false で返す。nearLimit・farLimit は呼び出し側が決める（例 0.5 と 14）。

【テスト（vitest。1 件 1 秒以内）】
(a) project に「x*100 + 300、300 − y*100 − z*0.5」のような簡単な関数を渡して、4 点の座標を手で計算した値と一致（toBeCloseTo）。
(b) 戻り値は、dark・mid・lintel の 3 種類を順に、描く順（後ろ→前）で返す。
(c) 点の数はすべて 4。点が重なっていない（面積が 0 でない）。
(d) z0 >= z1 のとき、空配列。height が 0 以下のとき、空配列。
(e) openingVisible の境界（playerZ + nearLimit ちょうど、farLimit ちょうど）。
(f) 入力（opening）を書き換えない。同じ入力で同じ結果。

【返してほしいもの】ファイル 2 つの全文（またはブランチ名）と、設計メモ（日本語 5 行以内）。

【約束】日本語コメント。ESLint：complexity 10・max-depth 3・max-params 4（引数はオブジェクトにする）・関数 60 行・ファイル 200 行。外部ライブラリなし。色・字の直書きをしない（shade の名前だけを返す。色は呼び出し側が決める）。名前・戻り値の形は上のとおりにする（私が walls.js へつなぐため）。
```

私の接続作業：`walls.js` で、壁を描くときに、横道の口がある z の範囲だけ、暗い面と影を重ねる。口の場所は、横断者（AIS-7）が出てくる地点にそろえる。

## AIS-27　犯人の「最速でも 30 秒目まで追いつけない」設計（検討と見本。コードは書かない）

用途：1 面 60 秒（決定済み）で、犯人の逃げ方を設計し直す。AI Studio には**案の比較と数値の計算、見本 HTML（グラフ）だけ**を頼む。既存ファイルは変更しない。

```
【背景】歩くだけの白黒ゲーム W1「ピント」。プレイヤーは奥へ歩き、前を歩く犯人（靴底に欠けがある）に近づいて見抜く。
本物を 3 個拾うと、そのラウンドの残りは歩く速さが 1.5 倍になる（BOOST）。1 面は 60 秒（決定）。

【現状（実測）】
- プレイヤーの基準の速さ 1.0 m/s、最速は 1.5 m/s。犯人の速さは 0〜1.5 m/s（基準の 1.5 倍まで）。
- 犯人は 3〜5m 先から歩き始め、「基準の速さのプレイヤー」との距離が、4m から 60 秒かけて直線で 1.8m（CATCH_GAP）へ縮む計画で歩く。
- その結果、最初から 1.5 倍で歩く最速のプレイヤーは、犯人に 1.8m まで 3〜6 秒で追いつく。つまり速さの価値が出ない。

【ユーザーの要望】「最速でも 30 秒目くらいまでは犯人に追いつけないようにしたい」。基準の速さのプレイヤーは、60 秒の終わりにやっと 1.8m に届く（今と同じ）。

【計算してほしいこと】
1. 犯人の位置 z(t)（0〜60 秒）を決める案を 3 つ。それぞれ、(a) 最初から 1.5 倍のプレイヤーが 1.8m に届く時刻、(b) 基準の速さのプレイヤーが届く時刻、(c) 本物 3 個を t 秒目に拾って 1.5 倍になった場合に届く時刻（t = 10・20・30・40 秒）を表にする。
   - 案 A：開始距離を延ばす（直線で縮む計画のまま）。必要な開始距離を式で出す（私の概算：約 32m）。遠すぎて犯人が見えないなら、見える距離の限界（画面上の人の大きさ）の目安も書く。
   - 案 B：犯人が前半は速く（最大 1.5 m/s）歩いて引き離し、後半に遅くなって（立ち止まる・ゆっくり歩く）追いつかせる。基準のプレイヤーが 60 秒で届くよう、前半と後半の速さと切り替え時刻を決める。不自然（急に止まる）にならない速さの曲線にする。
   - 案 C：案 A と B の中間（開始距離を 12〜15m に延ばし、前半だけ少し速く歩く）。
2. 各案で、本物を拾って 1.5 倍になる「タイミング」の価値（早く 3 個集めるほど何秒早く届くか）をグラフにする。
3. 各案の「見た目の自然さ」と「実装の簡単さ」を、5 段階で比べる。推奨を 1 つ選ぶ。

【返してほしいもの】単一ファイルの HTML（白・黒・灰のみ、外部ライブラリなし、500 行以内、揺れ・点滅なし）。3 案の z(t) の折れ線、各表、スライダー（開始距離・前半の速さ・切り替え時刻）で最速プレイヤーの到達時刻が変わる様子。設計メモ（日本語 10 行以内）。推奨案と、その調整値（開始距離・速さの曲線）を最後に書く。
```

私の接続作業：推奨案の値を `culprit-speed.js`（`START_GAP`・計画）と `state.js`（`CULPRIT_START_Z`）に反映し、`tools/tune-bot.mjs` で見抜き率を測る。

## AIS-28　計算で最適化できる調整値の検査（検討と見本。コードは書かない）

用途：1 面 60 秒・犯人の新しい計画（AIS-27 案 C）・本物の落とし方の変更を入れたあとの、調整値の整合を AI Studio に数式で検査させる。返答の推奨値は、私が `tune` で確かめてから入れる。

```
【背景】歩くだけの白黒ゲーム W1「ピント」（縦画面スマホ）。プレイヤーは駅の通路を奥へ歩き、前を歩く犯人（靴底に欠けがある）を見抜いて、最後の指名時間に犯人をタップする。1 ラウンドは 60 秒、5 ラウンドで全クリ（案）。コードは書かせない。数式・確率・数値の検算と、最適化できる調整値の提案だけを頼む。

【確定している事実（コードの値。実測・設計どおり）】
- 時間：roundSeconds 60 秒、最後の designateSeconds 15 秒が指名時間（ラウンドが進むと 2 秒ずつ減り、下限 12 秒）。確定から 5 秒は取り消せる。
- 速さ：プレイヤーは基準 1.0 m/s。本物のアイテムを itemGoal 個（既定 3、2 ラウンドごとに +1、上限 6）拾うと、そのラウンドの残りは 1.5 m/s。ウンコ（犯人の跡の偽物）を踏むと 0.6 m/s に落ち、2.5 秒続き、1.5 秒で元に戻る（1 回で約 1.3m 遅れる）。stepLimit 5 回踏むとアウト。
- 犯人：基準プレイヤーとの距離が、開始 14m から、前半は 1.15 m/s の早歩き、20〜36 秒でコサインで減速、後半は約 0.49 m/s で歩き、60 秒ちょうどに 1.8m（CATCH_GAP）になる計画。最初から 1.5 倍のプレイヤーでも 1.8m に届くのは 30.7 秒目、5m に入るのは 26 秒目。
- 本物のアイテム：出現確率は 1 秒あたり 0.34 × 残り時間の割合 × dt（時間とともに直線的に減る）。前方 6〜14m にいる人（犯人を含む全員、一様）の足元に出る。拾えるのは足元の判定内に入ったとき。
- 見抜き（指名なしのルールのときの目安）：犯人が目から 5m 以内で、焦点との差 |1/犯人の距離 − 1/焦点| が 0.06 ディオプター以下の間だけ、累計（clue）が増える。clueSeconds 24（ラウンドごとに +1.5、上限 34）に達すれば見抜き。焦点の範囲 0.8〜12m。
- 犯人の跡：歩幅 printStride 1.3m（ラウンドごとに −0.08、下限 0.7）ごとに 1 つ、ウンコか踏んだ足跡。犯人の横揺れ culpritSway 1.45m（+0.1/ラウンド、上限 2 倍）。群衆 17 人。
- ラウンドごとの難しさ（RAMP）：歩幅 −0.08（下限 0.7）、clueSeconds +1.5（上限 34）、itemGoal +1（2 ラウンドごと、上限 6）、横揺れ +0.1、横断歩行者 +0.02 人/s（基準 0 のときは出ない）、指名時間 −2 秒（下限 12）。
- 目標：模擬プレイヤーで clearRate 0.5・spottedRate 0.5（5 ラウンド全クリ後の再調整は未実施）。

【してほしい検討（それぞれ、式→数値→推奨値の順で）】
1. 加速に必要な「本物 3 個」：出現が 0.34×(1−t/60) 個/s のとき、t 秒目までに 3 個以上出る確率（ポアソン近似）と、プレイヤーが実際に拾える割合を仮定（30%・50%・70%）したときの「3 個目を拾う時刻」の分布（中央値・80 パーセンタイル）。最速（30 秒目まで追いつけない設計）で、加速が間に合う時刻の上限（これを過ぎると最速でも 60 秒までに追いつけなくなる時刻）も出す。perSecond と itemGoal の組み合わせで、「平均的な人が 5 ラウンド中 3 ラウンドで加速できる」値の候補を表にする。
2. ウンコの損失：1 回で約 1.3m 遅れる。stepLimit 5 回踏むと最大 6.5m 遅れる。加速の有無と踏んだ回数ごとに、犯人 1.8m に届く時刻を表にする（加速 0〜40 秒の拾得時刻 × 踏んだ回数 0〜5）。「踏みすぎて追いつけない」境目を出す。
3. 焦点の精度：|1/d − 1/f| ≤ 0.06 を、犯人の距離 d = 2・3・5・8・12m ごとに、焦点 f の許容幅（メートル）に直す。5m 以内でしか見抜けない設計が、焦点操作（ピントのリング。1 周で何倍かは不明）にとって易しすぎないか・難しすぎないかの目安を出す。maxDiopter を 0.04・0.06・0.08 にしたときの許容幅も並べる。
4. 5 ラウンドの難しさの曲線：RAMP の値で R1〜R5 の（歩幅・clueSeconds・itemGoal・横揺れ・指名時間）を表にし、「各ラウンドの難しさ」を 1 つの指標（例：必要な加速の速さ、指名時間あたりの判断時間、跡の数）に正規化して折れ線にする。指標が直線的に上がらず、頭打ちや段差になっている箇所を指摘し、平らにする RAMP の値（ステップと上限）を提案する。
5. 跡の数：犯人が歩く距離（開始から 60 秒で約 47m。前半 1.15 m/s・後半 0.49 m/s）を、歩幅 1.3m で割った跡の数（R1〜R5）。ウンコ（踏むと減速）と踏んだ足跡（無害）の比率が不明なので、比率を 0.3・0.5・0.7 としたときの、プレイヤーの進路（幅 約 5m の通路の中で、犯人の通った筋と重なる割合）で踏む確率の期待値を出す。stepLimit 5 が緩すぎる／きつすぎるかを数値で述べる。
6. 指名時間：指名時間 15→13→12→12→12 秒のとき、「見て選ぶ」「確定する」「取り消す」の操作時間（人の反応 0.5〜0.8 秒、選び直し 1 回 0.8 秒など、仮定を明示）に対する余裕。最適な指名時間の下限の目安。
7. そのほか、計算で最適化できそうな調整値（crowdCount、crowdNear、crowdWander、blurStrength、peopleFps など）があれば、根拠となる式と、効果が大きい順の上位 5 件を出す。値が分からないものは「要実測」と書く（推測で数字を作らない）。

【返してほしいもの】
- 単一ファイルの HTML（白・黒・灰のみ、外部ライブラリなし、揺れ・点滅なし、500 行以内）。検討 1〜6 の表とグラフ（スライダーで perSecond・itemGoal・拾える割合・stepLimit・maxDiopter が変えられる）。
- 設計メモ（日本語 15 行以内）。推奨値は「現状 → 提案 → 理由（式の根拠）」で、効果が大きい順に最大 8 件。仮定を置いた箇所は「仮定」と明記する。
- 約束：日本語。コードは書かない。既存の値を勝手に変えた前提で計算しない（上の確定している事実が前提）。
```

私の接続作業：返答の推奨値を `tunables`・`ramp.js` に反映し、`npm run tune` で模擬プレイヤーの clearRate・spottedRate を測る。

## AIS-29　種明かし（3 秒の待ち）に出すチュートリアル 3 枚の候補（見本 HTML・白黒）

用途：ラウンドの結果が出たあと、種明かし（指名した人へズーム → 視点が犯人へ → 結果カード。約 3.35 秒）のあいだ、やり直しは受け付けない。この 3 秒を無駄にせず、1 秒ごとに 1 枚、計 3 枚の「次のラウンドのヒント」画面を重ねて出したい。候補を AI Studio に作らせる。

```
【背景】歩くだけの白黒ゲーム W1「ピント」（縦画面スマホ 390×844。上 3/4 がゲーム画面、下 1/4 が操作域）。プレイヤーは駅の通路を奥へ歩き、前を歩く犯人（靴底に欠けがある人）を見抜き、最後の指名時間（残り 15 秒）に犯人をタップして確定する。1 ラウンド 60 秒、5 ラウンドで全クリ（案）。

【操作（実際の仕様。これを正しく伝えること）】
- 画面の上 3/4 を縦になぞる：足を前に出す／引く。前に出すほど速く歩けるが、床のウンコが速く迫る。
- 画面を横になぞる：左右によける。
- 下 1/4 のリングを上下になぞる：速さレバー。上げるほど速く、下げるほど遅く（ほぼ止まる）歩ける。手を離すとその速さのまま。
- ウンコ（犯人が落とす偽の跡）を踏むと一時的に遅くなり、5 回踏むとアウト。本物のアイテムを 3 個拾うと、残りの時間は 1.5 倍の速さで歩ける。
- 犯人を追い越すと、前だけを映す画面では見えなくなる。ゆっくり歩くか止まれば、犯人が抜き返してくるので、そこでタップして指名する。手前の人に隠れている人は指名できない。
- 指名は残り 15 秒の間に人をタップ →「確定」ボタン。確定から 5 秒は取り消せる。時間切れの時点で指名した人が犯人かどうかで勝ち負けが決まる。

【頼みたいもの】
結果が出たあとの 3 秒（種明かしの間。背景は指名した人と犯人の顔のズームなので、画面の中央は顔が主役）に、1 秒ごとに切り替わる「チュートリアル画面」を 3 枚、候補として出してほしい。
- 1 枚の表示時間は 1 秒。読める字数は 1 枚あたり 12 文字前後、絵（記号）が主役。
- 3 枚で 1 組。内容の候補を 3 組（A・B・C）。組ごとに「何を教えるか」の方針が違うこと。
  - 例の方針：（1）操作の基本（足・よける・速さレバー）、（2）失敗した理由に合わせたヒント（踏みすぎた／取り逃がした／指名を外した、のどれか 1 つで出し分ける）、（3）勝つための考え方（追い越したら止まって待つ・隠れた人は選べない・本物を 3 個で加速）。これ以外の方針を提案してもよい。
- 初回だけ全部出し、2 回目以降は出さない／失敗の理由に合う 1 枚だけにする等、出す頻度の提案も一言添える。
- 白・黒・灰のみ。揺れ・点滅・画面振動はなし。字は大きく（太字）、背景は半透明の黒帯か白帯で、顔のズームの上に重ねても読める。動きは「その場で 1 回だけ出る（フェード 0.15 秒）」程度。録音音声なし。外部ライブラリなし。

【返してほしいもの】
- 単一ファイルの HTML（500 行以内）。390×844 の枠に、3 組 × 3 枚を並べて見られる一覧と、「再生」ボタンで 1 秒ごとに切り替わる動き（背景は灰色のぼかした顔の絵でよい）。
- 各画面の文言（日本語・12 文字前後）と、絵の説明。
- 設計メモ（日本語 10 行以内）。3 組の長所・短所、出す頻度の提案、推奨を 1 組。コードは本体向けには書かない（見本 HTML のみ）。
```

私の接続作業：推奨の 1 組を `render/` の種明かし（`reveal-camera.js` の時間割）に重ね、`test/` で時間割と文言の長さを確かめる。

## AIS-30　旧ルール（見抜きの累計 clue・指名なしモード）とピント状態の撤去設計（検討と手順書。コードは書かない）

用途：ピントを速さレバーに替えたあと、旧ルール（指名なしで、焦点が犯人に合っている秒数を貯めて見抜く clue）がゲームの外側に残っている。効果の高い順にリファクタリングの手順書を AI Studio に作らせ、保護ファイル（私だけが編集）の変更を私が、それ以外を Haiku が担当する分担表にする。

```
【背景】歩くだけの白黒ゲーム W1「ピント」（JS・ESM・外部ライブラリなし・純粋関数の core と描画 render の層構造）。プレイヤーは速さレバー（0.1〜1）で歩く速さを変え、前を歩く犯人を見つけて、残り 15 秒の指名時間に画面の人をタップして確定する。ピント操作は廃止済みで、ピント（player.focus）は sim が近い人に自動で合わせる“ぼかしの見た目だけ”の値。コードは書かせない。設計メモと手順書だけを頼む。

【現状（コードの事実）】
- 旧ルール「見抜きの累計」：player.clue が、犯人が目から 5m 以内で焦点とのずれ |1/犯人の距離−1/焦点| ≤ 0.06 の間だけ増える（sim.js の clueGain）。designateSeconds が 0（指名なし）のときだけ、clue ≥ clueSeconds（既定 24、ラウンドごと +1.5、上限 34）で見抜き（designate.js の isSpotted）。既定は designateSeconds 15 なので、通常のプレイでは clue は勝敗に関わらない。ただし HUD の「見抜き 0〜100%」ゲージ（hud-model.js の clue、ui-layout-hud.js）、音楽の緊張度（audio/music-plan.js）、効果音 spotted（audio/cues.js が clue ≥ clueSeconds で鳴らす）が clue を読んでいる。
- 関連定数：CLUE {range 5, maxDiopter 0.06}、clueSeconds、RAMP.clueSecondsStep/Max（ramp.js。ラウンド案内文「見抜きに N 秒」も作る）、tunables.js の clueSeconds・designateSeconds（min 0＝指名なし）、デバッグパネルの項目。FOCUS {min 0.8, max 12}（自動ピントの範囲として生きている）、PACE.reach*・focusReach・clampFocus（pace.js。ピント操作時代の遺物）、focus-hint.js は削除済み。
- 層と制約：core は render を読まない。src の各ファイルは 219 行以下、test は 400 行以下。保護ファイル（私だけが編集）：src/core/{types,constants,perspective,state,update,foot,body,tunables,sim}.js と src/app/main.js ほか。それ以外は Haiku（小さなモデル）に任せる。Haiku には範囲の明確な機械的作業だけを渡したい。
- テストは約 950 件、npm run verify:quiet（lint・format・型・依存・未使用・重複・テスト）が緑であること。

【頼みたいもの】
1. 撤去すべきものの一覧（clue・clueGain・CLUE・clueSeconds・designateSeconds 0 の分岐・HUD の見抜きゲージ・spotted 音・音楽の clue 項・RAMP の clue 項・デバッグ項目・focus と FOCUS の扱い）。それぞれ「撤去 / 残す / 別の意味に置き換える」を、理由つきで判定する。特に次を決める：
   a. HUD の見抜きゲージが無くなると、左列（ラウンドタグ・タイマー・残り回数・点数・見抜き）に空きができる。何で埋めるか（案を 3 つ。白黒、ゲームを説明しすぎない、犯人の位置を漏らさない）。
   b. 音楽の緊張度は clue の代わりに何を使うか（例：残り時間の割合、犯人との距離は犯人が分かってしまうので不可）。
   c. spotted 効果音は、指名時間の確定／時間切れの判定時に鳴らす形に移せるか。
2. 撤去の順序（依存が逆流しない順）。各ステップを「保護ファイルの変更（私）」と「それ以外（Haiku）」に分け、ステップごとに「変更するファイル」「消えるテスト・書き換えるテスト」「確認コマンド」を書く。途中のステップでも verify:quiet が緑になる順にする。
3. 効果の大きい順の追加リファクタリング候補の提案（上位 5 件）：重複、行数が 219 行ちょうどで余裕のないファイル（wall-posters・toes・smear・prints・fx・music-voices）の分割方針、テストの重複（FakeCtx 等はすでに test/helpers に統合済み）、命名（focusTick が速さレバーの音）など。根拠（何行減る・何が読みやすくなる）を添える。
4. Haiku に渡すタスク指示書の雛形を、ステップごとに 1 つずつ（対象ファイル・禁止ファイル・完了条件・報告形式）。

【返してほしいもの】日本語の設計メモ（表と手順書。800 行以内の単一 HTML でもよい：白黒灰のみ・外部ライブラリなし・揺れ点滅なし）。推奨の最小の手順（3 ステップ以内）を最後に。約束：コードは書かない。確定している事実を変えた前提で考えない。
```

私の接続作業：手順書の「保護ファイル」側を私が行い、「それ以外」を Haiku に渡す。
