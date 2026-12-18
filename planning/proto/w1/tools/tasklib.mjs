// タスク管理の中核。git の操作はすべて simple-git（既存ライブラリ）経由で行う。
// 方針：
//  - 1タスク = 1ブランチ（task/w1/<ID>）＋ 1 worktree（作業フォルダの分離）
//  - タスクが触ってよいファイルは tasks/<ID>.json の owns に列挙したものだけ
//  - 状態（未着手／作業中／完了）はファイルに書かず git から導く（並行作業でも衝突しない）
//  - 統合ブランチへの取り込みはロックで直列化し、取り込み前に最新の統合ブランチで再検査する
import { simpleGit } from 'simple-git';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const DONE_TAG = (id) => `[task:${id}]`;
const ALLOWED_ROOTS = ['src/', 'test/', 'tools/'];
const ID_RE = /^T\d+$/;

/**
 * @typedef {object} TaskConfig
 * @property {string} repoDir        リポジトリの最上位（メインの作業フォルダ）
 * @property {string} protoRel       試作フォルダ（repoDir からの相対パス）
 * @property {string} worktreeRoot   タスク用 worktree を置く場所
 * @property {string} branchPrefix
 * @property {string} verifyCmd      検査コマンド（試作フォルダで実行）
 * @property {string} [integration]  統合ブランチ（省略時はメインの作業フォルダの現在のブランチ）
 */

/** @param {Partial<TaskConfig> & { repoDir: string }} c @returns {TaskConfig} */
export function makeConfig(c) {
  return {
    protoRel: 'planning/proto/w1',
    worktreeRoot: `${c.repoDir.replace(/\/$/, '')}-worktrees`,
    branchPrefix: 'task/w1/',
    verifyCmd: 'npm run verify --silent',
    ...c,
  };
}

const protoDir = (cfg, root = cfg.repoDir) => path.join(root, cfg.protoRel);
const branchOf = (cfg, id) => `${cfg.branchPrefix}${id}`;
const worktreeOf = (cfg, id) => path.join(cfg.worktreeRoot, id);

export async function integrationBranch(cfg) {
  if (cfg.integration) return cfg.integration;
  return (await simpleGit(cfg.repoDir).revparse(['--abbrev-ref', 'HEAD'])).trim();
}

// ---------- タスク定義の読み込みと検証 ----------

/** @param {TaskConfig} cfg */
export function loadTasks(cfg) {
  const dir = path.join(protoDir(cfg), 'tasks');
  const tasks = {};
  for (const f of fs.readdirSync(dir).filter((n) => /^T\d+\.json$/.test(n))) {
    const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    tasks[t.id] = t;
  }
  const guard = JSON.parse(fs.readFileSync(path.join(dir, '_protected.json'), 'utf8'));
  return { tasks, protectedFiles: guard.files, formerOwners: guard.formerOwners ?? {} };
}

function schemaErrors(t, file) {
  const errs = [];
  if (!ID_RE.test(t.id ?? '')) errs.push(`${file}: id が T+数字 ではありません`);
  for (const key of ['title', 'goal'])
    if (typeof t[key] !== 'string') errs.push(`${t.id}: ${key} がありません`);
  for (const key of ['depends', 'owns', 'steps', 'done'])
    if (!Array.isArray(t[key])) errs.push(`${t.id}: ${key} は配列にしてください`);
  return errs;
}

function ownershipErrors(tasks, isGuarded) {
  const errs = [];
  const owner = new Map();
  for (const t of Object.values(tasks)) {
    for (const f of t.owns ?? []) {
      if (!ALLOWED_ROOTS.some((r) => f.startsWith(r))) errs.push(`${t.id}: ${f} は許可された場所の外です`);
      if (isGuarded(f, t.id)) errs.push(`${t.id}: ${f} は指揮役専用のファイルです`);
      const clash = (owner.get(f) ?? []).filter((other) => !ordered(tasks, other, t.id));
      errs.push(...clash.map((other) => `${f} を ${other} と ${t.id} が同時に担当しています`));
      owner.set(f, [...(owner.get(f) ?? []), t.id]);
    }
  }
  return errs;
}

/** a が b に（間接的にでも）依存している。循環していても止まる */
function dependsOn(tasks, a, b, seen = new Set()) {
  if (seen.has(a)) return false;
  seen.add(a);
  return (tasks[a]?.depends ?? []).some((d) => d === b || dependsOn(tasks, d, b, seen));
}

