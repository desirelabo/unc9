// 人体の寸法（純粋な計算）。体型クラス・かがみ・大きさから、SDF の部品（カプセルと楕円）を作る。
// 解剖の比率：頭頂 1.0・あご 0.87・肩 0.82・胸 0.72・腰 0.62・骨盤 0.53・膝 0.28・足首 0.045（総身長 H に対する高さ）。
import { PERSON_BODY } from '../core/constants.js';
import { capsule as cap, ellipse as ell } from './person-sdf.js';

/** 総身長 H と size（PERSON_BODY.height の倍率で決めた大きさ）の比。今の絵の頭頂（約 1.12 size）に合わせる */
export const TOTAL = 1.1;
/** 太さ 3 段の倍率（細・中・太） */
const GIRTH = Object.freeze([0.84, 1, 1.2]);
/** 型 2 つの肩・腰の張り（0：腰が張る、1：肩が張る） */
const TYPE = Object.freeze([
  { shoulder: 0.92, hip: 1.1 },
  { shoulder: 1.1, hip: 0.94 },
]);

/**
 * 人の絵の外形（基準点から各方向へ広がる量 [px]）。傾きは描くときの回転なので、外形は直立の大きさで足りる。
 * @param {number} size
 */
export const boundsOf = (size) => {
  const k = size / PERSON_BODY.height;
  return { l: 0.26 * size + 2, r: 0.26 * size + 2, u: size + 58 * k + 2, d: 15 * k + 2 };
};

/**
 * 立ち姿（gait が null）と歩きの 1 コマ（gait：0〜1 の「足を上げる強さ」）の違いを、寸法の差としてまとめる。
 * 歩きは左脚を振り出した向きで作る（右脚が体重を支え、反対側は左右反転で作る）。
 * 立ち姿は重心を右脚に乗せたゆるい姿勢（左脚は力を抜く）。足を上げる強さ 1 が遊脚の最も高い瞬間で、体も最も高い。
 * @param {number} H 総身長
 * @param {number | null} gait
 */
function modsOf(H, gait) {
  const st = gait === null ? 1 : 0;
  const a = gait ?? 0;
  return {
    sway: (st ? 0.012 : 0.016 * a) * H, // 体の揺れ：骨盤は右（支える脚）、頭と胸は左へ
    bob: st ? 0 : 0.008 * H * (1 - a), // 両足が着く瞬間は体がわずかに低い（下が正）
    relax: st * 0.014 * H, // 立ち姿の左脚の抜き
    lift: 0.045 * H * a, // 左脚（遊脚）の足首の持ち上がり
    shL: st ? 0.02 * H : -0.014 * H * a, // 左肩の y（下が正）
    shR: st ? 0.006 * H : 0.008 * H * a,
    armWrist: { l: 0.015 * H * a, r: -0.03 * H * a }, // 腕の振り：右腕は前（短く高く）、左腕は後ろ（長く低く）
    armOut: { l: 0.012 * H * a, r: -0.006 * H * a },
    wrist0: { l: 0.024 * H, r: (st ? 0.04 : 0.026) * H }, // 手首の外への出（立ち姿は右手を少し離す）
  };
}

/**
 * 脚 1 本（ズボンの腿・すね、靴）。靴は動かず、膝は外へ出る（かがみの量に応じて。広がりすぎないよう 0.3 倍）。
 * 左脚は立ち姿で力を抜き、歩きでは持ち上がる。
 * @param {number} s -1（左）か 1（右） @param {{ H: number, g: number }} m 総身長・太さ
 * @param {number} hipY 股関節の y @param {ReturnType<typeof modsOf>} w
 */
