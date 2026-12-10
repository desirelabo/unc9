---
name: w1-director
description: Use when running W1 prototype tasks (planning/proto/w1) with Haiku subagents — starting tasks, dispatching workers, reviewing, merging and pushing. Covers the task tool, dispatch template, review gate and merge order.
---

# W1 指揮役の手順

W1 試作（`planning/proto/w1/`）のタスクを、Haiku の作業者に並行して実装させるときの手順。
設計判断・レビュー・取り込み・プッシュは指揮役の仕事。作業者には判断を任せない。

## 前提（毎回確認）
- 統合ブランチ＝メインの作業フォルダで今チェックアウトしているブランチ。プッシュしてよいのはこれだけ。
- タスク用ブランチ `task/w1/T*` はローカル専用。プッシュしない。
- 状態はファイルでなく git から導く。会話の記憶より `node tools/task.mjs status` と `git log` を信じる（要約後に作業を二重に依頼する事故を防ぐ）。

## 1. 着手
```bash
cd planning/proto/w1
node tools/task.mjs status          # ○ 着手可 を選ぶ
node tools/task.mjs start T3        # ../unc9-worktrees/T3 ができる
node tools/task.mjs brief T3        # 作業者への指示文
```
- 同時に走らせてよいのは「着手可」のタスクだけ。担当ファイルが重ならないことは `validate` が保証している。
- 指示文は手で書き換えない。足りなければ `tasks/T3.json` を直してから `brief` し直す（タスク定義が唯一の正）。

## 2. 作業者の起動
Agent ツールで起動する。**モデルは必ず明示する**（省略すると高価なモデルを引き継ぐ）。
- 作業者は **`model: "haiku"` に統一する**（ユーザーの指示）。
- 判断が要りそうなタスクは、モデルを上げるのではなく、タスク定義の手順を具体的にして Haiku でこなせる粒度に分ける。
- Haiku で2回差し戻しても直らないときだけ、ユーザーに断ったうえで指揮役が引き取る。
- 指示文（`brief` の出力）をそのまま prompt にする。過去のタスクの経緯は貼らない。
- `isolation` は指定しない（作業フォルダは `start` が用意済み）。
- 作業者には別のサブエージェントを起動させない（指示文に記載済み）。

## 3. 受け入れ確認（報告を信じない）
作業者の「完了」は自己申告。必ず実物で確かめる。
```bash
node tools/task.mjs check T3        # 担当外の変更なし＋全検査
node tools/task.mjs review T3       # 差分をファイルに書き出す（中身は自分の文脈に貼らない）
```
- 報告の詳細は `../unc9-worktrees/_reports/T3.md` にある。
- 描画系（T2 など）は画面を撮って見る。数値の完了条件はコマンドの出力で確認する。
- レビューを別のエージェントに頼む場合は、レビュー資料・報告ファイル・タスク定義の3つのパスだけを渡す。「この指摘はしないで」と先回りしない。

## 4. 差し戻し
- 同じ作業者に、具体的な不合格点と再現コマンドを送る（SendMessage）。
- 2回直らなければ指揮役が引き取るか、タスク定義を見直す。原因が「指示の曖昧さ」なら定義側を直す。

## 5. 取り込みとプッシュ
```bash
cd /home/user/unc9 && git status    # メインの作業フォルダが未コミットなしであること
cd planning/proto/w1
node tools/task.mjs finish T3       # 最新の統合ブランチと合わせて再検査 → 合格なら取り込み
```
- 取り込みはロックで1つずつ。「取り込み中」と出たら、もう一方が終わってから再実行。
- 波（同時に走らせたまとまり）が全部取り込めたら、統合ブランチをプッシュする（pre-push で全検査が走る）。
- 波ごとにユーザーへ画面と結果を見せ、続けるかを確認する。

## 6. 中止
```bash
node tools/task.mjs abort T3        # 作業フォルダとブランチを捨てる。統合ブランチには影響しない
```

## 指揮役だけが変えるもの
`tasks/_protected.json` のファイル（型・定数・投影・update・main.js など）と `tasks/*.json`。
約束（CONTRACT.md）を変えたら、影響するタスクの定義と指示文も同じコミットで直す。

## コミットメッセージ
試作フォルダを含むコミットは Conventional Commits（commitlint が検査）。
範囲はタスクID か `w1` / `tooling` / `docs` / `deps`。例：`chore(tooling): レビュー資料の書き出しを追加`
