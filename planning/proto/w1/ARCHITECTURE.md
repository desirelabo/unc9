# 設計の決まりごと（スパゲティ化を防ぐ仕組み）

この試作は、複数の作業者（Haiku のサブエージェントなど）が同時に手を入れることを前提にしている。
「気をつける」ではなく、**守らないと検査に落ちる仕組み**で品質を保つ。

## 1. 層と依存方向

```
            ┌──────────── app（組み立ての起点：main.js / loop.js）────────────┐
            │                  すべての層を import できる                      │
            ▼                  ▼                  ▼                  ▼
        render              input              debug               core
   （描画：読むだけ）  （入力→Action）    （調整パネル）     （純粋な計算）
            │                  │                  │
            └──────────────────┴──────────────────┴──────► core だけを import できる
```

| 層     | 役割                                | import してよい層 | 禁止                                         |
| ------ | ----------------------------------- | ----------------- | -------------------------------------------- |
| core   | 状態・計算・ルール（純粋関数）      | core              | DOM・ブラウザ API、他の全層                  |
| render | 状態を読んで Canvas に描く          | core              | 状態の書き換え、input / debug / app          |
| input  | 画面操作を Action に変える          | core              | 状態の書き換え、render / debug / app         |
| debug  | 調整用の数値パネル                  | core              | render / input / app                         |
| audio  | 状態を読んで音を鳴らす（Web Audio） | core              | 状態の書き換え、render / input / debug / app |
| app    | 各層をつなぐ                        | すべて            | ロジックを書くこと（つなぐだけ）             |

強制のしくみ：`eslint.config.js` の eslint-plugin-boundaries（`boundaries/dependencies`・`boundaries/no-unknown-files`）と `no-restricted-globals`、さらに依存グラフ全体を dependency-cruiser（`.dependency-cruiser.cjs`：循環・孤立・逆流）で二重に検査する。依存の図は `docs/dependency-graph.mmd`（`npm run deps:graph` で更新）。
効いていることは `test/architecture.test.js` が、わざと違反したコードで毎回確認している。

## 2. データの流れ（一方向）

```
入力（pointer / wheel）──► Action ──► core/update.js ──► 新しい WorldState ──► render
                                     │  1. Action を反映（速さ・足・よけ・指名）
                                     │  2. sim.advance（移動・跡）
                                     │  3. rules.evaluateRound（勝敗）
```

- 状態を変えてよいのは core だけ。core の関数は **新しい状態を返し、引数を書き換えない**。
- 開発中（`?dev=0` を付けない限り）は、描画に渡す前に状態を `deepFreeze` する。描画や入力が状態を書き換えると、その場で例外になる。
- 乱数はシード固定（`createRng`）。同じシードなら同じ展開になり、不具合を再現できる。

## 3. 大きさと複雑さの上限（ESLint で強制）

| 規則                   | 上限   |
| ---------------------- | ------ |
| 1ファイルの行数（src） | 200 行 |
| 1関数の行数            | 60 行  |
| 分岐の数（complexity） | 10     |
| 入れ子の深さ           | 3      |
| 引数の数               | 4      |

超えそうなら、ファイルや関数を分ける合図。上限を緩めるのは指揮役の判断でのみ行う。

## 4. 型

- `src/core/types.js` に共通の型（JSDoc）を置き、`tsc --checkJs`（strict）で全ファイルを型検査する。
- ビルド工程は持たない（ブラウザで `index.html` をそのまま開ける）。

## 5. 変更の担当（所有権）

- 各ファイルは **ちょうど1つのタスク、または指揮役** が担当する（`tasks/*.json` の `owns`、`tasks/_protected.json`）。
- 分け方はフォルダ単位（表は `CONTRACT.md` の「フォルダごとの担当」）。命名ルールは `test/naming.test.js` が検査する。
- 2つのタスクが同じファイルを担当することは、`node tools/task.mjs validate` が禁止する。
- だから並行作業でも、同じファイルを同時に書き換える衝突が原理的に起きない。

## 6. 検査の関門（3段）

| 関門                                    | タイミング     | 内容                                          |
| --------------------------------------- | -------------- | --------------------------------------------- |
| pre-commit（husky + lint-staged）       | コミット時     | 変更したファイルだけ ESLint と Prettier       |
| task check / finish                     | タスクの完了時 | 担当外の変更がないか ＋ `npm run verify` 全体 |
| pre-push（husky）・CI（GitHub Actions） | プッシュ時     | タスク定義の検証 ＋ `npm run verify` 全体     |
