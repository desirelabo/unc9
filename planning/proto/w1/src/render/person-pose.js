// 人の姿勢（純粋な計算）と、脚の描画。姿勢は body.js の bodyPose を、peopleFps のコマ落としで読むだけ。
// 群衆と犯人は同じ規則で動く（kind は見ない）。かがみの段階ごとに絵を 1 種類ずつ作り置きする。

import { PERSON_BODY } from '../core/constants.js';
import { bodyPose } from '../core/body.js';
import { GRAY } from './floor.js';

/** かがみの段階の数（0〜1 を 5 段階に丸める）。絵の種類（kind）も同じ数だけ作る */
export const CROUCH_STAGES = 5;
/** 傾きの最大角 [度]（lean ±1 のとき）。8〜10° の中央 */
const LEAN_DEG = 9;
/** 呼吸の縦の伸び縮み（±の割合）。横は逆向き */
const BREATH_AMP = 0.025;
/** かがみ切ったときに下がる量（体の高さの割合）。総身長が 15〜20% 下がる */
const CROUCH_DROP = 0.18;
/** 脚の長さ（体の高さの割合）。胴体の下 3 割 */
const LEG_SHARE = 0.3;
/** 度からラジアンへ */
const DEG = Math.PI / 180;

/**
 * コマ落としの時刻。peopleFps > 0 なら 1/fps 秒の区切りに切り捨てる。0 なら t のまま。
 * @param {number} t [s] @param {number} fps
 */
export function frameTime(t, fps) {
  return fps > 0 ? Math.floor(t * fps) / fps : t;
}

/**
 * 0〜1 のかがみを 5 段階（0〜4）に丸める
 * @param {number} crouch
 */
export function stageOf(crouch) {
  return Math.round(Math.min(1, Math.max(0, crouch)) * (CROUCH_STAGES - 1));
}

/**
 * 段階からかがみの量（0〜1）へ戻す
 * @param {number} stage
 */
export const crouchOfStage = (stage) => stage / (CROUCH_STAGES - 1);

/**
 * 段階に対応する絵の種類（sprites の kind）
 * @param {number} stage
 */
export const kindOfStage = (stage) => `person-c${stage}`;

/**
 * 傾き（−1〜1、右が正）を回転角 [rad] にする
 * @param {number} lean
 */
export const leanAngle = (lean) => lean * LEAN_DEG * DEG;

/**
 * 呼吸（−1〜1）を縦横の倍率にする。縦が伸びるとき横は縮む
 * @param {number} breath
 */
export function breathScale(breath) {
  return { sx: 1 - BREATH_AMP * breath, sy: 1 + BREATH_AMP * breath };
}

/**
 * 人の今の姿勢。peopleFps の区切りの時刻で、bodyPose を読む。
 * @param {{ id: number }} p
 * @param {number} seed
 * @param {number} t [s]
 * @param {{ bodyChaos: number, peopleFps: number }} tunables
 * @returns {{ crouch: number, stage: number, angle: number, sx: number, sy: number }}
 */
export function poseOf(p, seed, t, tunables) {
  const b = bodyPose(p, { seed, t: frameTime(t, tunables.peopleFps) }, tunables.bodyChaos);
  return {
    crouch: b.crouch,
    stage: stageOf(b.crouch),
    angle: leanAngle(b.lean),
    ...breathScale(b.breath),
  };
}

/**
 * 一人分の形（すべて足元の原点基準、y は上が負）。脚は腰から足まで 2 区間（太もも・すね）。
 * 膝は crouch に応じて外へ出る（腰の高さが下がり、2 区間の長さを保つ）。足の位置は crouch によらず動かない。
 * @param {number} size 体の高さ [px]（PERSON_BODY.height の倍率で他の寸法を決める）
 * @param {number} crouch 0〜1
 */
export function figureLayout(size, crouch) {
  const k = size / PERSON_BODY.height;
  const hw = PERSON_BODY.halfWidth * k;
  const hr = hw * 0.567;
  const drop = CROUCH_DROP * size * crouch;
  const legLen = LEG_SHARE * size;
  const hipY = -legLen + drop;
  const topY = -size + drop;
  const headY = topY - hr * 0.7;
  const hipX = hw * 0.42;
  const legs = [-1, 1].map((s) => legOf(s, hipX, hipY, legLen));
  return { k, hw, hr, topY, hipY, headY, legs, height: -(headY - hr) };
}

/**
 * 片脚の関節。足は x を変えず、膝は長さ（太もも＝すね）を保つ二等辺三角形の頂点として外へ出る。
 * @param {number} s -1（左）か 1（右）
 * @param {number} x 腰と足の横位置（中心からの距離）
 * @param {number} hipY 腰の y（負）
 * @param {number} len 脚の長さ（太もも＋すね）
 */
