# W1「ピント」: 音の実装技術の調査（2024〜2026 の動向）

- 作成日: 2026-12-12
- 位置づけ: 調査メモ。コードは変更していない。commit・push・branch 操作もしていない。
- 前提: `planning/sound-review-w1.md`（現行の診断）、`planning/sound-libs-w1.md`（ライブラリ比較と試聴音）、`planning/sound-ergonomics-w1.md`（設計規範。BGM は BG-1「層を足す」を推奨）
- ユーザーの評価: 試聴は「全部だめ。うるさい、心地よくない」。BGM は点数に応じて雰囲気が変わる想定。

## 0. 読み方と確かさ

- **【確】** 一次資料（公式ドキュメント・パッケージの LICENSE・仕様）で確認した。
- **【中】** 検索結果の要約や二次資料でのみ確認した。
- **【低】** 推測・経験則。実機か実装で確かめる必要がある。
- **【要確認】** 検索で確かめられなかった。使う前に見直す。

調査の制約:
- WebSearch の結果は古い資料（2016〜2023 年）が多く、2025〜2026 年の状況を確かめられなかった項目が多い。その場合は明記した。
- 検索の要約から書いた項目は、公式の LICENSE・changelog・実機で確認するまで確定扱いにしない。
- この環境のネットワークで公式サイトに届かなかったものは、その旨を書いた（`sound-libs-w1.md` の記録と同じ）。

---

## 1. 結論（先に）

1. **土台（Web Audio・AudioWorklet）は、どの案でも変わらない。** 標準 API で、ビルド無しの ES module で使える。ライブラリや Wasm エンジンを入れる前に、**圧縮・低域・BGM の無さ**を直すほうが効果は大きい（`sound-review-w1.md` の結論と同じ）。
2. **WebAssembly の音声エンジン（Csound・FaustWasm など）は、質は高いが重い。** ライセンスも LGPL が絡み、ゲーム本体に組み込む条件の確認が要る【要確認】。このゲームの規模では過剰になりやすい。
3. **ゲーム用ミドルウェア（FMOD・Wwise）は、Web 向けの容量・ライセンスの確認が未了。** 小さな試作には重い。今の段階では採らない。
4. **BGM の質は「層の素材の質」で決まる。** 点数で層を足す方式（BG-1）は、素材を人が作る（または AI で生成して手で整える）ほうが、合成だけより心地よくなりやすい【低】。
5. **AI 生成の音は、商用の条件が製品ごとに違う。** 生成した音をゲームに同梱するとき、配布（distribution）と見なされるかを必ず確認する【要確認】。
6. **iOS の扱い（消音スイッチ・AudioContext の再開・Opus の対応）は、実機でしか確かめられない部分が多い。** 「Web Audio は消音スイッチに従う」は、既知の挙動として扱う【中】。

---

## 2. 1. Web の音の土台（最新）

