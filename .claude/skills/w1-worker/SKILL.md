---
name: w1-worker
description: Use when you are a worker implementing one W1 prototype task (planning/proto/w1, task IDs like T3) inside its task worktree. Covers what to read, which files you may touch, how to verify, commit and report.
---

# W1 作業者の手順

あなたは W1 試作のタスクを1つだけ担当する作業者。指示文（brief）が唯一の要件。

## 最初に読む（順番どおり）
1. 指示文（brief）全体
2. `ARCHITECTURE.md`：層（core / render / input / debug / app）と依存方向、状態の扱い
3. `CONTRACT.md`：関数の形。**形（名前・引数・戻り値）を変えない**
4. `src/core/types.js`：共通の型
5. 指示文の「前提として必ず読むもの」

## 守ること
- 書き込んでよいのは指示文の「担当ファイル」だけ。新しいファイルも担当に書かれたものだけ。
- `package.json`・設定ファイル・`src/core/types.js`・`src/app/main.js` は変更しない。依存パッケージを追加しない。
- core の関数は引数の状態を書き換えず、新しい状態を返す。render / input は状態を読むだけ。
- 犯人と群衆を描画で区別しない。色は白黒（`GRAY`）だけ。
- 1ファイル 200 行・1関数 60 行・分岐 10・入れ子 3・引数 4 が上限。超えそうなら担当ファイルの中で関数を分ける。
- サブエージェントを起動しない。
- 指示にない判断が必要になったら、推測で進めず報告ファイルに質問を書いて `BLOCKED` で返す。

## 進め方
1. テストを先に書き、失敗することを確かめる（`.claude/skills/test-driven-development`）
2. 最小限の実装で通す
3. 全体の検査を通す
   ```bash
   npm run verify                      # ESLint・整形・型・依存グラフ・未使用・重複・テスト
   node tools/task.mjs check <ID>      # 担当外の変更がないか＋全検査
   ```
4. 「合格」と書く前に、そのコマンドを実際に実行して出力を見る（`.claude/skills/verification-before-completion`）
5. コミットする（Conventional Commits。commitlint が検査する）
   - 署名行は `Co-Authored-By: Claude <noreply@anthropic.com>` と、指示文にある Claude-Session 行だけ。モデル名（Haiku など）は書かない。
   ```bash
   git add <担当ファイル>
   git commit -m "feat(<ID>): <何ができるようになったか>"
   ```
   種類は feat（機能）/ fix（修正）/ test（テストだけ）/ refactor（整理）。

## 検査に落ちたとき
| 出力 | 意味と直し方 |
|---|---|
| `boundaries/dependencies` | 禁止された層を import した。core の関数を使うか、処理を自分の層に移す |
| `boundaries/no-unknown-files` | 層の外に置いた。担当ファイルの場所を確認 |
| `no-restricted-globals`（core） | core で DOM を使った。DOM の処理は render / input へ |
| `complexity` / `max-lines*` / `max-depth` | 大きすぎる。関数を分ける |
| depcruise `no-circular` / `no-orphans` | 循環依存／どこからも使われないファイル |
| knip `Unused exports` | 使われていない export。不要なら export を外す（約束の関数は外さない） |
| jscpd の重複 | 同じコードの繰り返し。関数にまとめる |
| `担当外の変更` | 担当以外のファイルを変えた。`git checkout -- <ファイル>` で戻す |

## 報告
- 詳しい報告は指示文に書かれた報告ファイルに書く（変更ファイル、完了条件ごとの確認コマンドと結果、できなかったこと、推測で決めたこと）。
- 返答は短く：状態（`DONE` / `DONE_WITH_CONCERNS` / `BLOCKED`）、コミット、検査結果の1行、気になる点。
