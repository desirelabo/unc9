# 試聴用の音: 出典とライセンス

作成日: 2026-12-12。音はすべてリポジトリの外（`/tmp/sound-lib/`）で描き出した。リポジトリのコードは読み取りだけで、変更していない。

## 使った素材

| 素材 | 使った場所 | 出典 | ライセンス | 備考 |
| --- | --- | --- | --- | --- |
| plinkfx 0.3.0（効果音の数値と描画器） | 案B の `pickup-cc0` `fail-cc0` `dodge-cc0` `station-cc0` `bgm-cc0`（効果音・環境音・足音・BGM の音） | npm: https://www.npmjs.com/package/plinkfx / GitHub: https://github.com/maximilianfeix/plinkfx | 音（定義と描き出した音）: CC0 1.0（`LICENSE-SOUNDS` に明記）。描画・ツールのコード: MIT（`LICENSE`） | 録音ではなく、数値から合成した音。使った音: `gem`（拾う）、`squish`（踏む）、`swipe`（よける）、`windLoop`（空気・3 秒のループ）、`stepStone`（足音）、`harp`（BGM の音）。README は 303 音と書くが、配布物 0.3.0 の中身は 274 音だった |
| Tone.js 15.1.22（案A の描画） | 案A の全ファイル（`*-tone.wav`） | npm: https://www.npmjs.com/package/tone / GitHub: https://github.com/Tonejs/Tone.js | MIT | 音声素材は含まない。合成と残響（Freeverb）だけ使った |
| 自作の譜面と数値 | BGM の 4 コードの arp と bass（`bgm-*.wav`）、足音の数値（案C） | このメモの作成者 | 制作者の自作（プロジェクト内の扱いに従う） | 4 コード（Am-F-C-G）、1 周 8 秒。既存の楽曲は参照していない |
| 現行の `src/audio/` | `*-now.wav`（今の音）、案C の基になる数値 | リポジトリ `planning/proto/w1/src/audio/` | プロジェクトに従う | 読み取りのみ |

## 使わなかった素材（確認したが採用しない）

- Kenney（CC0 の効果音集。`kenney.nl`）: この環境から名前解決できず、確認できなかった。足音の録音がないため、足音は plinkfx の合成音で代用した。
- GitHub 上の CC0 の足音・環境音の録音: 検索（`footstep`・`ambient` など）で該当なし。
- sfx-kit（wyzowl/sfx-kit、CC0、320 音）: ライセンスは CC0 と確認できた（`LICENSE` と README）。ただし足音・駅の環境音がなく、今回の用途には合わなかったため使っていない。
- faust2webaudio（GPL-2.0、2016 年以降未更新）: GPL のため、このプロトタイプに組み込むなら要確認。今回は使っていない。
- tuna（Theodeus/tuna）: GitHub の license 欄は none、npm の tunajs は MIT と表示され食い違う。ライセンスが確定しないので使っていない。