| 候補 | 状況 | ライセンス | 容量・読み込み | ES module で使えるか | ピント連動・点数との相性 | 所見 |
| --- | --- | --- | --- | --- | --- | --- |
| **AudioWorklet（標準）** | 主要ブラウザで標準。iOS Safari も対応 | 標準（ライブラリ不要） | 0KB | はい（ブラウザ標準） | 高い。音の処理を音声スレッドで行える | 物理モデルや自作の合成を入れるなら、ここが土台。`sound-review-w1.md` の遅延の問題にも効く【中】 |
| **Csound（@csound/browser）** | Web 版あり。v7.0.0 が最新として確認された | `@csound/browser` は **Apache-2.0**（jsDelivr の表示）。Wasm 本体の `@csound/wasm-bin` は **LGPL-2.1**（Mintlify の docs・Snyk）【中】 | 未測定。Wasm 本体のサイズは確認できず【要確認】 | 未確認（npm の package 次第） | 中。音の記述が高機能だが、ゲームの数値表と合わない | 強力だが、このゲームには重い。LGPL の扱い（動的リンク・同梱の条件）は法務確認が要る【要確認】 |
| **FaustWasm（@grame/faustwasm）** | 0.16.x 系。2025-11 に Grame の論文（Zenodo）で PWA への組み込みが紹介された | LGPL-3.0（jsDelivr の表示。LICENSE 原文は未確認）【中】。`@grame/libfaust` は deprecated | 未測定。コンパイラを Wasm で動かすため、読み込みは重い可能性が高い【低】 | 未確認 | 高い。DSP を数値で書ける。ただしコンパイルの時間が問題になりうる【低】 | 「物理モデルの効果音を Web で作る」なら有力。ただし実行時にコンパイルする使い方は避け、事前にコンパイルした結果を使う形が現実的【低】 |
| **Elementary Audio** | GitHub 2026-01 更新・MIT（`sound-libs-w1.md` の記録） | MIT | 未測定 | 未確認 | 中。関数で音のグラフを組む | 学習コストが高い。今回は見送り |
| **Strudel** | Web の live coding 環境（Web Audio で鳴らす） | **AGPL-3.0**（DeepWiki・AlternativeTo の表示。ソースの版によっては GPL-3.0 とする資料もあり、確定しない）【中】 | — | — | 低い（生成の譜面は楽しい音になるが、ゲームの点数と結びつけにくい）【低】 | **ライブラリとして組み込むと AGPL の条件が及ぶため、採用しない**。発想の参考だけにする |
| **Glicol** | Rust 製。Web 版は Wasm・AudioWorklet・SharedArrayBuffer | MIT の表示（GitHub の directory 表示。LICENSE は未確認）【要確認】 | 未測定 | 未確認 | 低〜中 | Web の音の実験には面白いが、このゲームでは必要性が低い |
| **WAM 2.0（Web Audio Modules）** | 2.0 はまだ alpha（`@webaudiomodules/api@2.0.0-alpha.6`）。2025 は回顧の論文（AES 2025 の Ten Years of WAM）と、Faust ベースの拡張（WAC 2024） | 未確認【要確認】 | — | 未確認 | 低（プラグイン規格で、ゲームの音には過剰） | 「2.0 の正式リリース」は確認できなかった【要確認】。見送り |
| **RNBO（Max の書き出し）・SuperCollider の Web 版** | 検索で確認できず | — | — | — | — | **未確認**。今回は評価していない |

### 1 の読み取り
- Wasm の音声エンジンは、**「質の上限」を上げるが、容量・ライセンス・組み込みの手間が増える**。このゲームの SE（数十音・数百 ms）は、AudioWorklet の自作か、既存の小さな合成（今の `synth.js` の拡張）で足りる見込み【低】。
- 「ピント」の 3 帯や点数連動は、既存の `mix.js` の純粋関数で表せるので、エンジンを替えても残せる（`sound-libs-w1.md` と同じ結論）。

---

## 3. 2. ゲーム向けの中間層（ミドルウェア）の Web 対応

| 候補 | Web 対応 | ライセンス・料金 | 容量 | 所見 |
| --- | --- | --- | --- | --- |
| **FMOD Studio** | HTML5 が対応プラットフォームに挙がる（公式の一覧） | Indie の条件は資料によって食い違う。公式の licensing ページでは、開発予算 $600k 未満の Indie が無料または $2,000/タイトル、収益と FMOD ロゴの条件あり。旧い資料は $500k・$2k と書く【中】。**Web 版に固有の条件は確認できず【要確認】** | 未測定。Web の runtime は Wasm＋JS の束で、数百 KB 以上になりやすい【低】 | 縦の重ね・横の並べ替え・小節の同期（パラメータで音楽を変える）を、譜面の道具で作れる。試作には重く、ビルド無しの ES module の方針とも合いにくい【低】 |
| **Wwise（Audiokinetic）** | Web 対応の有無を確認できず | 料金ページの存在のみ確認（`audiokinetic.com/pricing/for-games`。中身は未取得）【要確認】 | 未確認 | 同上。今は採らない |
| **縦・横の仕組みの資料** | — | — | — | Winifred Phillips の GDC 2021 の講演（記事として公開）の要約：縦の重ね（層を足す）と横の並べ替え（区間を順番に切り替える）を組み合わせる。Sackboy の例では、層（合唱）を足し引きして緊張を作った【中】。Audiokinetic のブログにも同じ整理がある【中】 |