function legOf(s, x, hipY, len) {
  const d = -hipY; // 腰から足までの縦の距離（足は y=0）
  const bend = Math.sqrt(Math.max(0, (len / 2) ** 2 - (d / 2) ** 2));
  return {
    hip: { x: s * x, y: hipY },
    knee: { x: s * (x + bend), y: hipY / 2 },
    foot: { x: s * x, y: 0 },
  };
}

/**
 * 先細りの区間（太さ ra から rb へ）を塗る
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @param {{ from: number, to: number }} r 両端の半径（from は a 側、to は b 側）
 */
function taper(ctx, a, b, r) {
  const { from: ra, to: rb } = r;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * ra, a.y + ny * ra);
  ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
  ctx.lineTo(b.x - nx * rb, b.y - ny * rb);
  ctx.lineTo(a.x - nx * ra, a.y - ny * ra);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * 脚（2 本、各 2 区間の先細り）を描く。胴体より先に描き、胴体の下から出るように見せる。
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof figureLayout>} L
 * @param {number} lineWidth
 */
export function paintLegs(ctx, L, lineWidth) {
  ctx.fillStyle = GRAY.crowd;
  ctx.strokeStyle = GRAY.crowdLine;
  ctx.lineWidth = lineWidth;
  const r = L.hw;
  for (const leg of L.legs) {
    taper(ctx, leg.hip, leg.knee, { from: r * 0.2, to: r * 0.16 });
    taper(ctx, leg.knee, leg.foot, { from: r * 0.16, to: r * 0.11 });
  }
}

/** 絵を横に分ける帯の数（上から数える。いちばん下の帯が足元） */
export const JELLY_BANDS = 6;
/** 横ずれの最大（絵の幅に対する比）と、横の伸び縮みの最大（±の比） */
const JELLY_DX = 0.04;
const JELLY_SX = 0.03;
/** 主の波（0.8Hz）と副の波（0.53Hz）。重みは 7:3 */
const JELLY_HZ = Object.freeze({ main: 0.8, sub: 0.53, mainShare: 0.7 });
/** 帯どうしの位相のずれ [rad]（上の帯ほど波が遅れ、体が上下でずれて流れる） */
const BAND_PHASE = 0.9;
/** この高さ [px] より小さい人は帯に分けず 1 回で描く（遠くの小さい人の描画の負担を抑える） */
export const JELLY_MIN_PX = 60;
/** bodyChaos の上限。振幅は bodyChaos / この値（0〜1） */
const JELLY_CHAOS_MAX = 1.5;

/** 人ごとの位相（0〜2π）。id と seed から決まる @param {number} id @param {number} seed */
function jellyPhaseOf(id, seed) {
  const h = Math.sin(id * 12.9898 + seed * 78.233) * 43758.5453;
  return 2 * Math.PI * (h - Math.floor(h));
}

/** 帯 band の波（−1〜1）。主と副を重ね、帯の位置で位相が進む @param {number} phase @param {number} t @param {number} band */
function jellyWave(phase, t, band) {
  const k = phase + BAND_PHASE * band;
  const main = Math.sin(2 * Math.PI * JELLY_HZ.main * t + k);
  const sub = Math.sin(2 * Math.PI * JELLY_HZ.sub * t + k + 1.3);
  return JELLY_HZ.mainShare * main + (1 - JELLY_HZ.mainShare) * sub;
}

/**
 * 絵を横に分けた帯ごとのずれ（純粋関数）。上へ行くほど大きく、足元の帯は横ずれ 0。dx は絵の幅の比（最大 4%）、
 * sx は伸び縮みの比（±3%）。amp（0〜1）に比例。群衆と犯人は同じ規則（id・シード・時刻だけで決まる）。
 * @param {{ id: number }} p @param {number} seed @param {number} t 揺れの時刻 [s] @param {number} amp 振幅（0〜1）
 * @returns {{ dx: number, sx: number }[]}
 */
export function jellyOffsets(p, seed, t, amp) {
  const a = Math.min(1, Math.max(0, amp));
  const phase = jellyPhaseOf(p.id, seed);
  return Array.from({ length: JELLY_BANDS }, (_, band) => {
    const weight = (JELLY_BANDS - 1 - band) / (JELLY_BANDS - 1); // 上ほど 1、足元は 0
    const v = a * weight * jellyWave(phase, t, band);
    // `|| 0` は -0 を 0 にそろえる（足元の帯を符号なしの 0 にする）
    return { dx: JELLY_DX * v || 0, sx: 1 + JELLY_SX * v };
  });
}

/**
 * 人の今の帯ごとのずれ。peopleFps のコマ落としの時刻で、bodyChaos を振幅にする（poseOf と同じ読み方）。
 * @param {{ id: number }} p
 * @param {number} seed
 * @param {number} t [s]
 * @param {{ bodyChaos: number, peopleFps: number }} tunables
 * @returns {{ dx: number, sx: number }[]}
 */
export const bandsOf = (p, seed, t, tunables) =>
  jellyOffsets(p, seed, frameTime(t, tunables.peopleFps), tunables.bodyChaos / JELLY_CHAOS_MAX);
