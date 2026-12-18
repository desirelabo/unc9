# W1 UI・デザインの外部調査と提案（SA-6）

作成日: 2026-12-13　性質: 調査と提案だけ（実装なし）。検索語は一般的な語のみで、プロジェクト固有の内容は含めていない。

## 0. 調べ方の限界（先に読む）

- この環境では WebSearch の結果の要約しか読めず、各ページの本文（WebFetch）は、接続できるサイトが限られているため取れなかった。そのため **公開日を確認できた出典だけを「採用」**、日付が確認できない出典は「参考（日付未確認）」とし、提案の根拠には使わない。
- 出典の区分：**採用**＝日付が URL や検索結果で確認でき、2 年以内（2024-12 以降）。**標準**＝規格・公式の指針で、版の日付は検索結果では未確認だが、現行の規格として広く参照されているもの（根拠の強さは中）。**参考**＝日付が不明、または 2 年より古い。結論の根拠にしない。
- ゲーム HUD に限った 2025〜2026 年の権威ある標準は見つからなかった（検索で確認）。ゲーム固有の項目（3・4）は、根拠が弱いことを明記して、W1 の設計判断として書く。

### 現在の画面の実情（読んだもの）

- 画面 390×844 固定。操作域は下 1/4（y=633〜844）。`docs/rules-ui-system.md` の 5 段の白黒、13px 以上の字、動きは薄れと数え上げだけ。
- 指名（`src/render/designate/designate-view.js`・`src/core/designate.js`）：上部に黒帯の案内（y=64、高さ 40）、指名した人を太い枠で囲む、「確定」ボタン（220×52、y=569〜621、操作域の直上）。確定は **1 回のタップで即 locked**。人のタップ判定は胴体＋余裕 14px。
- `ui-tokens.js`：`mute #6e6e6e` を `plate #e8e8e8`（操作域の地）に載せると、コントラスト比は約 4.2:1（計算値。13px の小さい字には 4.5:1 に届かない）。白地（結果画面）では約 5.1:1 で足りる。
- コードに、振動（vibrate）・`prefers-reduced-motion` の参照は無い。高 DPI（`main.js` の dpr）と字体の読み込み（`ui-font.js`）は実装済み。

## 1. モバイルの HUD・親指操作域

### 分かったこと

- 親指の届く範囲の考え方は、2016 年の Hoober の研究に由来する。近年は「単純な図は実態を表さない。持ち方は人により違う」という見直しがある（Toptal、2025-09 発行の記事として検索結果に表示。https://www.toptal.com/designers/ui/fundamental-guide-mobile-usability ）。**参考**（発行日は検索結果の表示のみ）。
- ゲーム HUD の公式の資料は、必要な情報だけを出す・同時に使う操作は 5〜6 個程度に抑える、と述べる（Epic「Designing for Mobile in Fortnite」。https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite ）。**参考**（日付未確認）。
- タップ目標の大きさ：WCAG 2.2 の 2.5.8（AA）は 24×24 CSS px 以上（または周囲に 24px の間隔）、2.5.5（AAA）は 44×44。Apple は 44pt、Material は 48dp（検索結果の要約。https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Proposed_SC_Target_Size ほか。Deque の 2025.7.2 版の文書にも同じ数字：https://docs.deque.com/devtools-mobile/2025.7.2/en/ios-touch-target-spacing ）。**標準・採用**。
- 小さな目標の周りには、効かない余白ではなく「当たり判定の余裕」を足すのが定石（上の資料群の共通点）。

### W1 への具体案

- 「確定」(220×52) は 44 を超えており問題なし。**人のタップ判定**は、遠い人（画面上で細い）だと胴体幅＋余裕 14px でも 44px 未満になりうる。**遠い人ほど判定の余裕を広げる**（最低でも画面上の幅が 44px 相当になるまで）、重なったら一番近い人を取る。実装：小。
- 「確定」は今の位置（操作域の直上、右手の親指で届く）を維持。中央寄せでなく親指側に寄せる案は、左利きの人が困るので採らない。

