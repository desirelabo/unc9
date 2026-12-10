#!/usr/bin/env node
// タスク管理 CLI
//   node tools/task.mjs status            一覧（状態は git から導く）
//   node tools/task.mjs validate          タスク定義の整合性検査
//   node tools/task.mjs start  T3         ブランチと worktree を作る
//   node tools/task.mjs brief  T3         Haiku に渡す指示文を出力
//   node tools/task.mjs check  T3         担当範囲＋全検査（作業者が報告前に実行）
//   node tools/task.mjs review T3         レビュー資料（差分つき）をファイルに書き出す
//   node tools/task.mjs finish T3         統合ブランチへ取り込み（指揮役が実行）
//   node tools/task.mjs abort  T3         中止して片付け
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { simpleGit } from 'simple-git';
import {
  abortTask,
  checkTask,
  finishTask,
  loadTasks,
  makeConfig,
  reviewPackage,
  startTask,
  statusAll,
  validateTasks,
} from './tasklib.mjs';
import { renderBrief } from './brief.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

async function config() {
  // worktree の中から実行しても、メインの作業フォルダを基準にする
  const common = (await simpleGit(here).revparse(['--git-common-dir'])).trim();
  const repoDir = path.dirname(path.resolve(here, common));
  return makeConfig({ repoDir, integration: process.env.W1_INTEGRATION || undefined });
}

const MARK = { done: '✔ 完了', active: '● 作業中', ready: '○ 着手可', blocked: '× 待ち' };

const commands = {
  async status(cfg) {
    for (const r of await statusAll(cfg)) {
      const dep = r.depends.length ? `（依存: ${r.depends.join(', ')}）` : '';
      console.log(`${r.id.padEnd(4)} ${MARK[r.state].padEnd(6)} ${r.title}${dep}`);
    }
  },
  async validate(cfg) {
    const errs = validateTasks(loadTasks(cfg));
    if (errs.length) throw new Error(`タスク定義にエラー:\n- ${errs.join('\n- ')}`);
    console.log('タスク定義: 問題なし');
  },
  async start(cfg, id) {
    console.log(`作業フォルダ: ${await startTask(cfg, id)}`);
  },
  async brief(cfg, id) {
    console.log(renderBrief(cfg, loadTasks(cfg).tasks[id]));
  },
  async review(cfg, id) {
    console.log(`レビュー資料: ${await reviewPackage(cfg, id)}`);
  },
  async check(cfg, id) {
    report(await checkTask(cfg, id));
  },
  async finish(cfg, id) {
    const r = await finishTask(cfg, id);
    report(r);
    console.log(r.merged ? `${id} を統合ブランチに取り込みました` : `${id} は取り込みませんでした`);
  },
  async abort(cfg, id) {
    await abortTask(cfg, id);
    console.log(`${id} を中止しました`);
  },
};

function report(r) {
  console.log(`変更ファイル: ${r.changed.length ? r.changed.join(', ') : 'なし'}`);
  if (r.violations.length) console.log(`担当外の変更: ${r.violations.join(', ')}`);
  console.log(`検査: ${r.verify.ok ? '合格' : '不合格'}`);
  if (!r.verify.ok) console.log(r.verify.output.slice(-4000));
  if (!r.ok) process.exitCode = 1;
}

const [cmd, id] = process.argv.slice(2);
if (!commands[cmd]) {
  console.error(
    '使い方: node tools/task.mjs <status|validate|start|brief|check|review|finish|abort> [タスクID]',
  );
  process.exit(2);
}
try {
  await commands[cmd](await config(), id);
} catch (e) {
  console.error(/** @type {Error} */ (e).message);
  process.exit(1);
}
