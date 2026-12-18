// タスク管理ツールの動作確認。一時的な git リポジトリを作り、
// 並行作業・担当外の変更・検査失敗・ロック・node_modules の安全性を実際に試す。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simpleGit } from 'simple-git';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  abortTask,
  checkTask,
  finishTask,
  makeConfig,
  reviewPackage,
  startTask,
  statusAll,
  validateTasks,
  withLock,
} from '../tools/tasklib.mjs';

const PROTO = 'planning/proto/w1';
const OK = 'node -e "process.exit(0)"';
const NG = 'node -e "process.exit(1)"';

/** @type {string} */ let tmp;
/** @type {string} */ let repo;

const write = (/** @type {string} */ rel, /** @type {string} */ body, root = repo) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body);
};
const task = (id, owns, depends = []) => ({
  id,
  title: `${id} の作業`,
  goal: 'g',
  depends,
  owns,
  steps: [],
  done: [],
});
const cfgWith = (verifyCmd = OK) =>
  makeConfig({ repoDir: repo, worktreeRoot: path.join(tmp, 'wt'), verifyCmd });
const wtProto = (id) => path.join(tmp, 'wt', id, PROTO);

async function commitIn(dir, file, body, msg) {
  write(path.join(PROTO, file), body, dir);
  const g = simpleGit(dir);
  await g.add('.');
  await g.commit(msg);
}

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w1-task-'));
  repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo);
  const g = simpleGit(repo);
  await g.init(['-b', 'main']);
  await g.addConfig('user.name', 'test');
  await g.addConfig('user.email', 'test@example.invalid');
  write('.gitignore', 'node_modules/\n');
  write(`${PROTO}/tasks/_protected.json`, JSON.stringify({ files: ['src/shared.js'] }));
  write(`${PROTO}/tasks/T1.json`, JSON.stringify(task('T1', ['src/a.js'])));
  write(`${PROTO}/tasks/T2.json`, JSON.stringify(task('T2', ['src/b.js'])));
  write(`${PROTO}/tasks/T3.json`, JSON.stringify(task('T3', ['src/c.js'], ['T1'])));
  for (const f of ['a', 'b', 'c', 'shared']) write(`${PROTO}/src/${f}.js`, `export const ${f} = 0;\n`);
  write(`${PROTO}/node_modules/keep.txt`, 'これは消えてはいけない');
  write(`${PROTO}/.husky/_/h`, '# husky が生成するフック本体（実物では .gitignore 対象）');
  write(`${PROTO}/.gitignore`, '.husky/_/\n');
  await g.add('.');
  await g.commit('init');
});

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('タスク定義の検証', () => {
  it('担当の重複・保護ファイル・循環・存在しない依存・場所の外を検出する', () => {
    const errs = validateTasks({
      protectedFiles: ['src/core/types.js'],
      tasks: {
        T1: task('T1', ['src/x.js', 'src/core/types.js'], ['T2']),
        T2: task('T2', ['src/x.js'], ['T1']),
        T3: task('T3', ['package.json'], ['T9']),
        T4: task('T4', ['src/x.js'], []),
      },
    }).join('\n');
    expect(errs).toMatch('同時に担当');
    expect(errs).toMatch('指揮役専用');
    expect(errs).toMatch('循環');
    expect(errs).toMatch('T9 が存在しません');
    expect(errs).toMatch('許可された場所の外');
  });
  it('後から保護したファイルは、記録した過去のタスクだけが担当に持てる', () => {
    const tasks = { T1: task('T1', ['src/x.js']), T2: task('T2', ['src/x.js'], ['T1']) };
    const base = { protectedFiles: ['src/x.js'], tasks };
    expect(validateTasks({ ...base, formerOwners: { 'src/x.js': ['T1'] } })).toEqual([
      'T2: src/x.js は指揮役専用のファイルです',
    ]);
    expect(validateTasks(base)).toHaveLength(2);
  });
  it('formerOwners の記録が古いとき（保護していないファイル・無いタスク）は知らせる', () => {
    const errs = validateTasks({
      protectedFiles: ['src/x.js'],
      formerOwners: { 'src/x.js': ['T9'], 'src/y.js': ['T1'] },
      tasks: { T1: task('T1', ['src/y.js']) },
    }).join('\n');
    expect(errs).toMatch('T9');
    expect(errs).toMatch('src/y.js は保護ファイルにありません');
  });
  it('依存関係で前後が決まっているタスク同士は、担当ファイルを引き継げる', () => {
    const tasks = {
      T1: task('T1', ['src/x.js'], []),
      T2: task('T2', ['src/y.js'], ['T1']),
      T3: task('T3', ['src/x.js'], ['T2']),
    };
    expect(validateTasks({ protectedFiles: [], tasks })).toEqual([]);
  });
});

describe('着手と状態', () => {
  it('着手するとブランチと作業フォルダができ、状態が「作業中」になる', async () => {
    const cfg = cfgWith();
    const wt = await startTask(cfg, 'T1');
    expect(fs.existsSync(path.join(wt, PROTO, 'src/a.js'))).toBe(true);
    expect((await statusAll(cfg)).find((r) => r.id === 'T1')?.state).toBe('active');
    await expect(startTask(cfg, 'T1')).rejects.toThrow('着手できません');
  });
  it('依存先が終わっていないタスクは着手できない', async () => {
    await expect(startTask(cfgWith(), 'T3')).rejects.toThrow('blocked');
  });
  it('node_modules は作業フォルダに共有リンクされる', async () => {
    await startTask(cfgWith(), 'T1');
    expect(fs.lstatSync(path.join(wtProto('T1'), 'node_modules')).isSymbolicLink()).toBe(true);
  });
});