### やらない方がよいこと

- 小さな目標を増やす（HUD に押せる物を足す）。ゲーム域に押せる物を置く（親指で隠れる）。

## 2. 白黒・低彩度の視認性

### 分かったこと

- 失敗の大半は色相でなく**明暗（value）の失敗**。背景の細部は明暗と彩度を押さえ、ゲームに必要な物が埋もれないようにする。コントラストは「注意を引く」ので、全部を強くすると何も目立たない。色が使えない場合、シルエットと光が主な手段（Game Developer の記事、検索結果の要約。https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game ）。**参考**（日付未確認）。
- Xbox のガイドは、UI 要素と背景のコントラストを確保し、高コントラスト表示では 7:1 以上を目安にする（https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102 ）。版は XAG 3.2（2023-06-08 が最新版として検索結果に表示。2 年以上前のため**参考**）。
- 通常の文字は 4.5:1 以上、大きい文字は 3:1 以上（WCAG の標準値。Unity の記事も同じ数字を紹介：https://unity.com/blog/video-game-accessibility-basics ）。**標準**。

### W1 への具体案

- 操作域（`plate` の地）の `mute` の字（13px）は約 4.2:1 で、基準に僅かに足りない。`mute` を `#5f5f5f` 程度に濃くする（約 5.2:1）か、静の字を `ink2` にする。実装：小（トークン 1 つ）。
- 世界（薄暗い駅）の上に置く UI は、地を黒の帯＋白字（反転）で出す（案内帯は既にこの形）。細い線だけの指名枠は、背景が明るい所で消えるので、**黒の太線＋白の細い縁**の二重にする。実装：小。
- 犯人候補の見分けは「シルエットと明暗」に頼る前提で、HUD の側では色の代わりに太さ・反転・形で区別する（既存の原則 3 と一致）。

### やらない方がよいこと

- 全部を高コントラストにする（優先が消える）。灰を 4 段以上に細かく刻む（白黒 5 段の規則が崩れる）。

## 3. 「選んで確定する」操作の誤タップ防止と気持ちよさ

### 分かったこと

- 確認ダイアログは安く作れるが、全員の手間を増やし、慣れると読まずに押される。長押し（1〜2 秒、満ちるゲージ）やスワイプは意図を示させる方法だが、頻繁な操作には向かない（Baymard。https://baymard.com/blog/handling-accidental-taps-on-touch-devices ）。**参考**（日付未確認。長押しの裏付けは実務者の記事が中心で弱い）。
- ラベルは「確認」のような一般語でなく、結果が分かる具体的な語にする（Smashing Magazine、2024-09。https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces ）。**採用**。
- 重大な操作は、無害な操作の隣に置かず、少し押しにくくしてよい（NN/g「Proximity of Consequential Options」。https://www.nngroup.com/articles/proximity-consequential-options/ ）。**参考**（日付未確認）。
- 取り消せる（元に戻せる）設計が、利用者にとって最良（Baymard。上記）。**参考**。

### W1 への具体案

- 現状：人をタップ → 「確定」を 1 回タップ → 即確定、取り消し不可。**1 回のタップで取り返しがつかない**のが最大の弱点。
- 案 A：確定ボタンを**長押し 0.5 秒**（ゲージが左から満ちる。途中で離せば取り消し）。確認画面は出さない。実装：中。
- 案 B：確定後 **1.5 秒は「取り消す」**が出る（残り時間が少ないときは 0.5 秒）。実装：中（core の `locked` に猶予を足す）。
- 案 C：ラベルを「確定」から「この人で確定」へ（指名した人が分かる）。実装：小。
- 気持ちよさ：確定の瞬間に、枠が一度だけ太くなる（120%まで、300ms。既存の動きのルールの範囲）。音・振動は 5 節の注意を参照。

### やらない方がよいこと

