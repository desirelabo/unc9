// 取り込み（finish）と中止（abort）。統合ブランチへの書き込みはロックで1つずつ行う。
import { simpleGit } from 'simple-git';
import fs from 'node:fs';
import path from 'node:path';
import { DONE_TAG, checkTask, integrationBranch, loadTasks } from './tasklib.mjs';

const STALE_MS = 10 * 60 * 1000;

async function lockPath(cfg) {
  const common = (await simpleGit(cfg.repoDir).revparse(['--git-common-dir'])).trim();
  return path.resolve(cfg.repoDir, common, 'w1-task.lock');
}

/**
 * 排他ロック。別の finish が実行中なら失敗させる（待たずに知らせる）。
 * @template T
 * @param {import('./tasklib.mjs').TaskConfig} cfg
 * @param {() => Promise<T>} fn
 */
export async function withLock(cfg, fn) {
  const p = await lockPath(cfg);
  if (fs.existsSync(p) && Date.now() - fs.statSync(p).mtimeMs > STALE_MS) fs.rmSync(p);
  let fd;
  try {
    fd = fs.openSync(p, 'wx');
  } catch {
    throw new Error(`別のタスクが取り込み中です（${p}）。終わってから再実行してください`);
  }
  try {
    fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
    return await fn();
  } finally {
    fs.closeSync(fd);
    fs.rmSync(p, { force: true });
  }
}

async function assertClean(git, where) {
  const st = await git.status();
  if (!st.isClean())
    throw new Error(`${where} に未コミットの変更があります: ${st.files.map((f) => f.path).join(', ')}`);
}

/**
 * タスクを統合ブランチに取り込む。
 * 1) 作業フォルダが全部コミット済みか確認
 * 2) 最新の統合ブランチを作業ブランチへ取り込む（他タスクの成果と合わせて検査するため）
 * 3) 担当範囲と全検査
 * 4) 統合ブランチへ --no-ff で取り込み、作業フォルダとブランチを片付ける
 */
export async function finishTask(cfg, id) {
  const { tasks } = loadTasks(cfg);
  const task = tasks[id];
  if (!task) throw new Error(`タスク ${id} がありません`);
  const wt = path.join(cfg.worktreeRoot, id);
  const branch = `${cfg.branchPrefix}${id}`;
  return withLock(cfg, async () => {
    const wgit = simpleGit(wt);
    const mgit = simpleGit(cfg.repoDir);
    const base = await integrationBranch(cfg);
    const current = (await mgit.revparse(['--abbrev-ref', 'HEAD'])).trim();
    if (current !== base)
      throw new Error(`メインの作業フォルダが統合ブランチ ${base} ではありません（${current}）`);
    await assertClean(wgit, `${id} の作業フォルダ`);
    await assertClean(mgit, 'メインの作業フォルダ');
    await wgit.merge([base, '--no-edit']);
    const result = await checkTask(cfg, id);
    if (!result.ok) return { merged: false, ...result };
    await mgit.merge([branch, '--no-ff', '-m', mergeMessage(id, task.title)]);
    await mgit.raw(['worktree', 'remove', '--force', wt]);
    await mgit.deleteLocalBranch(branch, true);
    return { merged: true, ...result };
  });
}

/** 取り込みコミットのメッセージ（Conventional Commits 形式＋完了の目印） */
const mergeMessage = (id, title) => `chore(${id}): ${title}を取り込み ${DONE_TAG(id)}`;

/** タスクを中止して作業フォルダとブランチを捨てる（統合ブランチには影響しない）。 */
export async function abortTask(cfg, id) {
  const mgit = simpleGit(cfg.repoDir);
  const wt = path.join(cfg.worktreeRoot, id);
  if (fs.existsSync(wt)) await mgit.raw(['worktree', 'remove', '--force', wt]);
  await mgit.raw(['worktree', 'prune']);
  const branch = `${cfg.branchPrefix}${id}`;
  if ((await mgit.branchLocal()).all.includes(branch)) await mgit.deleteLocalBranch(branch, true);
}