### 2 の読み取り
- ミドルウェアが得意なのは「ツールで譜面を作って、実行時に層を操作する」こと。このゲームも同じ構造なので、**構造の考え方は使える**。ただし、実行環境としての容量と、ゲームの規模（数十 KB〜数百 KB 程度の音）を考えると、今は**自前の小さな仕組み（層の素材を小節の時刻に合わせて再生）で足りる**【低】。

---

## 4. 3. 適応型・生成型の音楽

### 3.1 手法の整理
- **縦の重ね（層を出し入れ）**: 点数で層を足す。BG-1 と同じ。切り替えが自然で、実装が軽い。【中】
- **横の並べ替え（区間を切り替え）**: 切り替えは小節の頭で行う。区間を 2 つ以上用意すると、慣れを遅らせられる【中】（GDC 2021 の要約）。
- **小節同期**: `AudioContext.currentTime` に基づき、次の小節の頭を予約する。Tone.js の `Transport` も同じ考え方【中】。
- **手続き的な作曲（和声・旋律の生成、マルコフ連鎖、ルール）**: 生成の仕組みは研究・実務で使われるが、**このゲームでは「心地よさ」の保証が弱い**。ルールで和音を選ぶ程度にとどめ、旋律は人が書いた動機（3 音程度）を並べ替える形が安全【低】。

### 3.2 Tone.js（MIT、15.1.22 の表示）
- ビルド無しで読める（`build/esm`）。容量は `sound-libs-w1.md` の実測で gzip 79.6KB（全体。tree-shake 後は未測定）。
- **既定の先読み（lookAhead）**: 公式の Context 型定義で、`updateInterval + lookAhead` が「予約から聞こえるまでの遅延」とされる【中】。Transport 単体の説明は 14.x の資料のみ確認。15.x での変更は確認できず【要確認】。`lookAhead` を下げれば、遅延は縮む（実機未確認）。
- **15.x の release notes は未取得**（検索で見つからず）。GitHub の CHANGELOG で確認が要る【要確認】。

### 3.3 点数で変わる BGM の実装例
- 2024〜2026 の具体的な公開例は、検索では見つからなかった【要確認】。
- 一般的な実装（BG-1）: 基本の層（持続音）、拾うごとに第 2 層（分散和音）、残り 10 秒で第 3 層（拍）。層は小節の頭で出し入れし、切り替えの前に最短滞在時間（4 秒程度）を置く（`sound-ergonomics-w1.md` 5.3 と同じ）【低】。

---

## 5. 4. 音色の質を上げる合成