function legOf(s, m, hipY, w) {
  const { H, g } = m;
  const left = s < 0;
  const relax = left ? w.relax : 0;
  const lift = left ? w.lift : 0;
  const hx = s * 0.07 * H * g ** 0.8 + (left ? -relax * 0.4 + 0.1 * lift : 0);
  const ankleY = -0.05 * H - lift;
  const d = ankleY - hipY;
  const bend = 0.3 * Math.sqrt(Math.max(0, (0.2375 * H) ** 2 - (d / 2) ** 2)) + (left ? 0.15 * lift : 0);
  const knee = [hx + s * bend - relax, (hipY + ankleY) / 2];
  const rt = 0.062 * H * Math.sqrt(g);
  return [
    cap([hx, hipY], [knee[0], knee[1]], [rt, 0.05 * H]),
    cap([knee[0], knee[1]], [hx - relax, ankleY], [0.05 * H, 0.042 * H]),
    ell(hx - relax, -0.022 * H - lift, 0.052 * H * Math.sqrt(g), 0.026 * H - 0.1 * lift),
  ];
}

/**
 * 腕 1 本（袖の上腕・前腕、手）。肩から下へ垂らし、肘をわずかに外へ置いて胴との間に細い隙間を残す。
 * @param {number} s -1 か 1 @param {{ H: number, sx: number }} m 総身長・肩の半幅
 * @param {number} shY 肩の y @param {ReturnType<typeof modsOf>} w
 */
function armOf(s, m, shY, w) {
  const { H, sx } = m;
  const k = s < 0 ? 'l' : 'r';
  const ex = s * (sx + 0.03 * H + w.armOut[k]);
  const wx = s * (sx + w.wrist0[k] + w.armOut[k]);
  const elbowY = shY + 0.18 * H;
  const wristY = elbowY + 0.17 * H + w.armWrist[k];
  return [
    cap([s * sx * 0.92, shY], [ex, elbowY], [0.044 * H, 0.036 * H]),
    cap([ex, elbowY], [wx, wristY], [0.036 * H, 0.029 * H]),
    ell(wx, wristY + 0.026 * H, 0.024 * H, 0.032 * H),
  ];
}

/**
 * 微小な行動（act）による頭と腕の差。1 振り返る（頭を横へ向ける）・2 スマホを見る（うつむき、肘を張る）・3 髪に触れる（片腕を頭へ）。
 * どれも立ち姿の下半身のまま（立ち止まっているあいだの行動）。左右は描くときの反転で入れ替わる。
 * @param {number} act 0〜3
 * @param {number} H 総身長
 */
function actMods(act, H) {
  return {
    headDx: act === 1 ? -0.022 * H : act === 3 ? -0.006 * H : 0,
    headDy: act === 2 ? 0.032 * H : 0,
    headRx: act === 1 ? 0.064 * H : 0.058 * H,
    headRy: act === 2 ? 0.058 * H : 0.066 * H,
    turn: act === 1 ? 1 : 0, // 顔が見える向き（髪の薄れ）。0〜1
  };
}

/**
 * 行動で形が変わる腕（なければ null）。スマホは両肘を前へ張る（後ろ姿では肘が外へ出て、前腕は胴の陰）。髪に触れるは右腕を頭へ。
 * @param {number} s -1 か 1 @param {{ H: number, sx: number }} m @param {number} shY @param {number} act
 */
function actArm(s, m, shY, act) {
  const { H, sx } = m;
  if (act === 2) {
    const ex = s * (sx + 0.05 * H);
    return [
      cap([s * sx * 0.92, shY], [ex, shY + 0.15 * H], [0.044 * H, 0.036 * H]),
      cap([ex, shY + 0.15 * H], [s * 0.05 * H, shY + 0.2 * H], [0.036 * H, 0.029 * H]),
    ];
  }
  if (act === 3 && s > 0) {
    const ex = sx + 0.075 * H;
    return [
      cap([sx * 0.92, shY], [ex, shY - 0.01 * H], [0.044 * H, 0.036 * H]),
      cap([ex, shY - 0.01 * H], [0.07 * H, shY - 0.1 * H], [0.036 * H, 0.029 * H]),
      ell(0.066 * H, shY - 0.115 * H, 0.024 * H, 0.03 * H),
    ];
  }
  return null;
}

