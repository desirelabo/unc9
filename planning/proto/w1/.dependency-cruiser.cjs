// dependency-cruiser：依存関係を「グラフ全体」で検査する（ESLint はファイル単位なので見えないもの）
// - 循環依存、どこからも使われないファイル、層の逆流、テストコードへの依存
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: '循環依存は分割の失敗のサイン。共通部分を core に切り出す',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment: 'どこからも import されないファイル（入口と型定義を除く）',
      from: {
        orphan: true,
        path: '^src/',
        pathNot: [
          '^src/app/main\\.js$',
          '^src/core/types\\.js$',
          // 組み込み待ち（カーブ・グラフィック強化の途中。指揮役が main.js / scene.js へ組み込んだら外す）
          '^src/core/sight\\.js$',
          // 色と質感の準備（T46・T52）。最後に色を入れる段階で main.js / sprites.js へ組み込んだら外す
          '^src/render/palette\\.js$',
          // 古い効果音の数値表（T74 でゲームでは使わなくなった）。tools/sound-meter.mjs が比較に使うので残す
          '^src/audio/patches\\.js$',
          '^src/render/grade\\.js$',
        ],
      },
      to: {},
    },
    {
      name: 'core-is-pure',
      severity: 'error',
      comment: 'core は core 以外に依存しない',
      from: { path: '^src/core/' },
      to: { path: '^src/(?!core/)' },
    },
    {
      name: 'leaf-layers-only-core',
      severity: 'error',
      comment: 'render / input / debug / audio は core と自分の層だけに依存する',
      from: { path: '^src/(render|input|debug|audio)/' },
      to: { path: '^src/', pathNot: ['^src/core/', '^src/$1/'] },
    },
    {
      name: 'no-test-from-src',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^test/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(node_modules|test|tools)/' },
    moduleSystems: ['es6'],
  },
};
