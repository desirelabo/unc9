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
 * 脚 1 本（ズボンの腿・すね、靴）。靴は動かず、膝は外へ出る（かがみの量に応じて。広がりすぎないよう 0.3 倍）。
 * @param {number} s -1（左）か 1（右） @param {number} H 総身長 @param {number} hipY 股関節の y @param {number} g 太さの倍率
 */
function legOf(s, H, hipY, g) {
  const relax = s < 0 ? 0.014 * H : 0; // 左脚は力を抜いて少し外へ（重心は右脚）
  const hx = s * 0.07 * H * g ** 0.8 + (s < 0 ? -relax * 0.4 : 0);
  const ankleY = -0.05 * H;
  const d = ankleY - hipY;
  const bend = 0.3 * Math.sqrt(Math.max(0, (0.2375 * H) ** 2 - (d / 2) ** 2));
  const knee = [hx + s * bend - relax, (hipY + ankleY) / 2];
  const rt = 0.062 * H * Math.sqrt(g);
  return [
    cap([hx, hipY], [knee[0], knee[1]], [rt, 0.05 * H]),
    cap([knee[0], knee[1]], [hx - relax, ankleY], [0.05 * H, 0.042 * H]),
    ell(hx - relax, -0.022 * H, 0.052 * H * Math.sqrt(g), 0.026 * H),
  ];
}

/**
 * 腕 1 本（袖の上腕・前腕、手）。肩から下へ垂らし、肘をわずかに外へ置いて胴との間に細い隙間を残す。
 * @param {number} s -1 か 1 @param {number} H @param {number} sx 肩の半幅 @param {number} shY 肩の y
 */
function armOf(s, H, sx, shY) {
  const ex = s * (sx + 0.03 * H);
  const wx = s * (sx + (s > 0 ? 0.04 : 0.024) * H);
  const elbowY = shY + 0.18 * H;
  const wristY = elbowY + 0.17 * H;
  return [
    cap([s * sx * 0.92, shY], [ex, elbowY], [0.044 * H, 0.036 * H]),
    cap([ex, elbowY], [wx, wristY], [0.036 * H, 0.029 * H]),
    ell(wx, wristY + 0.026 * H, 0.024 * H, 0.032 * H),
  ];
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
 * @returns {import('./person-sdf.js').Parts}
 */
export function bodyParts(size, crouch, cls) {
  const H = TOTAL * size;
  const g = GIRTH[Math.floor(cls / 2)];
  const { shoulder, hip } = TYPE[cls % 2];
  const dy = 0.18 * size * crouch;
  const sx = 0.115 * H * g ** 0.6 * shoulder;
  const shY = -0.805 * H + dy;
  const hipY = -0.52 * H + dy;
  const longCoat = cls % 2 === 0;
  const sway = 0.012 * H; // 重心を右脚に乗せた体の揺れ（骨盤は右、頭と胸は左へ）
  const head = { cx: -0.8 * sway, cy: -0.935 * H + dy, rx: 0.058 * H, ry: 0.066 * H };
  const trunk = [
    ell(head.cx, head.cy, head.rx, head.ry),
    cap([-0.6 * sway, -0.875 * H + dy], [-0.4 * sway, -0.835 * H + dy], [0.036 * H, 0.04 * H]),
    ell(-sx * 0.88, shY + 0.02 * H, 0.043 * H, 0.043 * H),
    ell(sx * 0.88, shY + 0.006 * H, 0.043 * H, 0.043 * H),
    ell(-0.4 * sway, -0.72 * H + dy, sx * 0.98, 0.12 * H),
    ...coatOf({ H, dy, g, hip, sway }, longCoat),
  ];
  return {
    trunk,
    legs: [...legOf(-1, H, hipY, g), ...legOf(1, H, hipY, g)],
    arms: [...armOf(-1, H, sx, shY + 0.02 * H), ...armOf(1, H, sx, shY + 0.006 * H)],
    k: { trunk: 0.03 * H, legs: 0.014 * H, arms: 0.008 * H, join: 0.03 * H },
    head,
    hemY: (longCoat ? -0.366 : -0.46) * H + dy,
  };
}
