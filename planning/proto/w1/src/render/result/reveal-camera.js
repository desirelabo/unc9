// 種明かしの画面の見せ方（純粋関数）：時間割、人の頭の実際の画面位置、拡大と平行移動（ズーム）。描画はしない。
// 顔は人の頭の位置・大きさに重ねる。頭は people.js の描き方（足元・型ごとの頭の高さ・かがみ・傾き・大きさ倍率・帯のずれ）をそのまま写す。
import { PERSON_BODY, SCREEN } from '../../core/constants.js';
import { lineOfSight } from '../../core/sight.js';
import { projectOnCourse } from '../people/people.js';
import { lookOf, sizeScaleOf } from '../people/person-variant.js';
import { rigOf } from '../people/person-ink.js';
import { JELLY_MIN_PX, bandsOf, crouchOfStage, poseOf } from '../people/person-pose.js';

/** 時間割 [s]。避ける → 指名した人（ズームしながら確定）→ 視点が犯人へ → 顔を見比べる間（顔が出来上がってから end まで 2.5 秒）→ 結果カード。以前（end 3.35）は顔が出来上がるとすぐカードが出て、照合する間がなかった */
export const T = Object.freeze({
  part: [0, 1.1],
  pickZoom: [1.1, 2.2],
  pickFace: [1.2, 2.9],
  shift: [2.9, 4.0],
  culpritFace: [3.2, 4.9],
  hitZoom: [1.1, 3.9],
  hitFace: [2.2, 4.9],
  end: 7.4,
  endReduced: 1.5,
});
/** 型ごとの頭の中心の高さ（体の高さの割合）と半径（person-looks*.js の paintHead と同じ値） */
const HEAD = Object.freeze([
  [0.91, 0.085],
  [0.9, 0.085],
  [0.9, 0.088],
  [0.9, 0.085],
  [0.9, 0.08],
]);
/** ズームしたとき、頭の半径がこの px 前後になるまで寄る（拡大率は下限〜上限の間）。頭を置く画面の点 */
const DIP = 3; // 視点が移る間の引き具合（大きいほど引く）
const ZOOM = Object.freeze({ headPx: 62, min: 1.4, max: 20, center: [SCREEN.width / 2, 340] });

