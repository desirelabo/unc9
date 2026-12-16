// 開始時の配置の補正（純粋関数）：犯人より奥にいる群衆の人数を 0〜全員で一様にばらす。
// 以前は、犯人が常に最奥で（開始から約 30 秒）「いちばん奥の 1 人が犯人」という手がかりになっていた（SA-17・SA-21）。
import { createRng } from './rand.js';

/** 犯人より奥へ置く人の、犯人からの距離の最小と幅 [m] */
export const FAR_MIN = 1.5;
const FAR_SPAN = 8;
/** 奥へ置く人の速さ [m/s]（犯人より前へ出続けすぎず、後半に犯人が追いつける範囲） */
const FAR_SPEED_MIN = 1.1;
const FAR_SPEED_SPAN = 0.4;
/** 乱数が群衆や犯人の配置と混ざらないための種のずらし */
const SEED_MIX = 0x5a5a1234;

/**
 * 群衆のうち id の小さい k 人（k は 0〜人数で一様）を、犯人より奥へ置く。犯人は変えない。
 * @param {import('./types.js').WorldState} state
 * @returns {import('./types.js').WorldState}
 */
export function placeBeyondCulprit(state) {
  const culprit = state.people.find((p) => p.kind === 'culprit');
  if (!culprit) return state;
  const rnd = createRng(state.seed ^ SEED_MIX);
  const crowd = state.people.filter((p) => p.kind !== 'culprit');
  const far = Math.floor(rnd() * (crowd.length + 1));
  const moved = new Map(
    crowd
      .slice(0, far)
      .map((p) => [
        p.id,
        { ...p, z: culprit.z + FAR_MIN + rnd() * FAR_SPAN, speed: FAR_SPEED_MIN + rnd() * FAR_SPEED_SPAN },
      ]),
  );
  return { ...state, people: state.people.map((p) => moved.get(p.id) ?? p) };
}