| 手法 | 状況・根拠 | 実装の目安 | 所見 |
| --- | --- | --- | --- |
| **物理モデル（打撃・衝突・摩擦）** | AES の論文（AES 20317、2019）で、Web Audio の JavaScript による衝突・摩擦の効果音の合成が示されている【中】（検索の要約。細部は未確認） | 自作。モーダル（共振の周波数と減衰）を組む | 木の玉の衝突・木・金属に合う。今の `synth.js` の拡張で作れる |
| **モーダル合成（鐘・木・ガラス）** | 共振の周波数と減衰を変えるだけで、木・金属・ガラスに近い音が作れる、という一般的な知見【中】。npm の `modal-synthesis` は薄い（作者の説明が未整備）【要確認】 | 数個〜十数個の共振を並べる。各モードは `sin` ＋指数減衰 | 「鐘・木」の音色に直結する。今回の `sound-review-w1.md` 3-1 の「純音が 1 本」の問題を直接直せる |
| **FM 合成（ベル）** | 古典的な手法。`sound-ergonomics-w1.md` 8.3 でも使用 | 搬送波・変調比・変調の深さ | 軽い。鐘の音色に向く |
| **粒状合成（granular）** | 標準 API で作れる（AudioBuffer の小片を並べる）【低】 | 自作 | 環境音（ざわめき・雨）の質感に向く。このゲームでは、群衆のざわめきの素材として試す価値がある【低】 |
| **ウェーブテーブル** | 一般的な手法。ライブラリは今回確認せず | 自作 | 今の 4 種の波形（sine・triangle・square・sawtooth）より、少ない負荷で音色を変えられる【低】 |
| **畳み込み残響（IR）** | `ConvolverNode` は標準。IR は合成で作れる（今の `ambience.js` と同じ）【確】 | IR を 0.5〜1.5 秒で生成し、高域を時間で減衰させる | SE にも少量の残響を掛けると、空間が一体になりやすい（`sound-ergonomics-w1.md` 2.4）【低】 |

### 4 の読み取り
- 今の不足は「純音が 1 本」なので、**モーダル（共振の並び）と FM（ベル）**で、SE の音色が大きく変わる見込み【低】。Wasm エンジンは要らない。
- 環境音の質感は、**粒状合成＋帯ごとの中身の違い**（`sound-review-w1.md` 6.1）で改善が狙える【低】。

### 4.1 軽量なサンプルと iOS
- **Opus（WebM）**: Safari 17.4 以降では、WebM Opus が iOS と macOS で一貫して扱えるようになった、という報告がある（WebKit Bugzilla の記載）【中】。ただし、**多チャンネル（16ch など）の Opus は、2026 年の報告で decodeAudioData が失敗する**（未解決として記載）【中】。
- **CAF（Opus）**: iOS だけで失敗するという報告がある（2023）【中】。
- **推奨（初期案）**: **モノラルかステレオの WebM Opus を主とし、iOS の確認が取れない場合に備えて AAC（m4a）を併置する**【低】。読み込み失敗時は合成音で代わりに鳴らす（`sound-libs-w1.md` の T10 の考え方と同じ）。
- 容量の目安: 0.2 秒のモノラル 22kHz 16bit で約 9KB（非圧縮）。Opus の 1 音は数 KB 程度【低】（計算の目安。実測は未実施）。

---

## 6. 5. AI による音・音楽の生成（現状）

| 候補 | ライセンス（確認できた範囲） | 生成物の権利 | ゲームへの使い方 | 所見 |
| --- | --- | --- | --- | --- |
| **Stable Audio Open 1.0**（2024 年 6 月公開） | 当初は非商用（研究用）。後に Stability AI Community License へ移行し、**年収 $1M 未満の個人・組織は商用可、超えると Enterprise が要る**【中】（論文ページと派生物のライセンス文の要約） | Stability は「生成物は利用者が所有し、商用可」と主張（ベンダーの説明）【中】 | 効果音・環境音のループには向く。ただし、学習データは CC-BY（約 8,967 本）と CC0（約 4,907 本）で、**CC-BY の帰属表示が必要**【中】 | 商用可の条件（収益）を確認すること |
| **Stable Audio Open Small**（Arm と共同で発表） | Community License で、商用・非商用とも可と発表【中】。Hugging Face の card は「商用は stability.ai/license を確認」とあり、条件は曖昧【要確認】 | 同上 | 端末内で動かす目的の小型版。ゲームへの同梱は、ライセンス文の確認が要る | 試すなら、まずこの版の LICENSE を確認 |
| **Stable Audio 3.0**（2026 年 5 月の発表） | 発表記事のみ確認。Community License の下で商用利用可、と記載【中】（ベンダー記述） | 同上 | 6 分までの楽曲。ループの素材には大きすぎる可能性あり【低】 | 詳細は未確認【要確認】 |
| **ElevenLabs Sound Effects** | 有料プランに商用ライセンスが含まれる、と公式のヘルプが説明【中】。ゲームの同梱（配布）に関する条項は、確認できなかった【要確認】 | 規約の Exhibit 4 の条項に従う（本文は未取得） | 効果音の下絵・試作には使いやすい。**ゲームに音ファイルとして同梱すると配布と見なされる可能性があるため、規約を確認する** | 2026 年の解説記事の内容は、ベンダー規約と食い違う可能性があるため使わない |
| **AudioLDM 2** | ライセンスは未確認【要確認】 | — | — | 採否の判断は保留 |
| **MusicGen（Meta）** | 検索していない。重みの配布ライセンスは非商用（CC-BY-NC）とされることが多いが、今回は確認していない【要確認】 | — | — | 使う前に必ず確認。非商用なら採らない |