- 「本当に確定しますか？」の確認ダイアログ（時間が残り 30 秒しかない。読まれず、手間だけ増える）。確定ボタンを画面の端や隠れた場所に置く。

## 4. ピントやぼけを遊びにするフィードバック

### 分かったこと

- 被写界深度は「焦点からの距離に応じたぼけ」で、注意を引く手段として使われる（Unreal の公式資料。https://dev.epicgames.com/documentation/unreal-engine/depth-of-field-in-unreal-engine ）。**参考**（日付未確認）。
- 手動のピント操作の例（Rust の Wiki）：焦点の範囲を「黒＝ピント内、白＝ピント外」で見せるデバッグ表示があり、学習の助けになる（https://wiki.facepunch.com/rust/Depth_Of_Field ）。**参考**。
- 焦点距離を操作する難しさの事例：The Crush House は手動のピントを入れず自動にし、ピントの外れで罰しない設計にした（Game Developer。https://gamedeveloper.com/design/deep-dive-developing-a-rating-system-and-recording-tv-in-the-crush-house ）。**参考**（日付未確認）。
- 「ピント＝遊び」を主題にしたゲームの設計の定説は、検索では見つからなかった。**根拠なし**。

### W1 への具体案（設計判断。外部の根拠は弱い）

- 「ピントが合った」瞬間を、リングの目盛りと世界のぼけの 2 か所で同時に知らせる（片方だけだと見逃す）。ぼけが消える瞬間にリングの指標を 1 回だけ太くする。実装：小。
- ピントが合っていない間も、**近づいている方向**（リングの指標の向き）が分かる表示を足す。実装：中。`hint`（SA-4 の focusHint）の延長で足せる。

### やらない方がよいこと

- ぼけの量を HUD の数字で出す（世界の側で伝える）。ピントを外したことへの罰の演出（画面の揺れは既存の規則で禁止）。

## 5. アクセシビリティ

### 分かったこと

- 色だけで情報を伝えない：形・記号・模様を併用する（Xbox の指針：他のチャンネルで補強する。IGDA の資料：https://igda-gasig.org/?p=42 ）。**参考**（日付未確認）。W1 は白黒なので構造的に満たす。
- 動き：OS の `prefers-reduced-motion` を読み、ゲーム側でも上書きできるようにする（Roblox のドキュメント。https://create.roblox.com/docs/production/publishing/accessibility.md ）。**参考**（日付未確認）。
- 字の大きさ：読める既定の大きさにし、拡大できるようにする（Unity。上記）。ゲームの字幕は 1080p で 46px 以上という数字は**確認できず採らない**。Xbox 3.2 は字幕の最小サイズを大きくする方向（2023-06、参考）。
- 2025 年の Xbox の発表は、字幕・UI の字・HUD の大きさを調節できる機能に触れている（https://news.xbox.com/en-us/2025/05/15/global-accessibility-awareness-day-2025-xbox/ 、2025-05-15）。**採用**（実装の規則ではなく、方向性の根拠）。

### W1 への具体案

- `prefers-reduced-motion: reduce` のとき、数え上げ・薄れ・伸び縮みを切る（値は即時に変える）。実装：小（トークンの `MOTION` に切り替えを 1 つ）。
- 字の大きさ：13px 未満は使わない（既存の規則）。**操作域の「label」13px をそのままにせず、主の情報（タイマー・指名の案内）は 16px 以上**を保つ。設定で「大きい字」に切り替える案は、画面が 390px と狭いので**やらない**（崩れる）。
- 色に頼らない点は、「合っていれば確定」「確定した」の状態を、文字と反転の両方で伝える（現状もほぼ満たす）。
- 振動：携帯の `navigator.vibrate` は、対応が端末・ブラウザで違い、一部の環境では使えない。使うなら確定の瞬間の 1 回（20〜30ms）だけにし、設定で切れるようにする。短い振動が体験を良くするという研究は 1 本（CHI 2021）のみで、**2 年以上前のため参考**。実装：小だが、効果は不確実。

### やらない方がよいこと