/** @param {number} t @param {readonly number[]} range 区間 [始め, 終わり] @returns {number} 0〜1 */
export const seg = (t, [a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** @param {number} u */
export const easeOut = (u) => 1 - (1 - u) ** 3;
/** @param {number} u */
const easeIO = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
/** @param {number} a @param {number} b @param {number} u */
const lerp = (a, b, u) => a + (b - a) * u;

/**
 * 人の頭の画面位置（足元・かがみ・傾き・呼吸・大きさ倍率・帯のずれ込みで、描かれる頭の円の中心と半径）。写せない（手前すぎる）人は null
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'bodyChaos' | 'peopleFps'>} tunables
 * @param {number} id
 * @returns {{ x: number, y: number, r: number } | null}
 */
export function headOf(state, tunables, id) {
  const p = [...state.people, ...(state.crossers ?? [])].find((q) => q.id === id);
  const at = p && projectOnCourse(state, p.z, p.x);
  if (!p || !at) return null;
  const pose = poseOf(p, state.seed, state.time, tunables);
  const size = PERSON_BODY.height * at.s.scale;
  const [f, rf] = HEAD[lookOf(state.seed, id)];
  const ly = rigOf(size, crouchOfStage(pose.stage)).y(f);
  const zoom = sizeScaleOf(state.seed, id);
  const [u, d] = [1.08 * size + 2, 15 * (size / PERSON_BODY.height) + 2];
  const bands = size < JELLY_MIN_PX ? [{ dx: 0, sx: 1 }] : bandsOf(p, state.seed, state.time, tunables);
  const band =
    bands[Math.min(bands.length - 1, Math.max(0, Math.floor(((ly + u) / (u + d)) * bands.length)))];
  const [lx, sx, sy] = [band.dx * (0.52 * size + 4), pose.sx * zoom, pose.sy * zoom];
  const [c, s] = [Math.cos(pose.angle), Math.sin(pose.angle)];
  const [px, py] = [lx * sx, ly * sy];
  return {
    x: at.s.sx + px * c - py * s,
    y: at.s.sy + px * s + py * c,
    r: rf * size * zoom * ((pose.sx + pose.sy) / 2),
  };
}

/** 頭が画面に写っているとみなす範囲（左右・上・操作域の上）と、写っていない人の顔を置く位置・大きさ（画面の中ほどに寄せて見せる） */
const SEEN = Object.freeze({ left: 12, right: SCREEN.width - 12, top: 60, bottom: 620 });
const PINNED = Object.freeze({ x: SCREEN.width / 2, y: 340, r: 48 });

/**
 * 種明かしで顔を重ねる頭。画面に写っていて壁に隠れていなければその人の頭。そうでなければ（曲がり角の向こうなど）画面の中ほどの仮の位置（pinned）
 * @param {Readonly<import('../../core/types.js').WorldState>} state
 * @param {Pick<import('../../core/types.js').Tunables, 'bodyChaos' | 'peopleFps'>} tunables
 * @param {number} id
 * @returns {{ x: number, y: number, r: number, pinned: boolean }}
 */
export function revealHead(state, tunables, id) {
  const h = headOf(state, tunables, id);
  const p = state.people.find((q) => q.id === id);
  const eye = { s: state.player.z, x: state.player.x };
  const seen =
    h &&
    p &&
    h.x > SEEN.left &&
    h.x < SEEN.right &&
    h.y > SEEN.top &&
    h.y < SEEN.bottom &&
    lineOfSight(state.course, eye, p.z, p.x);
  return seen ? { ...h, pinned: false } : { ...PINNED, pinned: true };
}

/** 画面の拡大・平行移動：画面の点 p は (k·p.x + tx, k·p.y + ty) に写る @typedef {{ k: number, tx: number, ty: number }} View */
/** @type {View} */
export const IDENTITY = Object.freeze({ k: 1, tx: 0, ty: 0 });

/**
 * 頭 h を中心の点へ寄せ、a（0〜1）の割合だけ拡大した見え方。見える範囲が元の画面の外へ出ないよう平行移動を抑える
 * @param {{ x: number, y: number, r: number }} h @param {number} a
 * @returns {View}
 */
export function focusView(h, a) {
  const kFull = Math.min(ZOOM.max, Math.max(ZOOM.min, ZOOM.headPx / Math.max(h.r, 1e-6)));
  const k = lerp(1, kFull, a);
  const [cx, cy] = [lerp(h.x, ZOOM.center[0], a), lerp(h.y, ZOOM.center[1], a)];
  return { k, ...clampView(cx - k * h.x, cy - k * h.y, k) };
}

/** 見える範囲が元の画面の外へ出ないよう、平行移動を抑える @param {number} tx @param {number} ty @param {number} k */
const clampView = (tx, ty, k) => ({
  tx: Math.min(0, Math.max(SCREEN.width * (1 - k), tx)),
  ty: Math.min(0, Math.max(SCREEN.height * (1 - k), ty)),
});

/** 視点の移り：頭 a から頭 b へ、画面の中心に据えたまま。間は引いて（拡大を落として）周りの人波も見せる @param {{ x: number, y: number, r: number }} a @param {{ x: number, y: number, r: number }} b @param {number} u 0〜1 @returns {View} */
function sweep(a, b, u) {
  const [va, vb] = [focusView(a, 1), focusView(b, 1)];
  const k = Math.max(
    1,
    Math.exp(lerp(Math.log(va.k), Math.log(vb.k), u)) / (1 + DIP * Math.sin(Math.PI * u)),
  );
  const [hx, hy] = [lerp(a.x, b.x, u), lerp(a.y, b.y, u)];
  return { k, ...clampView(ZOOM.center[0] - k * hx, ZOOM.center[1] - k * hy, k) };
}

/**
 * 時刻 t の見え方。ハズレ（pick と culprit の頭）：指名した人へ寄る → 犯人へ移る。当たり・指名なし（pick が null）：犯人へ寄る。
 * @param {number} t [s]
 * @param {{ x: number, y: number, r: number } | null} pick
 * @param {{ x: number, y: number, r: number } | null} culprit
 * @returns {View}
 */
export function viewAt(t, pick, culprit) {
  if (!pick) return culprit ? focusView(culprit, easeOut(seg(t, T.hitZoom))) : IDENTITY;
  const first = focusView(pick, easeOut(seg(t, T.pickZoom)));
  if (!culprit) return first;
  const u = seg(t, T.shift);
  return u <= 0 ? first : sweep(pick, culprit, easeIO(u));
}