### 5 の注意（このゲーム向け）
- **「実在の楽曲の模倣はしない」前提を守る。** プロンプトに既存の作品名・作曲者名は入れない。
- **生成物はそのまま使わず、人が切って整える**（ループの継ぎ目・音量・帯域の調整、2〜5 秒の短い素材に分ける）。
- **訴訟のリスク**: 2025 年 12 月に、学習データの利用に関する訴訟が起きたと検索結果にあった（Stability AI と AudioSparx が相手。結果は未確認）【要確認】。
- **記録**: 使った素材ごとに、生成元・モデル名・版・ライセンス・取得日・プロンプト（要約）を残す（`sound-libs-w1.md` の SOURCES と同じ方式）。

---

## 7. 6. 聞く環境への対応

### 6.1 ラウドネスの計測（ブラウザ・オフライン）
- **needles**（domchristie）: Web Audio の音源から、momentary・short-term・integrated の K 重み付きラウドネスを計測する。EBU R 128 / BS.1770-4 を目指す。True Peak と LRA は未実装と README にある【中】。ライセンスは未確認【要確認】。
- **loudness-worklet**: AudioWorklet の計測器。BS.1770-5 準拠とし、BS.2217 の試験データで検証したと記載（lcweden の版）【中】（自己申告）。
- **bravoh-loudness（v0.1.0）**: TypeScript の BS.1770-4 / R128 計測器。integrated・LRA・momentary・short-term・True Peak を含むと記載。新しく、検証は未確認【要確認】。
- **lufs-web**: BS.1770-4 の Integrated・LRA・True Peak を Web Worker と Node で測るとする。検証は未確認【要確認】。
- **pyloudnorm（Python）**: BS.1770-4 の実装。CI の基準値として使える候補【中】（存在は検索で確認。使用は未確認）。
- **推奨**: 試作では **OfflineAudioContext で描画した WAV を pyloudnorm か Node 側の計測で測る**。ブラウザ内の計測はゲーム内の表示用に限る【低】。

### 6.2 目安
- 携帯機のラウドネス目安は **約 −18 LUFS**（ITU-R BS.2434 の要約。一次は未取得）【中】。真のピーク −1 dBTP 以下【中】。`sound-ergonomics-w1.md` と同じ初期値。

### 6.3 iOS Safari の扱い
- **消音スイッチ**: Web Audio は iOS で「アンビエント」扱いになり、**消音スイッチに従う**。`<audio>` 要素は従わない（WebKit の報告）【中】。回避策として、無音の `<audio>` を同時に再生する方法が広く使われる（`unmute-ios-audio` など）【中】。ただし、この回避策が現行 iOS で有効かは未確認【要確認】。
- **Audio Session API**: `navigator.audioSession.type = "playback"` が Safari 16.4 以降で使える、という個人の記事がある（iOS 26 で確認と記載）。公式の確認は取れていない【低】。**実機で確認してから採用**。
- **AudioContext の開始**: ユーザー操作の中で `AudioContext` を作るか再開し、短い無音のバッファを一度鳴らす。`resume()` だけでは足りないという報告がある【中】。
- **既知の不具合**: バックグラウンドから戻った後に AudioContext が無音になる報告がある（PWA）【中】。`statechange` を見て、必要なら再開する。
- **振動（Vibration API）**: `navigator.vibrate()` は iOS の Safari では実装されていない（W3C の実装報告。caniuse も同様）【中】。iOS で触覚を出すには、隠した `<input type="checkbox" switch>` を押させる回避策がある（WebHaptics のライブラリ）【中】。**iOS の振動は前提にせず、Android の振動と画面表示を併用する**（`sound-ergonomics-w1.md` 4.3）。

