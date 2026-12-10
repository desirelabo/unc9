// タスク定義から、Haiku に渡す指示文を組み立てる（指示のぶれをなくすため手書きしない）。
import path from 'node:path';

const list = (items) => items.map((s, i) => `${i + 1}. ${s}`).join('\n');

/**
 * @param {import('./tasklib.mjs').TaskConfig} cfg
 * @param {any} task
 */
export function renderBrief(cfg, task) {
  if (!task) throw new Error('タスクがありません');
  const wt = path.join(cfg.worktreeRoot, task.id);
  const proto = path.join(wt, cfg.protoRel);
  return `あなたは ${task.id}「${task.title}」の担当です。以下を厳守してください。

【目的】
${task.goal}

【作業場所】
${proto}
（このフォルダの外に書き込まないこと。メインのリポジトリ ${cfg.repoDir} は読むだけ）

【前提として必ず読むもの】
- ${proto}/ARCHITECTURE.md（層の依存方向と状態の扱い）
- ${proto}/CONTRACT.md（関数の形と座標系。ここに書かれた形を変えない）
- ${proto}/src/core/types.js（共通の型）
${(task.reads ?? []).map((r) => `- ${proto}/${r}`).join('\n')}

【やること】
${list(task.steps)}

【担当ファイル（これ以外は編集・新規作成しない）】
${task.owns.map((f) => `- ${f}`).join('\n')}

【やらないこと】
- 担当ファイル以外の変更（package.json、設定ファイル、src/core/types.js、src/app/main.js を含む）
- 依存パッケージの追加
- git の push、rebase、他ブランチの操作（コミットは作業ブランチ上でのみ可）
${(task.avoid ?? []).map((a) => `- ${a}`).join('\n')}

【完了条件】
${list(task.done)}

【確認手順】
cd ${proto}
npm run verify              # 構文・整形・型・テスト
node tools/task.mjs check ${task.id}   # 担当範囲の検査（合格するまで報告しない）
git add <担当ファイル> && git commit -m "${task.id}: <要約>"

【報告の形式】
- 変更したファイル一覧
- 完了条件それぞれの結果（確認したコマンドと出力の要点）
- できなかったこと
- 推測で決めたこと（指示に書かれていなかった判断）
`;
}
