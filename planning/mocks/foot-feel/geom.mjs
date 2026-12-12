// 足の判定と靴の絵の幾何を数値で出す（検討用。ゲームのコードは import して読むだけ）。
import { FOOT, SCREEN, CAMERA } from '/home/user/unc9/planning/proto/w1/src/core/constants.js';
import { project, depthAtScreenY } from '/home/user/unc9/planning/proto/w1/src/core/perspective.js';
import { footSpot, shoePoses } from '/home/user/unc9/planning/proto/w1/src/render/toes.js';
import { stepZoneGeometry } from '/home/user/unc9/planning/proto/w1/src/render/step-zone.js';

const out = {};
const spot = footSpot({ footOffset: 0 });
out.foot = spot;
const zone = stepZoneGeometry({ footOffset: 0 });
out.drawnZone = zone;
// 判定の円（半径 0.25m、中心 dz=1.25）を地面に投影したときの画面上の範囲
const R = 0.25;
const near = project(0, FOOT.ahead - R), far = project(0, FOOT.ahead + R);
out.trueGroundCircle = { farSy: far.sy, nearSy: near.sy, halfHeightFar: spot.y - far.sy, halfHeightNear: near.sy - spot.y, halfWidthAtCenter: (R * CAMERA.lateralScale) / FOOT.ahead };
// 足の点の x 方向の判定幅（画面 px）
out.judgeWidthPx = 2 * out.trueGroundCircle.halfWidthAtCenter;
// 靴の絵
const poses = shoePoses({ footOffset: 0, z: 0 });
out.shoes = poses;
// 靴の実寸 0.27m（長さ）・約 0.10m（幅）を、同じ床の投影で見た場合の画面上の長さ
const footCenter = FOOT.ahead;
const toe = footCenter + 0.135, heel = footCenter - 0.135;
out.realShoeLengthPx = { toeSy: project(0, toe).sy, heelSy: project(0, heel).sy, len: project(0, heel).sy - project(0, toe).sy };
out.realShoeWidthPx = (0.10 * CAMERA.lateralScale) / footCenter;
out.realFootCenterSpacingPx = (0.20 * CAMERA.lateralScale) / footCenter;
// 参考：0.25m の円に入る 2 つの横位置（物がこの x で本当に踏まれるか）
out.depthCheck = { dz1_0: depthAtScreenY(633), dz1_5: depthAtScreenY(484) };
// 実効の目の高さ（横の縮尺 95px/m と、床の縦の係数 floorScale から、直交する透視の式 y = horizon + f*h/dz を仮定）
out.impliedEyeHeight = CAMERA.floorScale / CAMERA.lateralScale;
// 1 m/s で近づくときの判定開始から足の点・靴のつま先までの時間
out.timing = { entrySy: far.sy, entryToCenterS: R / 1.0, exitToCenterS: R / 1.0, entryDzM: FOOT.ahead + R };
console.log(JSON.stringify(out, null, 2));