---

## 8. 7. 音の品質を測る・テストする

- **OfflineAudioContext** で、ゲームの音を決まった入力で描画して WAV にする（既存の `sound-libs-w1.md` と `sound-review-w1.md` の方法）【確】。
- 測る項目: ピーク・RMS・LUFS（上の計測器）・帯域の割合（300Hz 未満・300〜6k・6k 超）・立ち上がり（10→90%）・末尾の減衰（−60dB まで）・ループの継ぎ目の段差【低】。
- **シャープネス・ラフネス（Zwicker）**: 計測の候補として MOSQITO（Python）があるが、今回は存在と使い方を確認できず【要確認】。
- **CI**: Node で数値テストを回し（既存のテストの流れ `audio-synth.test.js` と同じ）、帯域・ピーク・有限値を判定する。耳での判定は別に行う（`sound-ergonomics-w1.md` 6.3）【低】。

---

## 9. 8. 推奨の構成（3 案）

### 比較表

| 観点 | (あ) 自前 Web Audio ＋ AudioWorklet（物理モデルの SE）＋ Tone.js の Transport（BGM 層） | (い) 制作ツールで作ったステム（人が作る、または AI 生成を手で整える）を Opus・AAC で持ち、小節同期で出し入れ | (う) WebAssembly の音声エンジン（Csound・FaustWasm など） |
| --- | --- | --- | --- |
| 音の質 | 中〜高。SE は物理モデルで改善の余地が大きい。BGM は合成の限界がある【低】 | 高。BGM は人の作る音がそのまま使える。ただし素材の質に依存【低】 | 高（設計の自由度）。ただし、このゲームの音に合わせた作り込みに時間が要る【低】 |
| 容量 | Tone.js 約 80KB gzip（実測）＋ SE の数値。小さい | ステム 3〜4 層 × 数十秒 ＋ SE の Opus。合計 数百 KB〜1MB 程度（見積り）【低】 | Wasm 本体の容量は未確認。数百 KB〜数 MB の見込み【要確認】 |
| 負荷（スマホ） | 低〜中（Tone.js の常時処理は要確認） | 低（再生するだけ） | 中〜高（Wasm の実行・コンパイル） |
| 遅延 | Tone.js の既定の lookAhead（0.1 秒）を下げる必要あり。自前の AudioWorklet なら小さい【中】 | 低（AudioBufferSourceNode を `currentTime` で予約） | 低（AudioWorklet 内の処理） |
| 作る手間 | 中（SE の物理モデル・BGM の譜面） | 中〜大（作曲・録音・整音。AI 生成を使うなら確認が増える） | 大（エンジンの組み込み・数値の作り直し） |
| ライセンス | 自作（問題少）。Tone.js は MIT | 素材ごとに確認が要る（自作・CC0・商用可の AI のみ。CC-BY は帰属表示）【中】 | Csound は Apache-2.0 と LGPL-2.1（wasm-bin）、FaustWasm は LGPL-3.0 の表示。組み込みの条件は法務確認が要る【要確認】 |
| 設計規範（`sound-ergonomics-w1.md`）との相性 | 高い（点数の平滑化・小節の頭の切り替えを書きやすい）。BGM の心地よさは素材次第 | 高い（層の切り替えを小節の頭に置ける）。素材の質が規範の多くを満たす鍵 | 高い（音の自由度が高い）。ただし実装が重く、試作の回転が遅い |
| 試作までの時間 | 短い | 中（素材を作る時間） | 長い |

