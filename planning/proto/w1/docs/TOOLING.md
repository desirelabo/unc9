# 公開ライブラリとスキルの調査・導入記録

調査日：2026-12-10。目的は「スパゲティ化を防ぐ」「複数タスクの並行作業に耐える」「既存のライブラリとスキルを活用する」。
判断基準：(1) 目的への効き目、(2) この環境（使い捨てのクラウドコンテナ、ブラウザ向け素の JS、ひとり＋Haiku 作業者）で再現できるか、(3) 既存の仕組みと二重・矛盾にならないか、(4) ライセンス。

## 導入したもの

### コードの構造を守る

| ライブラリ               | 版・ライセンス | 役割                                                                                      | 既存の仕組みとの関係                                            |
| ------------------------ | -------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| eslint-plugin-boundaries | 7.4.5・MIT     | 層（core / render / input / debug / app）の依存方向を宣言的に強制。層の外のファイルも検出 | 手書きの `no-restricted-imports` を置き換え（一本化）           |
| dependency-cruiser       | 18.9.1・MIT    | 依存グラフ全体の検査：循環依存、どこからも使われないファイル、層の逆流。Mermaid 図の生成  | ESLint はファイル単位で循環や孤立が見えないため、その穴を埋める |
| knip                     | 6.55.0・ISC    | 使われていないファイル・export・依存パッケージの検出                                      | ESLint はプロジェクト全体の使用状況を知らないため補完           |
| jscpd                    | 5.4.3・MIT     | コードの重複（コピペ）検出。src の重複率 3% 超で不合格                                    | 新規                                                            |

### git の運用を守る

| ライブラリ                             | 版・ライセンス | 役割                                                                                    |
| -------------------------------------- | -------------- | --------------------------------------------------------------------------------------- |
| simple-git                             | 4.3.0・MIT     | タスク管理ツールの git 操作（worktree・ブランチ・取り込み・差分）すべて                 |
| husky                                  | 9.1.7・MIT     | git フック（pre-commit / commit-msg / pre-push）。タスクの作業フォルダにも共有          |
| lint-staged                            | 17.7.0・MIT    | コミット時に変更ファイルだけ ESLint・Prettier                                           |
| @commitlint/cli ＋ config-conventional | 21.3.0・MIT    | 試作フォルダのコミットを Conventional Commits に統一。範囲（scope）はタスクIDなどに限定 |

### スキル（`.claude/skills/`）

| スキル                         | 出典                            | 役割                                                                                        |
| ------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------- |
| w1-director                    | 自作                            | 指揮役の手順：着手 → 作業者の起動（モデル明示）→ 実物での受け入れ確認 → 取り込み → プッシュ |
| w1-worker                      | 自作                            | 作業者の手順：読む順番、担当範囲、検査、コミット形式、検査エラーの読み方、報告              |
| test-driven-development        | obra/superpowers（MIT、無改変） | テストを先に書き、失敗を確認してから実装する                                                |
| verification-before-completion | obra/superpowers（MIT、無改変） | 「合格」と言う前に実行して確かめる。作業者の自己申告を信じない                              |

superpowers の subagent-driven-development からは、仕組みではなく考え方を取り入れた：

- 作業者の詳しい報告はファイルに書かせ、返答は短くする（指揮役の文脈を汚さない）→ `brief` に報告ファイルの決まりを追加
- レビューには差分を貼らず、差分をまとめたファイルのパスを渡す → `node tools/task.mjs review` を追加
- 作業者にサブエージェントを起動させない、モデルは必ず明示する → 両スキルに明記
- 記憶より記録を信じる（要約後の二重依頼を防ぐ）→ 状態は git から導く（既存の設計と一致）

## 導入しなかったもの（理由つき）

| 候補                                                                           | 理由                                                                                                                                                     |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| superpowers の subagent-driven-development / using-git-worktrees（スキル本体） | 独自の作業場所・台帳・スクリプトを持ち、こちらのタスク管理ツール（担当範囲の検査つき）と手順が二重になる。混在させると作業者が迷う。考え方だけ取り入れた |
| 共有用スキル集の worktree 管理スキル（Wirasm、Spillwave、joyco-studio など）   | 同上。担当ファイルの排他や取り込み前の再検査がない                                                                                                       |
| Worktrunk / git-worktree-runner（CLI）                                         | Rust 製／Bash 製の単体ツール。使い捨てコンテナでは毎回の導入が必要で、機能もタスク管理ツールと重なる                                                     |
| Mergiraf（構文を理解するマージ）                                               | 有用だが Rust 製の単体ツール（GPLv3）。担当ファイルの排他で衝突自体がほぼ起きない設計なので、現時点では効果が小さい。衝突が増えたら再検討                |
| Madge                                                                          | 依存の可視化が中心で、規則の強制は dependency-cruiser の方が強い                                                                                         |
| isomorphic-git / nodegit / dugite                                              | git 本体が使える環境なので、薄い simple-git で十分。nodegit はネイティブ部品が重い                                                                       |
| lefthook                                                                       | husky で足りている。乗り換えの利点が小さい                                                                                                               |
| Claude Code の worktree 分離（Agent の isolation）                             | 使えるが、担当範囲の検査・取り込み前の再検査がないため、タスク管理ツールの `start` を使う                                                                |

## 検査の全体像（`npm run verify`）

1. ESLint（層の依存方向・層の外のファイル・core の DOM 禁止・大きさと複雑さ）
2. Prettier（整形）
3. TypeScript（JSDoc の型、strict）
4. dependency-cruiser（循環・孤立・層の逆流）
5. knip（未使用のファイル・export・依存）
6. jscpd（重複）
7. Vitest（約束・層ルールの効き目・タスク管理ツールの動作）

## 参考にした情報源

- [eslint-plugin-boundaries（npm）](https://npmjs.com/package/eslint-plugin-boundaries)、[GitHub](https://github.com/javierbrea/eslint-plugin-boundaries)
- [Taking frontend architecture serious with dependency-cruiser（Xebia）](https://xebia.com/blog/taking-frontend-architecture-serious-with-dependency-cruiser/)
- [Dependency Cruiser: Restrict Imports in JavaScript（Atomic Object）](https://spin.atomicobject.com/dependency-cruiser-imports/)
- [Knip（Smashing Magazine）](https://smashingmagazine.com/2023/08/knip-automated-tool-find-unused-files-exports-dependencies/)
- [jscpd（npm）](https://npmjs.com/package/jscpd)、[jscpd 5.4.3 README](https://unpkg.com/jscpd@5.4.3/README.md)
- [commitlint 移行ガイド](https://commitlint.js.org/support/upgrade.html)
- [Mergiraf（docs.rs）](https://docs.rs/crate/mergiraf/latest/source/README.md)、[LWN の解説](https://lwn.net/SubscriberLink/1042355/434ad706cc594276/)
- [obra/superpowers：using-git-worktrees（mintlify）](https://www.mintlify.com/obra/superpowers/skills/using-git-worktrees)、[ワークフロー概要](https://mintlify.com/obra/superpowers/concepts/workflow)
- [anthropics/skills](https://github.com/anthropics/skills)
- [Worktrunk（docs.rs）](https://docs.rs/crate/worktrunk/0.55.0/source/README.md)、[git-worktree-runner](https://github.com/REN-100/git-worktree-runner)
- worktree 系スキルの一覧：[skills.sh（Wirasm）](https://skills.sh/wirasm)、[Spillwave parallel-worktrees](https://skillsmp.com/creators/spillwavesolutions/parallel-worktrees)、[joyco-studio parallel-claudes](https://skills.sh/joyco-studio/skills/parallel-claudes)
