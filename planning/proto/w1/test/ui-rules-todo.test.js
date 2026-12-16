// デザインルール（docs/ui-rules-w1.md）の自動検査の予定表。実装したら it.todo を外して本物の検査にする。
import { describe, expect, it } from 'vitest';
import { resultLayout } from '../src/render/ui-layout.js';
import { RESULT_BUTTON } from '../src/render/ui-layout-result-btn.js';
import { tipLayout } from '../src/render/ui-layout-tips.js';
import { ALPHA } from '../src/render/ui-tokens.js';

describe('ui-rules todo（docs/ui-rules-w1.md）', () => {
  it.todo(
    'U-K1（修正）部品は `HUD_ZONE`（y 633〜844）内、確定ボタンなど押す的は操作域の外（下端が 633 以下）。部品は自',
  );
  it.todo('U-K2（採用）座標・寸法は GRID の倍数か名前つき定数。部品間の余白は `GAP.s`（8px）以上');
  it.todo('U-K3（修正）リングの長さ = `BRAKE.fullPx`。足のレールの長さ = 指の距離（2×`FOOT.range`×`FOOT');
  it.todo('U-K4（採用）数値の読み出し（「速さ N%」）は、親指で隠れない位置（レバー操作域の上）に置く');
  it.todo(
    'U-K5（採用）重要度は主（タイマー・残り）＞副（点数・本物・速さ）＞静（ラウンド・ヒント）の 3 段。同じ重要度は同じ `TYPE`',
  );
  it.todo(
    'U-K6（修正）字は 13px 以上、字に透明度を掛けない。静の字は `mute`、plate 上の副・主は `ink`/`ink2`',
  );
  it.todo('U-K7（採用）反転は状態変化のためだけ（常時 1・最大 3）。無効・未達は中抜き or `ALPHA.half`');
  it.todo('U-K8（採用）目盛りの数値は定数から組み立て、字面を直書きしない。量を示す見出しをつける');
  it.todo('U-K12（採用）コックピットに、犯人の位置・距離・正誤を示す表示を置かない');
  it.todo(
    'U-P1（採用）犯人だけの型・大きさ・姿勢の癖を作らない。決める関数は seed・id（姿勢は時刻も）だけを取り、`kind` を取らな',
  );
  it.todo('U-P2（採用）犯人の型×大きさ×姿勢の分布は群衆と同じ');
  it.todo(
    'U-P3（修正）描画の外形は判定の矩形に収める（胴 0.03 S 以内、頭・付属物 0.08 S 以内）。または矩形のほうを絵に合わせて',
  );
  it.todo('U-P4（採用）傾きは頭の中心が矩形に残る角度まで（約 8.1°）。または矩形を傾きに合わせる');
  it.todo('U-P5（採用）かがみ・呼吸で矩形と絵の上端が 0.1 S 以上ずれない');
  it.todo('U-P6（採用）矩形の式は `bodyRect` の 1 か所だけ');
  it.todo(
    'U-P7（修正）遠い人は線を減らし、淡く（段階 LOD）。S<40 では線の下限 1px より細い線を描かない。LOD の境と濃さは実測',
  );
  it.todo(
    'U-P8（修正）型の識別は輪郭で。S=24 で任意の 2 型の輪郭差（XOR÷和集合）0.2 以上。型の総身長は 1.0 S±0.03',
  );
  it.todo('U-P9（採用）大きさ 3 段は足元（baseY）を揃えて拡大。かがみ・傾きでも接地を保つ');
  it.todo('U-P10（保留）犯人の現れる位置・順位を群衆と同じ分布にする');
  it.todo('U-P11（採用）描画は奥から手前（dz 降順、同距離は id 昇順）');
  it.todo('U-P12（採用）遮蔽 60% 以上は指名不可（0.59 可・0.60 不可の境界）');
  it.todo(
    'U-P13（採用）型を足すときは 4 か所（`HEAD`・painter・`LOOKS`・テスト）を表 1 つから作る。ファイルは余裕 2',
  );
  it.todo('U-S1（採用）層の順序は固定（世界→床→人→HUD→オーバーレイ）で、`screens.js` の 1 か所に書く');
  it.todo(
    'U-S2（採用）タップできる要素は 48px 四方以上、互いに `GAP.s` 以上離す。描画と判定は同じ定数から引く',
  );
  it.todo('U-S3（採用）指名の確定・取り消しボタンは操作域と重ならず、レバーと誤爆しない距離を取る');
  it('U-S4（修正）押せない間は、押せないと分かる見た目（中抜き）で出す。出ない時間を作らない', () => {
    const m = { reason: 'escaped', round: 1, points: 0, items: 0, itemGoal: 3, fakeHint: 'x' };
    for (const reason of ['spotted', 'escaped', 'stepped']) {
      const at = (wait) => resultLayout({ ...m, reason, wait }).slice(-2);
      const [wRect, wText] = at(3.85);
      expect(wRect).toMatchObject({
        kind: 'rect',
        x: RESULT_BUTTON.x,
        y: RESULT_BUTTON.y,
        stroke: expect.any(String),
      });
      expect(wRect.fill).toBeUndefined();
      expect(wText.text).toBe('あと 4 秒');
      expect(at(0.2)[1].text).toBe('あと 1 秒');
      const [rRect, rText] = at(0);
      expect(rRect.fill).toBeDefined(); // 待ちが終わると反転（黒地）
      expect(rText.text).toMatch(/^タップで/);
      expect(wRect.alpha === undefined || ALPHA[wRect.alpha] !== undefined).toBe(true);
    }
  });
  it.todo(
    'U-S5（採用）色はトークン名だけ。UI の層に `#rrggbb`・`rgba` を直書きしない。暗い地で `mute` は使わない（',
  );
  it.todo('U-S6（採用）半透明の幕は `ALPHA` の 2 段だけ。動きは `MOTION` の長さだけ。揺れ・点滅なし');
  it.todo(
    'U-S7（修正）文言は言い切り（話しかけ「〜よ」を混ぜない）。ボタン 7 字・見出し 8 字・ヒント 14 字・説明 18 字以内。折り',
  );
  it.todo('U-S8（採用）局面の切替で、同じ要素は同じ語・位置・色を引き継ぐ');
  it('U-S9（修正）動きを減らす設定でも情報は減らさない（動きだけ止める）：ヒントは残り、フェードだけ無い', () => {
    for (const t of [0.05, 1.05, 2.05]) {
      const still = tipLayout(t, true);
      expect(still.length).toBeGreaterThan(0);
      expect(still.every((it) => it.alpha !== 'half' || it.kind === 'rect')).toBe(true);
      expect(tipLayout(t).some((it) => it.alpha === 'half')).toBe(true); // 通常は薄く出る
      expect(still[0].alpha).toBeUndefined(); // 動きを減らすなら出現の薄い段階が無い
    }
    expect(tipLayout(1.05, true).map((it) => it.text)).toEqual(tipLayout(1.5).map((it) => it.text));
  });
  it.todo('U-S10（採用）種明かしの中央（顔の領域）に文字・札を重ねない。ヒントは下帯（y≥633）');
  it.todo('U-S11（採用）同じ種類の部品は `ui-parts.js` の関数で作る（ボタン・帯・札・点の並び）');
  it.todo(
    'U-S12（採用）描画は配置の純粋関数（DrawItem[]）と薄い描画。1 ファイル 220 行（実質 200 行）以内、180 行を超',
  );
});
