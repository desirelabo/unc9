// 画面に出す文言の表（案内板・指名・結果・案内）。ここだけを直せば文言が変わる。描画側は copy('キー', 変数) で引くだけ。
// 口調は案内板のまま（短い言い切り・日英併記）。ただし内容は、ゲームの出来事・操作・結果をそのまま述べる。
// 点字体（DotGothic16）にある字だけ使う：test/board-copy.test.js が字の有無・幅（全角 16 点・半角 8 点、板は 126 点）・比喩語を検査する。
// 値は文字列、または変数（n・sec・round・points・goal・limit・until・wait・bonus）から文字列を返す関数。

/** @typedef {{ n?: number, sec?: number, round?: number, points?: number, goal?: number, limit?: number, until?: number, wait?: number, bonus?: number }} CopyVars */

/** 流して見せる長い文（板の幅の検査から外す） */
export const FLOWING = Object.freeze(['count.news', 'walk.news', 'stop.news', 'caught.news', 'missed.news']);
/** 板の全幅（126 点）と違う、止めて出す字の上限 [点]（キー → 点）。絵の横は狭く、遊び方のヒントの板は 1.5px の点で 358px の板に入る 225 点 */
export const LINE_LIMIT = Object.freeze({
  'gem.found': 104,
  'guide.fake': 100,
  'guide.real': 100,
  'tips.0': 225,
  'tips.1': 225,
  'tips.2': 225,
});
/** 例外として比喩語を残してよいキー（ない） */
export const METAPHOR_OK = Object.freeze(/** @type {string[]} */ ([]));