/** 依存関係で前後が決まっている（同時に走ることがない）2つのタスクは、担当ファイルを引き継げる */
function ordered(tasks, a, b) {
  return dependsOn(tasks, a, b) || dependsOn(tasks, b, a);
}

function cycleErrors(tasks) {
  const errs = [];
  const state = {};
  const visit = (id, trail) => {
    if (state[id] === 'done') return;
    if (state[id] === 'visiting') return errs.push(`依存が循環しています: ${[...trail, id].join(' → ')}`);
    state[id] = 'visiting';
    for (const d of tasks[id]?.depends ?? []) {
      if (!tasks[d]) errs.push(`${id}: 依存先 ${d} が存在しません`);
      else visit(d, [...trail, id]);
    }
    state[id] = 'done';
  };
  Object.keys(tasks).forEach((id) => visit(id, []));
  return errs;
}

/** formerOwners（後から保護したファイル → 保護する前に担当を終えたタスク）の記録が、実際と合っているか */
function formerOwnerErrors(tasks, protectedFiles, formerOwners) {
  return Object.entries(formerOwners).flatMap(([f, ids]) => [
    ...(protectedFiles.includes(f) ? [] : [`formerOwners: ${f} は保護ファイルにありません`]),
    ...ids
      .filter((id) => !tasks[id]?.owns?.includes(f))
      .map((id) => `formerOwners: ${id} は ${f} を担当していません`),
  ]);
}

/**
 * タスク定義の整合性を検証し、エラー文の配列を返す（空なら正常）。
 * 完了したかは git の履歴から分かるが、浅いクローンでは履歴が欠けるので、保護の例外は formerOwners の記録で決める。
 */
export function validateTasks({ tasks, protectedFiles, formerOwners = {} }) {
  const isGuarded = (f, id) => protectedFiles.includes(f) && !formerOwners[f]?.includes(id);
  const errs = Object.entries(tasks).flatMap(([file, t]) => schemaErrors(t, file));
  return [
    ...errs,
    ...ownershipErrors(tasks, isGuarded),
    ...formerOwnerErrors(tasks, protectedFiles, formerOwners),
    ...cycleErrors(tasks),
  ];
}

// ---------- 状態（git から導く） ----------

async function branchExists(cfg, id) {
  const branches = await simpleGit(cfg.repoDir).branchLocal();
  return branches.all.includes(branchOf(cfg, id));
}

async function isDone(cfg, id) {
  const base = await integrationBranch(cfg);
  const out = await simpleGit(cfg.repoDir).raw([
    'log',
    base,
    '--fixed-strings',
    `--grep=${DONE_TAG(id)}`,
    '--format=%H',
  ]);
  return out.trim().length > 0;
}

/** @returns {Promise<'done'|'active'|'ready'|'blocked'>} */
async function taskState(cfg, tasks, id) {
  if (await isDone(cfg, id)) return 'done';
  if (await branchExists(cfg, id)) return 'active';
  for (const d of tasks[id].depends) if (!(await isDone(cfg, d))) return 'blocked';
  return 'ready';
}

export async function statusAll(cfg) {
  const { tasks } = loadTasks(cfg);
  const rows = [];
  for (const id of Object.keys(tasks).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    rows.push({
      id,
      title: tasks[id].title,
      state: await taskState(cfg, tasks, id),
      depends: tasks[id].depends,
    });
  }
  return rows;
}

// ---------- 着手・検査・取り込み ----------

function assertValid(cfg) {
  const loaded = loadTasks(cfg);
  const errs = validateTasks(loaded);
  if (errs.length) throw new Error(`タスク定義にエラーがあります:\n- ${errs.join('\n- ')}`);
  return loaded;
}

/** タスクに着手：ブランチと worktree を作り、作業フォルダのパスを返す。 */
export async function startTask(cfg, id) {
  const { tasks } = assertValid(cfg);
  if (!tasks[id]) throw new Error(`タスク ${id} がありません`);
  const state = await taskState(cfg, tasks, id);
  if (state !== 'ready') throw new Error(`${id} は着手できません（状態: ${state}）`);
  const base = await integrationBranch(cfg);
  const wt = worktreeOf(cfg, id);
  fs.mkdirSync(cfg.worktreeRoot, { recursive: true });
  await simpleGit(cfg.repoDir).raw(['worktree', 'add', '-b', branchOf(cfg, id), wt, base]);
  await excludeLinks(cfg);
  linkNodeModules(cfg, wt);
  return wt;
}

