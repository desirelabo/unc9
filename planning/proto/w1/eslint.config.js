// ESLint 設定：スパゲティ化を「仕組み」で防ぐ
// 1. 層（core / render / input / debug / app）の依存方向を強制する（eslint-plugin-boundaries）
// 2. 関数・ファイルの大きさと複雑さに上限を設ける
// 3. core は DOM に触れない（純粋な計算だけ）
import js from '@eslint/js';
import globals from 'globals';
import boundariesPlugin from 'eslint-plugin-boundaries';

/** 層の定義（eslint-plugin-boundaries）。どの層がどの層に依存してよいかを宣言的に書く */
const LAYERS = ['core', 'render', 'input', 'debug', 'audio', 'app'];
const ALLOW = {
  core: ['core'],
  render: ['core', 'render'],
  input: ['core', 'input'],
  debug: ['core', 'debug'],
  audio: ['core', 'audio'],
  app: LAYERS,
};

const boundaries = {
  files: ['src/**/*.js'],
  plugins: { boundaries: boundariesPlugin },
  settings: {
    'boundaries/elements': LAYERS.map((type) => ({ type, pattern: `src/${type}` })),
  },
  rules: {
    'boundaries/dependencies': [
      'error',
      {
        default: 'disallow',
        message:
          '{{ from.element.types.[0] }} 層から {{ to.element.types.[0] }} 層は import できません（ARCHITECTURE.md）',
        policies: LAYERS.map((type) => ({
          from: { element: { type } },
          allow: { to: { element: { types: ALLOW[type] } } },
        })),
      },
    ],
    'boundaries/no-unknown-files': 'error',
  },
};

export default [
  { ignores: ['node_modules/**', '.husky/**', 'gallery/**'] }, // gallery：方向比較の使い捨て試作（lint の対象外）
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
  boundaries,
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