describe('担当範囲の検査', () => {
  it('担当外のファイルを変えると不合格（未コミットでも検出）', async () => {
    const cfg = cfgWith();
    await startTask(cfg, 'T1');
    write('src/shared.js', 'export const shared = 1;\n', wtProto('T1'));
    const r = await checkTask(cfg, 'T1');
    expect(r.ok).toBe(false);
    expect(r.violations).toEqual([`${PROTO}/src/shared.js`]);
  });
  it('担当ファイルだけなら合格', async () => {
    const cfg = cfgWith();
    const wt = await startTask(cfg, 'T1');
    await commitIn(wt, 'src/a.js', 'export const a = 1;\n', 'T1: a');
    expect((await checkTask(cfg, 'T1')).ok).toBe(true);
  });
});

describe('取り込み', () => {
  it('取り込むと統合ブランチに入り、作業フォルダとブランチが片付き、依存タスクが着手可になる', async () => {
    const cfg = cfgWith();
    const wt = await startTask(cfg, 'T1');
    await commitIn(wt, 'src/a.js', 'export const a = 1;\n', 'T1: a');
    const r = await finishTask(cfg, 'T1');
    expect(r.merged).toBe(true);
    expect(fs.readFileSync(path.join(repo, PROTO, 'src/a.js'), 'utf8')).toMatch('a = 1');
    expect(fs.existsSync(wt)).toBe(false);
    const st = Object.fromEntries((await statusAll(cfg)).map((x) => [x.id, x.state]));
    expect(st).toMatchObject({ T1: 'done', T3: 'ready' });
  });
  it('取り込み後もメインの node_modules は消えない', async () => {
    const cfg = cfgWith();
    const wt = await startTask(cfg, 'T1');
    await commitIn(wt, 'src/a.js', 'export const a = 1;\n', 'T1: a');
    await finishTask(cfg, 'T1');
    expect(fs.existsSync(path.join(repo, PROTO, 'node_modules/keep.txt'))).toBe(true);
  });
  it('2つのタスクを並行して進め、順に取り込める（後の方は先の成果を取り込んで再検査）', async () => {
    const cfg = cfgWith();
    const w1 = await startTask(cfg, 'T1');
    const w2 = await startTask(cfg, 'T2');
    await commitIn(w1, 'src/a.js', 'export const a = 1;\n', 'T1: a');
    await commitIn(w2, 'src/b.js', 'export const b = 2;\n', 'T2: b');
    expect((await finishTask(cfg, 'T1')).merged).toBe(true);
    expect((await finishTask(cfg, 'T2')).merged).toBe(true);
    const log = await simpleGit(repo).log();
    expect(log.all.map((c) => c.message)).toEqual(
      expect.arrayContaining([
        'chore(T1): T1 の作業を取り込み [task:T1]',
        'chore(T2): T2 の作業を取り込み [task:T2]',
      ]),
    );
  });
  it('検査に落ちたら取り込まない（作業中のまま残る）', async () => {
    const wt = await startTask(cfgWith(), 'T1');
    await commitIn(wt, 'src/a.js', 'export const a = 1;\n', 'T1: a');
    const r = await finishTask(cfgWith(NG), 'T1');
    expect(r.merged).toBe(false);
    expect((await statusAll(cfgWith())).find((x) => x.id === 'T1')?.state).toBe('active');
  });
  it('未コミットの変更があれば取り込まない', async () => {
    const cfg = cfgWith();
    await startTask(cfg, 'T1');
    write('src/a.js', 'export const a = 9;\n', wtProto('T1'));
    await expect(finishTask(cfg, 'T1')).rejects.toThrow('未コミット');
  });
  it('中止すると作業フォルダとブランチが消え、再び着手できる', async () => {
    const cfg = cfgWith();
    await startTask(cfg, 'T1');
    await abortTask(cfg, 'T1');
    expect((await statusAll(cfg)).find((x) => x.id === 'T1')?.state).toBe('ready');
    await expect(startTask(cfg, 'T1')).resolves.toBeTruthy();
  });
});

describe('レビュー資料', () => {
  it('タスクのコミットと差分を1ファイルにまとめる', async () => {
    const cfg = cfgWith();
    const wt = await startTask(cfg, 'T1');
    await commitIn(wt, 'src/a.js', 'export const a = 42;\n', 'feat(T1): a を変更');
    const body = fs.readFileSync(await reviewPackage(cfg, 'T1'), 'utf8');
    expect(body).toMatch('feat(T1): a を変更');
    expect(body).toMatch('+export const a = 42;');
  });
});

describe('ロック（同時取り込みの防止）', () => {
  it('取り込み中に別の取り込みを始めると、待たずにエラーで知らせる', async () => {
    const cfg = cfgWith();
    /** @type {() => void} */ let release = () => {};
    const held = withLock(cfg, () => new Promise((r) => (release = () => r(undefined))));
    await new Promise((r) => setTimeout(r, 50));
    await expect(withLock(cfg, async () => 1)).rejects.toThrow('取り込み中');
    release();
    await held;
    await expect(withLock(cfg, async () => 2)).resolves.toBe(2);
  });
});