/** @type {Readonly<Record<string, string | ((v: CopyVars) => string)>>} */
const ENTRIES = Object.freeze({
  // ── 掲示板：始まりの 3・2・1 ──
  'count.tag': ({ round }) => `${round}面`, // 開始の 3・2・1 の間、左上の札（何面目か）
  'count.label': '開始', // 開始の 3・2・1 の間、札の右。大きな数字が「開始まで」の秒
  'count.news': '犯人は 人混みの中。 足を よけて 進め。 偽物を 踏むな。', // 3・2・1 の間、下の段に流す
  'go.shout': '進め！', // カウントが 0 になった直後（歩き出す合図）
  // ── 掲示板：判定・確定 ──
  'judge.line1': '結果を', // 判定の間、1 段目（種明かしの間も）
  'judge.line2': '判定しています', // 判定の間、2 段目
  'lock.title': '確定まで', // 指名を確定してから判定まで（取り消せる間）。下の大きな数字が残り秒
  // ── 掲示板：指名の時間 ──
  'open.a1': '指名の時間', // 指名の時間が始まって 3 秒間。0.75 秒ごとに a と b を交互に。a の 1 段目
  'open.a2': 'はじまり', // 同じく a の 2 段目
  'open.b1': '犯人だと思う', // b の 1 段目
  'open.b2': '人を タップ', // b の 2 段目
  'aim.who': '犯人は誰？', // 指名の時間の間、左上（3 秒ごとに who と tap を交互に）
  'aim.tap': '人をタップ', // 同じく左上（誰も選んでいないとき）
  'confirm.tag': '確認', // 人をタップしたあと（確定前）、左上の札
  'confirm.ask': 'この人ですか？', // 同じく 2 段目。下の「この人です」の板で確定する
  'near.left': 'まもなく', // 指名の時間の 8 秒前から。左上（日本語）
  'near.leftEn': 'Soon', // 同じく左上（英語。日本語と交互）
  'near.right': '指名', // 同じく右上（日本語）
  'near.rightEn': 'Accuse', // 同じく右上（英語）
  // ── 掲示板：踏んだ・拾った ──
  'step.tag': '踏んだ', // 偽物を踏んだ 2.6 秒間、左上の札
  'step.splat': 'ベチャッ', // 踏んだ直後の 1.2 秒、2 段目
  'step.slow': '足が 遅くなる', // 踏んで 1.2 秒たったあと、2 段目（limit と交互）
  'step.limit': ({ n }) => `あと${n}回で 失敗`, // 同じく 2 段目。踏める残りの回数（n）を言う
  'gem.tag': '拾った', // 本物を拾った 2.6 秒間、左上の札
  'gem.points': ({ points }) => `+${points}`, // 同じく右上（その本物の点）
  'gem.found': '本物だった', // 同じく 2 段目（絵の右）
  'boost.tag': '加速', // 本物を規定数拾って速くなった 2.6 秒間、左上の札
  'boost.mult': '×1.5', // 同じく右上（歩く速さの倍率）
  'boost.text': '歩く速さ アップ', // 同じく 2 段目
  // ── 掲示板：歩いている間 ──
  'walk.tag': '歩行', // 歩いている間（通常の速さ）、左上の札
  'walk.tagFast': '加速', // 歩いている間（本物を拾って速い間）、左上の札
  'time.sec': ({ sec }) => `${sec}秒`, // 歩いている間は札の右、指名の時間・確認の間は右上。残り時間
  'walk.right': '探せ', // 歩いている間、右上（4 秒ごとに英語と交互）
  'walk.rightEn': 'Find', // 同じく右上（英語）
  'route.left': '指名まで', // 路線図の絵を出している間（16 秒周期の終わり側）、左上
  'route.leftEn': 'Accuse in', // 同じく左上（英語。3 秒ごとに交互）
  'route.sec': ({ until }) => `${until}秒`, // 同じく右上。指名の時間が始まるまでの秒
  'walk.news': ({ goal, limit }) =>
    [
      '犯人の靴底は かたよりと キズが ある。',
      `偽物を 踏める回数は ${limit}回。`,
      '湯気と ハエが あれば 偽物。',
      `本物を ${goal}個 拾うと 速くなる。`,
      'Watch your step.',
    ].join('　　'), // 歩いている間、下の段に流す
  'stop.news': '止まっています。 レバーを 上げて 進め。', // 速さが 0 のとき、下の段に流す（歩いている間の代わり）
  // ── 掲示板：結果 ──
  'stepped.tag': '踏みすぎ', // 踏める回数を使い切った結果。最初の 2.2 秒、左上の札
  'stepped.held': '上限を 超えた', // 同じく 2 段目（そのあと見分け方の案内に替わる）
  'guide.tag': '見分け方', // 踏みすぎのあと、見分け方の案内。左上の札
  'guide.fakeHead': '偽物は', // 同じく右上（偽物の説明のとき）
  'guide.realHead': '本物は', // 同じく右上（本物の説明のとき。2.6 秒ごとに交互）
  'guide.fake': '湯気と ハエ', // 同じく 2 段目（偽物の見分け方。床の絵 item-tells.js と合わせる）
  'guide.real': '湯気が ない', // 同じく 2 段目（本物の見分け方）
  'caught.tag': '成功', // 犯人を見抜いた結果、左上の札
  'missed.tag': '失敗', // 犯人に逃げられた結果（外した・時間切れ）、左上の札
  'end.right': '犯人', // 見抜いた・逃げられた結果、右上
  'caught.held': '見抜いた', // 見抜いた結果、最初の 2.2 秒の 2 段目
  'missed.held': '逃げられた', // 逃げられた結果、最初の 2.2 秒の 2 段目
  'caught.news': '犯人を 見抜きました。 下の ボタンで 次の面へ。', // 見抜いた結果、2.2 秒後に下の段へ流す
  'missed.news': '犯人に 逃げられました。 下の ボタンで もう一度。', // 逃げられた結果、絵が通り過ぎたあと流す
  // ── 速さのつまみ ──
  'gauge.stopped': '停止', // 速さのつまみがほぼ 0 のときの札
  // ── 最初の面の操作の案内 ──
  'tutorial.draw': 'なぞって よける', // 1 面の最初の 4.5 秒、画面中ほど
  'tutorial.brake': '下げると 止まる', // 同じく右下（速さのつまみの横）
  // ── 結果の画面（種明かし）の遊び方のヒント（1 面だけ、1 秒に 1 枚） ──
  'tips.0': 'アイテムGETで速くなる', // 種明かしの 1 秒め
  'tips.1': '追い越したら減速して待つ', // 種明かしの 2 秒め
  'tips.2': '手前に隠れると選べない', // 種明かしの 3 秒め
  // ── 指名の板・タップへの返事 ──
  'designate.cancel': '取り消す', // 指名を確定した直後（取り消せる間）の板
  'designate.confirm': 'この人です', // 人を選んだあとの、確定の板
  'designate.hidden': '隠れている', // 手前の人に隠れた人をタップしたときの返事（1 秒）
  'designate.none': '誰もいない', // 人のいない所をタップしたときの返事（1 秒）
  // ── 結果の画面 ──
  'reveal.culprit': '犯人', // 見抜いたとき、顔の札
  'reveal.realCulprit': '本当の犯人', // 外したとき、本当の犯人の顔の札
  'reveal.picked': '指名した人', // 外したとき、指名した人の顔の札（結果の画面の見出しも同じ）
  'result.culprit': '犯人', // 外したとき、本当の犯人の絵の下
  'result.match': '一致', // 見抜いたとき、靴底のかたより・キズが同じことを示す札
  'result.mine': '自分の靴', // 靴底を並べた図の左の下
  'result.prints': '犯人の足跡', // 靴底を並べた図の右の下
  'result.points': '点数', // 結果の画面、点数の見出し
  'result.bonus': ({ bonus }) => `早押し +${bonus}`, // 早く指名した加点があるとき
  'result.wait': ({ wait }) => `あと ${wait} 秒`, // 結果の画面、次へ進む板が押せるようになるまで
  'result.next': '次の面へ', // 見抜いた結果の、次へ進む板
  'result.again': 'もう一度', // 見抜けなかった結果の、次へ進む板
});

/** 全部のキー */
export const COPY_KEYS = Object.freeze(Object.keys(ENTRIES));

/** 検査・字の先読みで使う、いちばん長くなる変数の例 @type {Required<CopyVars>} */
export const SAMPLE_VARS = Object.freeze({
  n: 10,
  sec: 240,
  round: 10,
  points: 999999,
  goal: 10,
  limit: 10,
  until: 240,
  wait: 99,
  bonus: 99999,
});

/**
 * 文言を引く（知らないキーは例外）
 * @param {string} key
 * @param {CopyVars} [vars]
 * @returns {string}
 */
export function copy(key, vars = {}) {
  const entry = ENTRIES[key];
  if (entry === undefined) throw new Error(`board-copy: unknown key: ${key}`);
  return typeof entry === 'function' ? entry(vars) : entry;
}

/** 検査用：いちばん長くなる変数の例で引く @param {string} key */
export const longest = (key) => copy(key, SAMPLE_VARS);

/** 表に出てくる字を全部（字体の先読み用） @returns {string} */
export const copyChars = () => [...new Set(COPY_KEYS.flatMap((k) => [...longest(k)]))].join('');