- 色の違いだけで状態を示す。点滅（既存の規則で 1 秒に 2 回まで。さらに減らす）。

## 6. 縦長 Canvas の字体・文字描画

### 分かったこと

- 高 DPI の Canvas は、CSS の大きさに `devicePixelRatio` を掛けた実画素で作り、`ctx.scale` で合わせる（web.dev「High DPI Canvas」。https://web.dev/articles/canvas-hidipi ）。**標準**（日付未確認）。W1 は `main.js` で実装済み（MAX_DPR あり）。
- 日本語の Web フォントは、Google Fonts が使用頻度で小分け（約 3000 字を 20 の断片に分け、ダウンロード量を約 80%減らした）にしている。W1 のように文字が少ない場合、必要な字だけに絞った自前のサブセット（fonttools で WOFF2）で更に小さくできる（Google の記事は 2018 年のため**参考**。fonttools の記事：https://uhiyama-lab.com/en/blog/webdev/optimize-subset-fonttools/ 、日付未確認）。
- Zen Kaku Gothic New は日本語用の分割済みの配布がある（Fontsource。https://fontsource.org/fonts/zen-kaku-gothic-new/cdn ）。**参考**。
- Canvas は字体の読み込み前に描くと代替の字体になる。`document.fonts.load()` を待ってから描く（一般知識。この検索では裏付けを得られなかった）。W1 の `ui-font.js` は読めるまで `sans-serif` で、読めたら切り替える方式。

### W1 への具体案

- **字体の読み込み完了時に 1 回再描画**を保証する（初回のちらつきを許す方針でも、結果画面が代替字体のまま固まらないように）。`ui-font.js` の挙動を実機で確認。実装：小。
- 描画する日本語の文字は有限なので、**使う字だけのサブセット**を作って同梱し、オフラインでも同じ見た目にする。実装：中（ビルド手順が増える）。効果は初回の読み込みの速さ。
- 数字の幅をそろえる（`tabular-nums` 相当）は既存の規則どおり。Canvas では `ctx.fontVariantNumeric` ではなく、等幅の数字を持つ字体を選ぶか、桁ごとに位置を決める。

### やらない方がよいこと

- 字体を 3 つ以上使う。表示のたびに `ctx.font` を文字列で組み直す（毎フレームの無駄）。

## 7. 効果が大きく、実装が小さい順の上位 5 つ

| 順  | 提案                                                                                                             | 節  | 効果                                    | 大きさ                           | 根拠の強さ                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------- | --- | --------------------------------------- | -------------------------------- | --------------------------------------------------------------- |
| 1   | 確定の誤タップ防止：ラベルを「この人で確定」にし、確定後 1.5 秒の「取り消す」猶予（または長押し 0.5 秒）を入れる | 3   | 大（取り消せない 1 タップが最大の弱点） | 小（ラベル）〜中（猶予・長押し） | 中（Smashing 2024-09。取り消しの利点は日付未確認の資料）        |
| 2   | 人のタップ判定を、遠い人でも画面上で 44px 相当まで広げ、重なったら近い人を選ぶ                                   | 1   | 大（指名の取り損ねを減らす）            | 小                               | 中（WCAG 2.5.8/2.5.5、Apple 44pt、Material 48dp）               |
| 3   | `mute` を濃くして、操作域の地（`plate`）で 4.5:1 以上にする                                                      | 2   | 中（小さい字が読める）                  | 小（トークン 1 つ）              | 強（WCAG の標準値。計算で確認）                                 |
| 4   | `prefers-reduced-motion` を読み、動き（数え上げ・薄れ・伸び縮み）を切る                                          | 5   | 中（酔いやすい人・設定を尊重）          | 小                               | 中（Roblox の資料は日付未確認。規格の趣旨は WCAG 2.3.3 と同じ） |
| 5   | 指名枠を「黒の太線＋白の細い縁」の二重にして、明るい背景でも消えないようにする                                   | 2   | 中（指名した人が見える）                | 小                               | 弱（明暗の原則は日付未確認の資料。W1 の設計判断）               |

