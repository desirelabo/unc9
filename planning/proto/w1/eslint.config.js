// ESLint 設定：スパゲティ化を「仕組み」で防ぐ
// 1. 層（core / render / input / debug / app）の依存方向を強制する
// 2. 関数・ファイルの大きさと複雑さに上限を設ける
// 3. core は DOM に触れない（純粋な計算だけ）
import js from '@eslint/js';
import globals from 'globals';

/** 層ごとに「import してはいけない層」 */
const FORBIDDEN = {
  core: ['render', 'input', 'debug', 'app'],
  render: ['input', 'debug', 'app'],
  input: ['render', 'debug', 'app'],
  debug: ['render', 'input', 'app'],
};

const layerRule = (layer) => ({
  files: [`src/${layer}/**/*.js`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: FORBIDDEN[layer].map((other) => ({
          group: [`**/${other}/**`, `../${other}/**`, `./${other}/**`],
          message: `${layer} 層から ${other} 層は import できません（docs: ARCHITECTURE.md の依存方向）`,
        })),
      },
    ],
  },
});

export default [
  { ignores: ['node_modules/**', '.husky/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      'no-var': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'prefer-const': 'error',
      eqeqeq: 'error',
      'no-implicit-globals': 'error',
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['src/core/**/*.js'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'requestAnimationFrame', 'localStorage', 'navigator'].map((name) => ({
          name,
          message: 'core 層は DOM・ブラウザに触れません。input / render / app 層で扱ってください',
        })),
      ],
    },
  },
  ...Object.keys(FORBIDDEN).map(layerRule),
  {
    files: ['tools/**/*.mjs', 'test/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    // 道具とテストは行数の上限を緩める（ゲーム本体の規律を優先）
    files: ['tools/**/*.mjs', 'test/**/*.js'],
    rules: { 'max-lines': ['error', 400], 'max-lines-per-function': ['error', 120] },
  },
];
