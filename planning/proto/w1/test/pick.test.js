// 画面の点から指名された人を探す（pickPerson）の約束を確認する
import { describe, expect, it } from 'vitest';
import { project } from '../src/core/perspective.js';
import { pickPerson } from '../src/core/pick.js';

/** 目（z=0）の前に人を並べた最小の状態（当たり判定に必要な項目だけ） */
function stateWith(people) {
  return { player: { x: 0, z: 0, focus: 4, stepped: 0 }, people };
}

/** 人の胴体の中心の画面座標（足元から胴体の高さの半分上） */
function bodyCenter(x, dz) {
  const f = project(x, dz);
  return { sx: f.sx, sy: f.sy - 165 * f.scale };
}

describe('pickPerson（指名の当たり判定）', () => {
  it('人の胴体の中心を押すとその id を返す', () => {
    const state = stateWith([{ id: 3, kind: 'crowd', x: 0, z: 4, speed: 0 }]);
    const { sx, sy } = bodyCenter(0, 4);
    expect(pickPerson(state, sx, sy)).toBe(3);
  });

  it('何もない場所は null', () => {
    const state = stateWith([{ id: 3, kind: 'crowd', x: 0, z: 4, speed: 0 }]);
    expect(pickPerson(state, 10, 10)).toBeNull();
    expect(pickPerson(state, 380, 600)).toBeNull();
  });

  it('重なったら手前の人を返す（並び順に関係なく）', () => {
    // 奥の人（id 2）の胴体の中心は、手前の人（id 1）の胴体の内側にある
    const near = { id: 1, kind: 'crowd', x: 0, z: 3, speed: 0 };
    const far = { id: 2, kind: 'crowd', x: 0, z: 6, speed: 0 };
    const { sx, sy } = bodyCenter(0, 6);
    expect(pickPerson(stateWith([far, near]), sx, sy)).toBe(1);
    expect(pickPerson(stateWith([near, far]), sx, sy)).toBe(1);
  });

  it('手前すぎて描かれない人は当たらない', () => {
    const state = stateWith([{ id: 5, kind: 'crowd', x: 0, z: 0.3, speed: 0 }]);
    expect(pickPerson(state, 195, 600)).toBeNull();
  });

  it('プレイヤーが横にずれても、画面上の人を正しく選べる', () => {
    const state = stateWith([{ id: 7, kind: 'crowd', x: 1.5, z: 4, speed: 0 }]);
    state.player.x = 1;
    const { sx, sy } = bodyCenter(0.5, 4); // 目からの相対位置 1.5 - 1
    expect(pickPerson(state, sx, sy)).toBe(7);
    const shifted = bodyCenter(1.5, 4);
    expect(pickPerson(state, shifted.sx, shifted.sy)).toBeNull();
  });
});
