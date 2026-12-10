// commitlint：試作フォルダのコミットメッセージを Conventional Commits に揃える。
// 形式：<種類>(<範囲>): <要約>   例）feat(T3): 焦点からの距離でぼかし量を計算
// 範囲は タスクID（tasks/T*.json から自動取得）か、指揮役用の w1 / tooling / docs / deps。
import fs from 'node:fs';

const taskIds = fs
  .readdirSync(new URL('./tasks/', import.meta.url))
  .filter((f) => /^T\d+\.json$/.test(f))
  .map((f) => f.replace('.json', ''));

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-empty': [2, 'never'],
    'scope-enum': [2, 'always', [...taskIds, 'w1', 'tooling', 'docs', 'deps']],
    'subject-case': [0],
    'header-max-length': [2, 'always', 100],
  },
};
