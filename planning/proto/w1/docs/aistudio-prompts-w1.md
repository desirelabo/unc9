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
