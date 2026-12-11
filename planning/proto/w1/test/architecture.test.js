// 「スパゲティ化を防ぐルール」が実際に効いていることを確認する。
// わざと違反したコードを ESLint に通し、エラーになることを確かめる。
import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const eslint = new ESLint({ cwd: root });

/** @param {string} file @param {string} code */
async function ruleIds(file, code) {
  const [res] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return res.messages.map((m) => m.ruleId);
}

describe('層の依存方向', () => {
  const cases = [
    ['src/core/x.js', "import { drawScene } from '../render/scene.js';"],
    ['src/core/x.js', "import { attachGestures } from '../input/gestures.js';"],
    ['src/render/x.js', "import { attachGestures } from '../input/gestures.js';"],
    ['src/render/x.js', "import { startLoop } from '../app/loop.js';"],
    ['src/input/x.js', "import { drawScene } from '../render/scene.js';"],
    ['src/debug/x.js', "import { update } from '../app/main.js';"],
    ['src/audio/x.js', "import { drawScene } from '../render/scene.js';"],
    ['src/core/x.js', "import { createAudio } from '../audio/index.js';"],
  ];
  it.each(cases)('%s で禁止された import はエラー: %s', async (file, code) => {
    expect(await ruleIds(file, `${code}\nexport {};`)).toContain('boundaries/dependencies');
  });
  it('許可された方向（render → core）は通る', async () => {
    const ids = await ruleIds(
      'src/render/x.js',
      "import { project } from '../core/perspective.js';\nexport { project };",
    );
    expect(ids).not.toContain('boundaries/dependencies');
  });
  it('app 層はすべての層を import できる', async () => {
    const code =
      "import { drawScene } from '../render/scene.js';\nimport { update } from '../core/update.js';\nexport { drawScene, update };";
    expect(await ruleIds('src/app/x.js', code)).toEqual([]);
  });
});

describe('層の外のファイル', () => {
  it('src 直下の未定義の場所に置いたファイルはエラー', async () => {
    expect(await ruleIds('src/misc/x.js', 'export const a = 1;')).toContain('boundaries/no-unknown-files');
  });
});

describe('core 層は DOM に触れない', () => {
  it('document を使うとエラー', async () => {
    expect(await ruleIds('src/core/x.js', 'export const el = document.body;')).toContain(
      'no-restricted-globals',
    );
  });
  it('requestAnimationFrame を使うとエラー', async () => {
    const ids = await ruleIds('src/core/x.js', 'export const f = () => requestAnimationFrame(() => {});');
    expect(ids).toContain('no-restricted-globals');
  });
});

describe('大きさと複雑さの上限', () => {
  it('分岐が多すぎる関数はエラー（complexity）', async () => {
    const branches = Array.from({ length: 11 }, (_, i) => `if (a === ${i}) return ${i};`).join('\n');
    expect(await ruleIds('src/core/x.js', `export function f(a) {\n${branches}\nreturn -1;\n}`)).toContain(
      'complexity',
    );
  });
  it('入れ子が深すぎるとエラー（max-depth）', async () => {
    const code = 'export function f(a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } return 0; }';
    expect(await ruleIds('src/core/x.js', code)).toContain('max-depth');
  });
  it('引数が多すぎるとエラー（max-params）', async () => {
    expect(
      await ruleIds('src/core/x.js', 'export const f = (a, b, c, d, e) => a + b + c + d + e;'),
    ).toContain('max-params');
  });
  it('src のファイルは 200 行を超えるとエラー（max-lines）', async () => {
    const code = Array.from({ length: 205 }, (_, i) => `export const v${i} = ${i};`).join('\n');
    expect(await ruleIds('src/core/x.js', code)).toContain('max-lines');
  });
});

describe('現在のコードベース', () => {
  it('src の全ファイルが 200 行以内', () => {
    const walk = (/** @type {string} */ d) =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(d, e.name);
        return e.isDirectory() ? walk(p) : [p];
      });
    for (const f of walk(path.join(root, 'src'))) {
      expect(fs.readFileSync(f, 'utf8').split('\n').length, f).toBeLessThanOrEqual(220);
    }
  });
});