/**
 * 上着の腰から裾まで。長いコートは裾が広がり、短い上着は腰で箱型に止まる。裾は平らな楕円で、丸い棒に見えないようにする。
 * @param {{ H: number, dy: number, g: number, hip: number, sway: number }} m
 * @param {boolean} longCoat
 */
function coatOf(m, longCoat) {
  const { H, dy, g, hip, sway } = m;
  const waist = [sway * 0.3, -0.62 * H + dy];
  if (longCoat) {
    return [
      cap([waist[0], waist[1]], [sway, -0.47 * H + dy], [0.1 * H * g, 0.12 * H * g * hip]),
      ell(sway, -0.4 * H + dy, 0.13 * H * g * hip, 0.034 * H),
    ];
  }
  return [
    cap([waist[0], waist[1]], [sway, -0.52 * H + dy], [0.1 * H * g, 0.112 * H * g * hip]),
    ell(sway, -0.49 * H + dy, 0.115 * H * g * hip, 0.03 * H),
  ];
}

/**
 * 体型クラス・かがみ・大きさから人体（上着とズボンを着た姿）の部品を作る。足元が原点・y は上が負。かがむと腰より上が dy だけ下がる。
 * 型 0 は裾の広がる長いコート（腰が張る）、型 1 は肩の張った短い上着。
 * @param {number} size 体の高さ [px]（PERSON_BODY.height の倍率）
 * @param {number} crouch 0〜1
 * @param {number} cls 体型クラス（0〜5）
 * @param {{ gait?: number | null, act?: number }} [mode] gait：歩きの 1 コマ（足を上げる強さ 0〜1、null か省略は立ち姿）、act：微小な行動（0〜3）
 * @returns {import('./person-sdf.js').Parts}
 */
export function bodyParts(size, crouch, cls, mode = {}) {
  const H = TOTAL * size;
  const w = modsOf(H, mode.gait ?? null);
  const a = actMods(mode.act ?? 0, H);
  const g = GIRTH[Math.floor(cls / 2)];
  const { shoulder, hip } = TYPE[cls % 2];
  const dy = 0.18 * size * crouch + w.bob;
  const sx = 0.115 * H * g ** 0.6 * shoulder;
  const shY = -0.805 * H + dy;
  const hipY = -0.52 * H + dy;
  const longCoat = cls % 2 === 0;
  const { sway } = w;
  const head = {
    cx: -0.8 * sway + a.headDx,
    cy: -0.935 * H + dy + a.headDy,
    rx: a.headRx,
    ry: a.headRy,
    turn: a.turn,
  };
  const trunk = [
    ell(head.cx, head.cy, head.rx, head.ry),
    cap(
      [-0.6 * sway + a.headDx * 0.5, -0.875 * H + dy + a.headDy * 0.6],
      [-0.4 * sway, -0.835 * H + dy],
      [0.036 * H, 0.04 * H],
    ),
    ell(-sx * 0.88, shY + w.shL, 0.043 * H, 0.043 * H),
    ell(sx * 0.88, shY + w.shR, 0.043 * H, 0.043 * H),
    ell(-0.4 * sway, -0.72 * H + dy, sx * 0.98, 0.12 * H),
    ...coatOf({ H, dy, g, hip, sway }, longCoat),
  ];
  const m = { H, g, sx };
  return {
    trunk,
    legs: [...legOf(-1, m, hipY, w), ...legOf(1, m, hipY, w)],
    arms: [-1, 1].flatMap((side) => {
      const y = shY + (side < 0 ? w.shL : w.shR);
      return actArm(side, m, y, mode.act ?? 0) ?? armOf(side, m, y, w);
    }),
    k: { trunk: 0.03 * H, legs: 0.014 * H, arms: 0.008 * H, join: 0.03 * H },
    head,
    hemY: (longCoat ? -0.366 : -0.46) * H + dy,
  };
}
