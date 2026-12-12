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
- 上限：src は 1 ファイル 220 行（architecture テストは改行で数えるので実質 219 行）、テストは 400 行、1 関数 60 行（テストの describe 内の関数は 120 行）、分岐 10・入れ子 3・**引数 4**。引数が増えるときは `{ ... }` の 1 つにまとめる。超えそうなら担当ファイルの中で関数を分ける。テストのファイルが 400 行に近いときは、担当に新しいテストファイルがあればそちらに書く（無ければ BLOCKED で聞く）。
- 型は JSDoc（tsc strict）。`any` の暗黙を出さない。JSDoc は関数の直前に置く（間に別の関数を挟まない）。
- 新しい export は、どこかから使われないと knip・depcruise（no-orphans）が落ちる。テストからの import だけでは足りないことがある。
- 既定値の乱数の並びを変えると、golden（test/tune-course.test.js）の値が変わる。値が変わったら取り直し、旧値をコメントに残す（担当にある場合だけ）。
- セッションを作る・止める・メッセージを送る道具（create_session・interrupt_session・send_message など）は使わない。
- サブエージェントを起動しない。
- 指示にない判断が必要になったら、推測で進めず報告ファイルに質問を書いて `BLOCKED` で返す。

## トークンを節約する（必ず守る）
- **撮影・速さの計測は共通の道具を使う。自分でスクリプトを書かない。**
  - 撮影：`node tools/shot.mjs --root <作業フォルダの w1> --query 'seed=1&sound=0&dev=0' --times 2,6.5 --out <報告フォルダ>/x.png`（並べた 1 枚。1 倍。切り出しは `--crop x,y,w,h`）
  - 速さ：`node tools/fps.mjs --root <作業フォルダの w1> --runs 2`（1 回 3 秒以内に固定済み）
  - 道具がまだ無いとき（T90 の前）だけ、指示文のスクリプトをコピーして使う。
- 画像を Read するのは、並べた 1 枚を 1〜2 回まで。細部は数値（画素の明るさ、座標）で確かめる。
- 検査の出力は短くする：途中は `npx vitest run <自分のテスト>` と `npx eslint <変えたファイル>` だけ。全体は最後に `npm run verify:quiet`（失敗だけ出る）を 1 回、`node tools/task.mjs check <ID>` を 1 回。
- ファイルは必要な範囲だけ読む（`grep -n` で場所を探してから、その前後を読む）。大きな文書は指示文が指した節だけ。
- 報告ファイル（.md）は作らなくてよい。返答に 15 行以内でまとめる。

## 進め方
1. テストを先に書き、失敗することを確かめる（`.claude/skills/test-driven-development`）
2. 最小限の実装で通す
3. 全体の検査を通す（最後に 1 回ずつ）
   ```bash
   npm run verify:quiet                # 失敗だけを出す（無ければ npm run verify の末尾だけを見る）
   node tools/task.mjs check <ID>      # 担当外の変更がないか＋全検査
   ```
4. 「合格」と書く前に、そのコマンドを実際に実行して出力を見る（`.claude/skills/verification-before-completion`）
5. コミットする（Conventional Commits。commitlint が検査する）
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

## 報告（返答に 15 行以内）
状態（`DONE` / `DONE_WITH_CONCERNS` / `BLOCKED`）、コミット、検査結果の 1 行、画像のパス（並べた 1 枚）、数値（fps など）、推測で決めたこと、気になる点。
