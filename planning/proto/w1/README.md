# W1 ピント試作（白黒・縦画面）

一人称でホームを歩き、焦点（ピント）を操作して、群衆の中から跡を残す犯人を指名する試作。
複数のタスクを並行して進めても崩れないよう、設計の決まりと git の運用を仕組みにしてある。

- 設計の決まり：[ARCHITECTURE.md](ARCHITECTURE.md)
- 関数の約束：[CONTRACT.md](CONTRACT.md)
- タスク定義：`tasks/T*.json`
- 導入したライブラリとスキルの調査記録：[docs/TOOLING.md](docs/TOOLING.md)
- 手順スキル：`/.claude/skills/w1-director`（指揮役）、`/.claude/skills/w1-worker`（作業者）

## 準備

```bash
cd planning/proto/w1
npm install        # husky が git フックを有効にする
```

## 動かす

```bash
npm run dev        # http://localhost:5174/?seed=1
```

## 検査

```bash
npm run verify     # ESLint ＋ Prettier ＋ 型 ＋ 依存グラフ ＋ 未使用 ＋ 重複 ＋ テスト
```

## タスクの進め方（並行作業）

git の操作はすべて `simple-git` 経由。1タスク＝1ブランチ（`task/w1/T3` など）＋1 worktree（別フォルダ）。
状態はファイルに書かず git から導くので、同時に何本走っても状態の書き込みで衝突しない。

```bash
node tools/task.mjs status         # 一覧（✔完了 ●作業中 ○着手可 ×待ち）
node tools/task.mjs start T3       # ブランチと作業フォルダを作る（../unc9-worktrees/T3）
node tools/task.mjs brief T3       # 作業者（Haiku）に渡す指示文を出力
node tools/task.mjs check T3       # 担当外の変更がないか＋全検査（作業者が報告前に実行）
node tools/task.mjs review T3      # レビュー資料（差分つき）をファイルに書き出す
node tools/task.mjs finish T3      # 最新の統合ブランチと合わせて再検査し、合格なら取り込む
node tools/task.mjs abort T3       # 中止して片付け
```

### 安全装置

| 起こりうる事故                                       | 防ぎ方                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| 2つのタスクが同じファイルを書き換える                | 担当ファイルの重複を `validate` が禁止                             |
| 作業者が担当外のファイルを触る                       | `check` / `finish` が未コミット分も含めて検出し、取り込まない      |
| 依存先が終わる前に着手する                           | `start` が拒否（状態「待ち」）                                     |
| 他のタスクの成果と組み合わせると壊れる               | `finish` は最新の統合ブランチを取り込んでから再検査                |
| 2つの取り込みが同時に走る                            | ロックで1つずつ。重なったら待たずにエラーで知らせる                |
| 未コミットのまま取り込む                             | 作業フォルダ・メインとも未コミットがあれば拒否                     |
| 共有した node_modules が誤ってコミットされる・消える | git 全体の除外設定に追加。取り込み後も本体は残ることをテストで確認 |
| 作業ブランチが外に出る                               | タスク用ブランチはローカルのみ。プッシュするのは統合ブランチだけ   |
