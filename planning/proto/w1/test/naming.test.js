// 命名ルール：同名ファイルと連番を禁止。新しい描画ファイルは render/ の役割フォルダへ。
// 純粋関数で違反を見つけ、単体テストで確かめたうえで、実際の src にも同じ検査をかける。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED_RENDER_FLAT = ['scene.js', 'screens.js'];

/** 同じ basename のファイルの組を返す（組は [パス, ...]） @param {string[]} paths */
function duplicateNames(paths) {
  const groups = new Map();
  for (const p of paths) {
    const name = path.basename(p);
    groups.set(name, [...(groups.get(name) ?? []), p]);
  }
  return [...groups.values()].filter((g) => g.length >= 2);
}

/** 拡張子の直前が数字で終わる名前（parts2.js、v2.js など）を返す @param {string[]} paths */
function numberedNames(paths) {
  return paths.filter((p) => /\d$/.test(path.basename(p, path.extname(p))));
}

/** render/ の直下にある .js のうち、許可された scene.js・screens.js 以外を返す @param {string[]} paths */
function flatRenderFiles(paths) {
  return paths.filter(
    (p) => /(^|\/)render\/[^/]+\.js$/.test(p) && !ALLOWED_RENDER_FLAT.includes(path.basename(p)),
  );
}

/** ディレクトリを再帰的に読み、root からの相対パス（/ 区切り）を返す @param {string} dir @returns {string[]} */
function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(p) : [path.relative(root, p).split(path.sep).join('/')];
  });
}

describe('純粋関数の単体テスト', () => {
  it('duplicateNames：同名の組を見つけ、別名は通す', () => {
    const paths = ['src/core/prints.js', 'src/render/prints.js', 'src/core/x.js'];
    expect(duplicateNames(paths)).toEqual([['src/core/prints.js', 'src/render/prints.js']]);
    expect(duplicateNames(['src/core/a.js', 'src/render/b.js'])).toEqual([]);
  });

  it('numberedNames：拡張子の直前が数字の名前を見つけ、名前の途中の数字は通す', () => {
    const bad = ['src/render/face-parts2.js', 'src/render/parts-3.js', 'src/render/v2.js'];
    const good = ['src/render/w1-foo.js', 'src/render/a2-b.js', 'src/render/face-parts.js'];
    expect(numberedNames([...bad, ...good])).toEqual(bad);
    expect(numberedNames(good)).toEqual([]);
  });

  it('flatRenderFiles：render 直下の新しいファイルは見つけ、許可・下位フォルダは通す', () => {
    const bad = ['src/render/new-thing.js'];
    const good = [
      'src/render/scene.js',
      'src/render/screens.js',
      'src/render/face/parts.js',
      'src/core/x.js',
    ];
    expect(flatRenderFiles([...bad, ...good])).toEqual(bad);
    expect(flatRenderFiles(good)).toEqual([]);
  });
});

describe('実際の src の命名', () => {
  const srcFiles = listFiles(path.join(root, 'src'));

  it('src のファイルを 100 件以上読んでいる（パスの間違いで空振りしない）', () => {
    expect(srcFiles.length).toBeGreaterThanOrEqual(100);
  });

  it('同名ファイルがない', () => {
    expect(duplicateNames(srcFiles), '同名ファイル（basename が同じ。組で表示）').toEqual([]);
  });

  it('連番の名前がない', () => {
    expect(numberedNames(srcFiles), '連番の名前は禁止。番号ではなく役割で名付ける').toEqual([]);
  });

  it('render 直下に新しい描画ファイルがない', () => {
    expect(flatRenderFiles(srcFiles), 'render/ 直下は scene.js・screens.js だけ。役割のフォルダへ').toEqual(
      [],
    );
  });
});

describe('層の依存方向は render のサブフォルダでも効く', () => {
  const eslint = new ESLint({ cwd: root });
  const ruleIds = async (file, from) => {
    const [res] = await eslint.lintText(`import { a } from '${from}';\nexport { a };`, {
      filePath: path.join(root, file),
    });
    return res.messages.map((m) => m.ruleId);
  };

  it.each([
    ['src/render/face/x.js', '../../input/gestures.js'],
    ['src/render/face/x.js', '../../app/loop.js'],
    ['src/core/x.js', '../render/face/face-parts.js'],
  ])('%s から %s の import はエラー', async (file, from) => {
    expect(await ruleIds(file, from)).toContain('boundaries/dependencies');
  });

  it('サブフォルダから core への import は通る', async () => {
    const ids = await ruleIds('src/render/face/x.js', '../../core/perspective.js');
    expect(ids).not.toContain('boundaries/dependencies');
  });
});