### 推奨

1. **まず試すのは (あ) を軽くした版**: SE は自前の合成に物理モデル（モーダル＋FM）を足し、圧縮を外す（`sound-review-w1.md` の T1・T2 と同じ）。BGM は **(い) の考え方（層を素材として持つ）**で作る。Tone.js は「譜面を書くのが楽になる」場合にだけ入れる【低】。
   - 理由: 問題の大半は経路と音色で、ライブラリの選択は二次的。素材の BGM を作る手間は要るが、合成だけの BGM よりも心地よくなりやすい見込み【低】。
2. **次の候補は (い)**: BGM の質が合成で足りないと分かったら、素材（自作・AI 生成を手で整えたもの）へ切り替える。ライセンスの確認を素材ごとに行う。
3. **(う) は見送り**: 容量・ライセンス・組み込みの手間に対し、このゲームの音の数と長さでは効果が小さい見込み。LGPL の条件が確定し、かつ音色の作り込みで足りないと分かった時点で再検討する。

### 最小の試作（聞き比べ）

**目的**: BGM の方式を決める。SE の改善とは別に、BGM だけを比べる。

- 作るもの（各 60 秒のループ、同じ調・同じ点数の段階）:
  - **BGM-a**: Tone.js で BG-1 の 3 層（持続音・分散和音・拍）を合成。`Transport` で小節の頭に切り替える。
  - **BGM-b**: 手で作った 3 層のステム（Opus または AAC、各層 8 小節程度）を、AudioContext の時刻で小節に合わせて出し入れする。
  - **BGM-c**: AI 生成（ライセンス確認済みのもの）で作った層を、ループ・音量・帯域を手で整えたステム。
- 作る手順（1 日程度）:
  1. 点数の段階（0〜3）を表す 4 つのパターンを用意する（層の数だけが変わる）。
  2. 3 案を同じ音量（RMS の差 ±1dB 以内）に合わせる（オフラインで測る）。
  3. スマホ（iPhone の Safari・消音スイッチ on と off、Android の Chrome）で、各案を 1 分ずつ聞く。
- 判定（`sound-ergonomics-w1.md` 6.3 の項目）: 心地よさ・うるささ・飽き・層の切り替えの自然さ（各 1〜7）。盲検（どの案か伏せる）で 8 人程度。
- 同時に確かめる iOS の項目: 消音スイッチ off のときに音が出るか（Web Audio と無音 `<audio>` の併用を比べる）、AudioContext の再開、Opus の読み込み（WebM と AAC）。

---

## 10. 未確認・限界

- Wasm エンジン（Csound・FaustWasm）の容量・起動時間・スマホでの負荷は**未測定**。
- RNBO・SuperCollider の Web 版は**未確認**。
- FMOD・Wwise の Web 版の条件は**未確認**（料金ページの一部のみ）。
- Tone.js 15.x の release notes と lookAhead の変更は**未確認**。
- WAM 2.0 の正式リリースは**未確認**（alpha の版のみ確認）。
- AI 生成の各モデル（AudioLDM 2・MusicGen）の**ライセンスは未確認**。ElevenLabs のゲーム同梱の条項も**未確認**。
- 訴訟（Stability AI の学習データ）の**結果は未確認**。
- iOS の消音スイッチ・Audio Session API・Opus の多チャンネルは、**二次資料（バグ報告・個人の記事）**のみ。実機での確認が要る。
- ITU-R BS.2434 の数値は検索の要約のみ。一次文献は未取得（`sound-ergonomics-w1.md` と同じ）。
- 点数で変わる BGM の 2024〜2026 の具体的な公開例は、見つけられなかった。
- 音色・配置・音量の判断は**すべて実機で決める**。ここに書いた数値は初期案。
- 既存の楽曲・ゲームの音は模倣していない。