/**
 * node_modules への共有リンクは「ファイル」なので、`node_modules/`（フォルダ限定）の除外設定では
 * 無視されない。git 全体の除外設定（info/exclude）に追加して、誤ってコミットされるのを防ぐ。
 */
async function excludeLinks(cfg) {
  const common = (await simpleGit(cfg.repoDir).revparse(['--git-common-dir'])).trim();
  const file = path.resolve(cfg.repoDir, common, 'info', 'exclude');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const missing = ['node_modules', '**/.husky/_'].filter((l) => !cur.split('\n').includes(l));
  if (missing.length)
    fs.appendFileSync(file, `${cur.endsWith('\n') || !cur ? '' : '\n'}${missing.join('\n')}\n`);
}

/** 依存パッケージと git フック（husky が生成する .husky/_）を作業フォルダに共有リンクする */
function linkNodeModules(cfg, wt) {
  for (const rel of ['node_modules', '.husky/_']) {
    const src = path.join(protoDir(cfg), rel);
    const dst = path.join(protoDir(cfg, wt), rel);
    if (!fs.existsSync(src) || fs.existsSync(dst)) continue;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.symlinkSync(src, dst, 'dir');
  }
}

/** 統合ブランチから分かれた後に、このタスクで変わったファイル（未コミット含む） */
async function changedFiles(cfg, id) {
  const git = simpleGit(worktreeOf(cfg, id));
  const base = (await git.raw(['merge-base', await integrationBranch(cfg), 'HEAD'])).trim();
  const committed = (await git.raw(['diff', '--name-only', `${base}..HEAD`])).split('\n');
  const st = await git.status();
  const uncommitted = st.files.map((f) => f.path);
  return [...new Set([...committed, ...uncommitted].filter(Boolean))];
}

function ownershipViolations(cfg, task, files) {
  const prefix = `${cfg.protoRel}/`;
  return files.filter((f) => !f.startsWith(prefix) || !task.owns.includes(f.slice(prefix.length)));
}

function runVerify(cfg, dir) {
  try {
    const output = execSync(cfg.verifyCmd, { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
    return { ok: true, output };
  } catch (e) {
    const err = /** @type {any} */ (e);
    return { ok: false, output: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  }
}

/** 担当外のファイルを触っていないか＋全検査。 */
export async function checkTask(cfg, id) {
  const { tasks } = loadTasks(cfg);
  if (!fs.existsSync(worktreeOf(cfg, id)))
    throw new Error(`${id} の作業フォルダがありません（start してください）`);
  const changed = await changedFiles(cfg, id);
  const violations = ownershipViolations(cfg, tasks[id], changed);
  const verify = runVerify(cfg, protoDir(cfg, worktreeOf(cfg, id)));
  return { ok: violations.length === 0 && verify.ok, changed, violations, verify };
}

/** 作業者の報告ファイルの置き場所（リポジトリの外。コミットされない） */
export const reportPathOf = (cfg, id) => path.join(cfg.worktreeRoot, '_reports', `${id}.md`);

/**
 * レビュー用の資料（コミット一覧・変更量・前後10行つきの差分）を1ファイルにまとめる。
 * レビュー担当には差分を貼り付けず、このファイルのパスだけを渡す。
 */
export async function reviewPackage(cfg, id) {
  const git = simpleGit(worktreeOf(cfg, id));
  const base = (await git.raw(['merge-base', await integrationBranch(cfg), 'HEAD'])).trim();
  const range = `${base}..HEAD`;
  const parts = [
    `# レビュー資料 ${id}`,
    '## コミット',
    await git.raw(['log', '--oneline', range]),
    '## 変更量',
    await git.raw(['diff', '--stat', range]),
    '## 差分',
    '```diff',
    await git.raw(['diff', '-U10', range]),
    '```',
  ];
  const file = path.join(cfg.worktreeRoot, '_reviews', `${id}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, parts.join('\n\n'));
  return file;
}

export { finishTask, abortTask, withLock } from './tasklib-merge.mjs';