次点：ピントが合った瞬間をリングと世界の 2 か所で同時に知らせる（4 節、小、根拠は弱い）／字体の読み込み完了時の再描画の確認（6 節、小）／確定の瞬間の短い振動（5 節、小、効果は不確実）。

## 8. 出典の一覧

| 出典                                                                    | URL                                                                                                                                     | 日付                          | 区分                   |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------- |
| Smashing Magazine「How To Manage Dangerous Actions In User Interfaces」 | https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces                                                   | 2024-09（URL）                | 採用                   |
| Xbox 世界アクセシビリティの日                                           | https://news.xbox.com/en-us/2025/05/15/global-accessibility-awareness-day-2025-xbox/                                                    | 2025-05-15（URL）             | 採用                   |
| Deque 触れる目標の間隔                                                  | https://docs.deque.com/devtools-mobile/2025.7.2/en/ios-touch-target-spacing                                                             | 2025-07（版番号）             | 採用                   |
| WCAG 2.2 2.5.8・2.5.5（W3C）                                            | https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Proposed_SC_Target_Size                                                                   | 版の日付は未確認              | 標準                   |
| Xbox Accessibility Guidelines 102                                       | https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102                                                | 3.2（2023-06-08、2 年以上前） | 参考                   |
| web.dev「High DPI Canvas」                                              | https://web.dev/articles/canvas-hidipi                                                                                                  | 日付未確認                    | 標準                   |
| Baymard「Handling accidental taps」                                     | https://baymard.com/blog/handling-accidental-taps-on-touch-devices                                                                      | 日付未確認                    | 参考                   |
| NN/g「Proximity of Consequential Options」                              | https://www.nngroup.com/articles/proximity-consequential-options/                                                                       | 日付未確認                    | 参考                   |
| Epic「Designing for Mobile in Fortnite」                                | https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite                                                       | 日付未確認                    | 参考                   |
| Toptal モバイルの使いやすさ                                             | https://www.toptal.com/designers/ui/fundamental-guide-mobile-usability                                                                  | 2025-09（検索結果の表示）     | 参考                   |
| Game Developer「Reduce visual confusion」                               | https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game                                                            | 日付未確認                    | 参考                   |
| Game Developer「The Crush House」                                       | https://gamedeveloper.com/design/deep-dive-developing-a-rating-system-and-recording-tv-in-the-crush-house                               | 日付未確認                    | 参考                   |
| Unreal・Rust の被写界深度の資料                                         | https://dev.epicgames.com/documentation/unreal-engine/depth-of-field-in-unreal-engine ・ https://wiki.facepunch.com/rust/Depth_Of_Field | 日付未確認                    | 参考                   |
| Roblox アクセシビリティ                                                 | https://create.roblox.com/docs/production/publishing/accessibility.md                                                                   | 日付未確認                    | 参考                   |
| IGDA Game Accessibility Top Ten                                         | https://igda-gasig.org/?p=42                                                                                                            | 日付未確認                    | 参考                   |
| Unity アクセシビリティの基本                                            | https://unity.com/blog/video-game-accessibility-basics                                                                                  | 日付未確認                    | 参考                   |
| fonttools サブセット化                                                  | https://uhiyama-lab.com/en/blog/webdev/optimize-subset-fonttools/                                                                       | 日付未確認                    | 参考                   |
| Google Fonts 日本語対応（2018）                                         | https://developers.googleblog.com/en/google-fonts-launches-japanese-support/                                                            | 2018（古い）                  | 参考                   |
| CHI 2021「Juicy Haptic Design」                                         | https://uwaterloo.ca/haptic-experience-lab/projects/juicy-haptic-design-vibrotactile-embellishments-can-improve                         | 2021（古い）                  | 参考（根拠に使わない） |

次の一手：サイトへの接続が許可された環境で、「参考」の出典の日付を確認し直し、上の順位の根拠の強さを更新する。