---

## 11. 出典

- Csound（Mintlify、LGPL-2.1 の wasm-bin）: https://www.mintlify.com/csound/csound/platforms/web-assembly
- Csound（@csound/browser、Apache-2.0 の表示）: https://www.jsdelivr.com/package/npm/@csound/browser
- FaustWasm（npm・jsDelivr、LGPL-3.0 の表示）: https://www.jsdelivr.com/package/npm/@grame/faustwasm、https://npmjs.com/package/@grame/faustwasm
- Grame の FaustWasm 論文（Zenodo, 2025-11-18）: https://zenodo.org/records/17642240
- Strudel（AGPL の表示）: https://deepwiki.com/blakkd/strudel_documentation、https://alternativeto.net/software/strudel/
- Glicol: https://github.com/chaosprint/glicol
- WAM 2.0（npm の alpha）: https://app.unpkg.com/@webaudiomodules/api@2.0.0-alpha.6/files/README.md
- WAM の 10 年の回顧（AES）: https://aes2.org/publications/elibrary-page/?id=23110
- FMOD のライセンス: https://fmod.com/licensing、無料の条件の記事: https://mcvuk.com/development-news/audio-middleware-fmod-studio-goes-free-for-indies/
- Wwise の料金ページ（未取得）: https://audiokinetic.com/pricing/for-games
- GDC 2021 の縦と横（Winifred Phillips・記事の要約）: https://www.gamedeveloper.com/game-platforms/hybrid-horizontal-vertical-structure-for-game-music-composers-from-spyder-to-sackboy-gdc-2021-、https://gamedeveloper.com/audio/horizontal-resequencing-and-dynamic-transitions-for-game-music-composers
- Audiokinetic（インタラクティブ音楽）: https://www.audiokinetic.com/en/blog/how-to-use-interactive-music-to-score-gameplay/
- Tone.js（unpkg の README・型定義）: https://unpkg.com/tone@15.0.4/README.md、https://github.com/Tonejs/Tone.js
- 物理モデルによる Web Audio の効果音（AES 20317）: https://www.aes.org/e-lib/browse.cfm?elib=20317
- modal-synthesis（npm）: https://npmjs.com/package/modal-synthesis
- Opus（WebKit のバグ報告）: https://bugs.webkit.org/show_bug.cgi?id=245428、https://bugs.webkit.org/show_bug.cgi?id=327697、https://developer.apple.com/forums/thread/775937、対応表: https://docs.w3cub.com/browser_support_tables/opus
- Stable Audio Open（論文）: https://arxiv.org/html/2407.14358v2
- Stable Audio Open Small（HF）: https://huggingface.co/stabilityai/stable-audio-open-small
- Stability のライセンス比較（ベンダー説明）: https://stability.ai/explainers/stable-audio-vs-competitors-licensing-export-rights-and-self-hosting-compared
- Stable Audio 3.0（記事）: https://www.digitalmusicnews.com/2026/05/21/stability-ai-3-0-release/
- ElevenLabs のサウンドエフェクト規約: https://elevenlabs.io/sound-effects-terms
- ElevenLabs のゲーム向け解説（ベンダー）: https://elevenlabs.io/blog/best-game-sound-effects
- needles（ラウドネス）: https://github.com/domchristie/needles、https://www.npmjs.com/package/@domchristie/needles
- loudness-worklet: https://socket.dev/npm/package/loudness-worklet
- bravoh-loudness: https://www.jsdelivr.com/package/npm/bravoh-loudness
- unmute-ios-audio（消音スイッチの回避策）: https://github.com/feross/unmute-ios-audio
- iOS の振動（W3C 実装報告）: https://w3c.github.io/vibration/reports/implementation.html
- WebHaptics（iOS の触覚の回避策）: https://www.mintlify.com/lochie/web-haptics/advanced/browser-support、https://azukiazusa.dev/blog/ios-safari-web-haptics.md
