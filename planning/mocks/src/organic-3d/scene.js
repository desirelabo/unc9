// 方式 B：three.js で楕円体・カプセルの人、曲面の靴、自作シェーダ（半ランバート・縁の光・霞）、BokehPass の被写界深度。
// 場面の数値は ../organic-scene.json（A と共有）。render.mjs から window.renderShot(variant, mode) を呼ぶ。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PALETTES = {
  mono: {
    ceil: [120, 120, 122], wall: [150, 150, 152], floor: [168, 168, 168], fog: [206, 206, 208],
    lamp: [1.0, 1.0, 1.0], lampGlow: 1.0,
    coats: [[70, 70, 72], [92, 92, 94], [58, 58, 60], [110, 110, 112]],
    focusCoat: [70, 70, 72], hair: [30, 30, 32], skin: [150, 150, 150],
    rim: [250, 250, 252], shoe: [128, 128, 130], sole: [44, 44, 46],
    real: [236, 236, 236], mimic: [170, 170, 170], haze: 0.6, colorFocus: false, bloom: 0,
  },
  color: {
    ceil: [70, 76, 84], wall: [96, 104, 112], floor: [120, 124, 126], fog: [150, 158, 166],
    lamp: [1.0, 0.86, 0.66], lampGlow: 1.5,
    coats: [[84, 96, 112], [98, 92, 86], [76, 88, 84], [104, 100, 112]],
    focusCoat: [206, 92, 62], hair: [28, 26, 28], skin: [176, 150, 130],
    rim: [255, 236, 205], shoe: [78, 74, 72], sole: [30, 28, 28],
    real: [214, 196, 150], mimic: [150, 152, 154], haze: 0.7, colorFocus: true, bloom: 0.14,
  },
};

const q = new URLSearchParams(location.search);
const VARIANT = q.get('variant') ?? 'mono';
const MODE = q.get('mode') ?? 'scene';
const pal = PALETTES[VARIANT];

const sc = await (await fetch('/shared/organic-scene.json')).json();

const W = sc.W;
const H = sc.H;
const CAM_Y = sc.camH;

// ---- 色・ベクトル ----
const v01 = (c) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);
const mixArr = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mulArr = (a, k) => a.map((v) => v * k);

// ---- 面のシェーダ（半ランバート・縁の光・霞。線形の値をそのまま出す） ----
const shared = {
  uLight: { value: new THREE.Vector3(-0.45, 0.8, 0.45).normalize() },
  uRimDir: { value: new THREE.Vector3(-0.5, 0.6, 0.3).normalize() },
  uCam: { value: new THREE.Vector3(0, CAM_Y, 0) },
  uFog: { value: new THREE.Vector3(...pal.fog.map((v) => v / 255)) },
  uFogK: { value: 0.07 },
  uHaze: { value: pal.haze },
};
const blank = new THREE.Texture();
blank.image = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 4, 4);
  return c;
})();
blank.needsUpdate = true;

const VS = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vD;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    vec4 mv = viewMatrix * wp;
    vD = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const FS = /* glsl */ `
  uniform vec3 uColor; uniform sampler2D uMap; uniform vec3 uLight; uniform vec3 uRimDir;
  uniform vec3 uRim; uniform float uRimK; uniform float uAmb; uniform vec3 uFog;
  uniform float uFogK; uniform float uHaze; uniform vec3 uCam;
  varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vD;
  void main() {
    vec3 N = normalize(vN);
    float w = dot(N, normalize(uLight)) * 0.5 + 0.5;      // 半ランバート（影の境を柔らかく）
    float diff = w * w;
    vec3 V = normalize(uCam - vW);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5); // 縁ほど強い
    float side = clamp(dot(N, normalize(uRimDir)), 0.0, 1.0); // 光の当たる側の縁だけ
    vec3 base = uColor * texture2D(uMap, vUv).rgb;
    vec3 col = base * (uAmb + (1.0 - uAmb) * diff);
    col += uRim * fres * side * uRimK;
    float f = (1.0 - exp(-uFogK * vD)) * uHaze;          // 空気遠近
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }`;

function surface(color, { map = blank, rimK = 0.55, amb = 0.42, fogOn = true } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    uniforms: {
      uColor: { value: new THREE.Vector3(...color.map((v) => v / 255)) },
      uMap: { value: map },
      uLight: shared.uLight,
      uRimDir: shared.uRimDir,
      uRim: { value: new THREE.Vector3(...pal.rim.map((v) => v / 255)) },
      uRimK: { value: rimK },
      uAmb: { value: amb },
      uFog: shared.uFog,
      uFogK: shared.uFogK,
      uHaze: { value: fogOn ? shared.uHaze.value : 0 },
      uCam: shared.uCam,
    },
  });
}

// ---- 床・壁のタイル目地の模様 ----
function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---- 接地の暗がり（AO の面）と照明の映り込み ----
function blobTexture(alphaCenter, rgb = [0, 0, 0]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb.join(',')},${alphaCenter})`);
  gr.addColorStop(1, `rgba(${rgb.join(',')},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const aoTex = blobTexture(0.75);
const poolTex = blobTexture(0.5, pal.lamp.map((v) => Math.round(v * 255)));

function floorBlob(w, d, x, z, tex, opts = {}) {
  const m = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    color: opts.color ?? 0xffffff,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, opts.y ?? 0.003, z);
  mesh.renderOrder = 1;
  return mesh;
}

// ---- 人の骨格（骨格の値は 2D と同じ式） ----
function ik(hip, tgt, L1, L2, side) {
  const dx = tgt[0] - hip[0];
  const dy = tgt[1] - hip[1];
  const d = Math.min(Math.max(Math.hypot(dx, dy), 0.05), L1 + L2 - 0.001);
  const base = Math.atan2(dy, dx);
  const a = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  return [hip[0] + L1 * Math.cos(base + side * a), hip[1] + L1 * Math.sin(base + side * a)];
}
function skeleton(p) {
  const k = p.h / 1.72;
  const ph = p.gait;
  const sw = Math.sin(ph);
  const sw2 = Math.sin(ph + Math.PI);
  const lift = (s) => 0.04 * Math.max(0, s);
  const hipL = [-0.085 * k, 0.9 * k];
  const hipR = [0.085 * k, 0.9 * k];
  const ankL = [-0.09 * k + 0.02 * sw, 0.06 + lift(sw)];
  const ankR = [0.09 * k + 0.02 * sw2, 0.06 + lift(sw2)];
  const kneeL = ik(hipL, ankL, 0.44 * k, 0.42 * k, -1);
  const kneeR = ik(hipR, ankR, 0.44 * k, 0.42 * k, -1);
  const shL = [-0.19 * k, 1.36 * k];
  const shR = [0.19 * k, 1.36 * k];
  const aL = 0.22 * sw2;
  const aR = 0.22 * sw;
  const elL = [shL[0] - 0.02 + 0.27 * k * Math.sin(-0.14 + aL), shL[1] - 0.27 * k * Math.cos(-0.14 + aL)];
  const elR = [shR[0] + 0.02 + 0.27 * k * Math.sin(0.14 + aR), shR[1] - 0.27 * k * Math.cos(0.14 + aR)];
  const wrL = [elL[0] + 0.22 * k * Math.sin(aL * 0.5 - 0.05), elL[1] - 0.22 * k * Math.cos(aL * 0.5 - 0.05)];
  const wrR = [elR[0] + 0.22 * k * Math.sin(aR * 0.5 + 0.05), elR[1] - 0.22 * k * Math.cos(aR * 0.5 + 0.05)];
  return { k, hipL, hipR, ankL, ankR, kneeL, kneeR, shL, shR, elL, elR, wrL, wrR };
}

/** 2 点を結ぶ、両端の半径が違う管（円柱＋両端の球で継ぎ目を消す） */
function limb(g, a, b, ra, rb, mat) {
  const A = new THREE.Vector3(a[0], a[1], 0);
  const B = new THREE.Vector3(b[0], b[1], 0);
  const d = new THREE.Vector3().subVectors(B, A);
  const len = d.length();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, 16, 1), mat);
  cyl.position.copy(A).add(B).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.add(cyl);
  const sa = new THREE.Mesh(new THREE.SphereGeometry(ra, 16, 12), mat);
  sa.position.copy(A);
  const sb = new THREE.Mesh(new THREE.SphereGeometry(rb, 16, 12), mat);
  sb.position.copy(B);
  g.add(sa, sb);
}

/** 楕円体（球を伸縮） */
function ell(g, c, r, mat, rot = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
  m.position.set(c[0], c[1], c[2] ?? 0);
  m.scale.set(r[0], r[1], r[2]);
  m.rotation.x = rot;
  g.add(m);
  return m;
}

function buildPerson(p, isFocus) {
  const s = skeleton(p);
  const k = s.k;
  const grp = new THREE.Group();
  grp.position.set(p.x, 0, -p.z);
  // 色（群衆と犯人は同じ作り。色だけ、主役の服が彩度を持つ）
  let coat = pal.coats[(parseInt(p.id.slice(1), 10) - 1) % pal.coats.length];
  if (isFocus && pal.colorFocus) coat = pal.focusCoat;
  if (isFocus && !pal.colorFocus) coat = pal.coats[0];
  if (!isFocus && pal.colorFocus) coat = mixArr(coat, [120, 120, 124], 0.35);
  const cloth = p.coat ? coat : mixArr(coat, [120, 120, 124], 0.25);
  const mBody = surface(cloth);
  const mTrouser = surface(mulArr(cloth, 0.62));
  const mSkin = surface(pal.skin);
  const mHair = surface(pal.hair, { rimK: 0.3 });
  const mShoe = surface(pal.shoe);
  const mSole = surface(pal.sole, { rimK: 0.2 });
  // 胴：回転体（高さごとの半径を決め、奥行きを 0.62 に潰す）。肩・胸・腰のくびれを一枚の面で作る
  const torsoPts = [[0.001, 0.80], [0.13, 0.82], [0.165, 0.9], [0.15, 0.99], [0.14, 1.05], [0.165, 1.15], [0.19, 1.27], [0.18, 1.36], [0.12, 1.44], [0.06, 1.48], [0.001, 1.49]];
  const coatPts = [[0.001, 0.46], [0.19, 0.47], [0.215, 0.6], [0.2, 0.8], [0.19, 0.98], [0.19, 1.15], [0.2, 1.27], [0.18, 1.36], [0.12, 1.44], [0.06, 1.48], [0.001, 1.49]];
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * k, y * k)), 28);
  const body = new THREE.Mesh(lathe(p.coat ? coatPts : torsoPts), mBody);
  body.scale.set(1, 1, 0.62);
  grp.add(body);
  // 首・頭・髪（上半分の球）
  limb(grp, [0, 1.46 * k], [0, 1.57 * k], 0.05 * k, 0.045 * k, mSkin);
  ell(grp, [0, 1.63 * k, 0], [0.088 * k, 0.112 * k, 0.095 * k], mSkin);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), mHair);
  hair.position.set(0, 1.62 * k, -0.006);
  hair.scale.set(0.095 * k, 0.115 * k, 0.102 * k);
  hair.rotation.x = -0.25;
  grp.add(hair);
  // 腕（肩→肘→手首、手首に小さな球）
  limb(grp, s.shL, s.elL, 0.058 * k, 0.046 * k, mBody);
  limb(grp, s.elL, s.wrL, 0.046 * k, 0.036 * k, mBody);
  limb(grp, s.shR, s.elR, 0.058 * k, 0.046 * k, mBody);
  limb(grp, s.elR, s.wrR, 0.046 * k, 0.036 * k, mBody);
  // 脚（コートが長いとき裾の下だけ見える）
  limb(grp, s.hipL, s.kneeL, 0.075 * k, 0.055 * k, mTrouser);
  limb(grp, s.kneeL, s.ankL, 0.055 * k, 0.04 * k, mTrouser);
  limb(grp, s.hipR, s.kneeR, 0.075 * k, 0.055 * k, mTrouser);
  limb(grp, s.kneeR, s.ankR, 0.055 * k, 0.04 * k, mTrouser);
  ell(grp, [s.ankL[0] + 0.012 * k, 0.03 * k, 0.03 * k], [0.058 * k, 0.03 * k, 0.09 * k], mShoe);
  ell(grp, [s.ankR[0] + 0.012 * k, 0.03 * k, 0.03 * k], [0.058 * k, 0.03 * k, 0.09 * k], mShoe);
  return grp;
}

// 靴：上から見た輪郭を押し出し、縁を丸める（ExtrudeGeometry の面取り）
function shoeOutline() {
  const pts = [
    [-0.04, 0.0], [0.04, 0.0], [0.05, 0.05], [0.06, 0.12], [0.066, 0.18], [0.064, 0.23],
    [0.05, 0.27], [0.02, 0.285], [-0.02, 0.285], [-0.05, 0.27], [-0.064, 0.23], [-0.066, 0.18],
    [-0.06, 0.12], [-0.05, 0.05],
  ];
  return pts;
}
function smoothShape(pts, scale = 1, ox = 0, oy = 0) {
  const P = pts.map(([x, y]) => new THREE.Vector2(x * scale + ox, y * scale + oy));
  const n = P.length;
  const mid = (a, b) => new THREE.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2);
  const sh = new THREE.Shape();
  const m0 = mid(P[n - 1], P[0]);
  sh.moveTo(m0.x, m0.y);
  for (let i = 0; i < n; i++) {
    const m = mid(P[i], P[(i + 1) % n]);
    sh.quadraticCurveTo(P[i].x, P[i].y, m.x, m.y);
  }
  return sh;
}
function buildShoe(sh, overlay) {
  const grp = new THREE.Group();
  const top = surface(pal.shoe, { rimK: 0.8, amb: 0.4 });
  const sole = surface(pal.sole, { rimK: 0.25, amb: 0.35 });
  // 靴底（外側へ少し広い薄い板）
  const soleGeo = new THREE.ExtrudeGeometry(smoothShape(shoeOutline(), 1.0), { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 });
  soleGeo.rotateX(-Math.PI / 2);
  const solM = new THREE.Mesh(soleGeo, sole);
  solM.scale.set(1.02, 1, 1.02);
  grp.add(solM);
  // 甲（丸く膨らんだ上部）
  const upGeo = new THREE.ExtrudeGeometry(smoothShape(shoeOutline(), 0.88, 0, 0.02), { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 10 });
  upGeo.rotateX(-Math.PI / 2);
  const upM = new THREE.Mesh(upGeo, top);
  upM.position.y = 0.024;
  grp.add(upM);
  // 足首の開口（かかと側の暗い楕円）
  const open = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(...pal.sole.map((v) => v / 255)) }));
  open.scale.set(0.034, 0.006, 0.03);
  open.position.set(0, 0.07, -0.05);
  grp.add(open);
  grp.position.set(sh.x, 0, -sh.z);
  overlay.add(grp);
  return grp;
}

function buildItem(it, overlay, scene) {
  const grp = new THREE.Group();
  grp.position.set(it.x, 0, -it.z);
  if (it.kind === 'real') {
    const geo = new RoundedBoxGeometry(0.14, 0.014, 0.09, 3, 0.006);
    const m = new THREE.Mesh(geo, surface(pal.real, { rimK: 1.1, amb: 0.5 }));
    m.position.y = 0.012;
    grp.add(m);
    const sh = floorBlob(0.26, 0.2, 0.01, 0.0, aoTex);
    sh.position.set(0.012, 0.002, 0);
    grp.add(sh);
  } else {
    // 擬態物：床と同じ明るさの平らな面。影も縁の光も無い
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color(...pal.mimic.map((v) => v / 255)), transparent: true, opacity: 0.8 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    grp.add(m);
  }
  overlay.add(grp);
  return grp;
}

// ---- 組み立て ----
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(W, H);
renderer.setClearColor(new THREE.Color(...pal.fog.map((v) => v / 255)));
renderer.toneMapping = THREE.NoToneMapping;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(98, W / H, 0.05, 60);
const scene = new THREE.Scene();
const overlay = new THREE.Scene();

// 近景モードは少し寄る（人と靴を大きく比べるため）
// 近景：人（焦点の人＋少し奥の人）と、靴だけ。画角を絞って寄る（A の近景と同じ見せ方の比較用）
const closeupPerson = MODE === 'closeup-person';
const closeupShoes = MODE === 'closeup-shoes';
const closeup = closeupPerson || closeupShoes;
if (closeupPerson) {
  camera.fov = 30;
  camera.position.set(0, CAM_Y, 0);
  camera.lookAt(0, 1.0, -4.6);
} else if (closeupShoes) {
  camera.fov = 16;
  camera.position.set(0, CAM_Y, 0);
  camera.lookAt(0, 0, -1.5);
} else {
  camera.position.set(0, CAM_Y, 0);
  camera.lookAt(0, CAM_Y, -1);
}
camera.updateProjectionMatrix();
shared.uCam.value.copy(camera.position);

// 床・天井・壁
const far = sc.farZ;
const WX = sc.wallX;
const CEIL = sc.ceil;
const tiles = tileTexture();
const floorMat = surface(pal.floor, { map: tiles, rimK: 0.0 });
tiles.repeat.set((2 * WX) / 0.6, far / 0.6);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * WX, far + 1), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, -far / 2 + 0.5);
scene.add(floor);
const ceilMat = surface(pal.ceil, { rimK: 0.0 });
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * WX, far + 1), ceilMat);
ceil.rotation.x = Math.PI / 2;
ceil.position.set(0, CEIL, -far / 2 + 0.5);
scene.add(ceil);
const wallMat = surface(pal.wall, { rimK: 0.0 });
const plinthMat = surface(mulArr(pal.wall, 0.84), { rimK: 0.0 });
for (const side of [-1, 1]) {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(far + 1, CEIL), wallMat);
  wall.rotation.y = -side * Math.PI / 2;
  wall.position.set(side * WX, CEIL / 2, -far / 2 + 0.5);
  scene.add(wall);
  const plinth = new THREE.Mesh(new THREE.PlaneGeometry(far + 1, 0.9), plinthMat);
  plinth.rotation.y = -side * Math.PI / 2;
  plinth.position.set(side * (WX - 0.002), 0.45, -far / 2 + 0.5);
  scene.add(plinth);
}
// 突き当たりの壁（霞の奥）
const endWall = new THREE.Mesh(new THREE.PlaneGeometry(2 * WX, CEIL), wallMat);
endWall.position.set(0, CEIL / 2, -far);
scene.add(endWall);

// 天井照明（発光の板）と床の映り込み
for (const lz of sc.lamps) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...pal.lamp.map((v) => v * (pal.lampGlow > 1 ? pal.lampGlow : 1))), toneMapped: false });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.9), m);
  lamp.position.set(0, CEIL - 0.02, -lz);
  scene.add(lamp);
  scene.add(floorBlob(2.2, 1.0, 0, -lz, poolTex, { additive: true, color: new THREE.Color(...pal.lamp.map((v) => v * 0.1)) }));
}

// 人（奥から。焦点の人は sc.focusZ の距離に立つ）
const crowd = closeupPerson
  ? [{ ...sc.people.find((p) => p.focus), x: -0.2 }, { ...sc.people.find((p) => p.id === 'p4'), x: 0.5, z: 6.0 }]
  : closeupShoes ? [] : sc.people;
for (const p of crowd) {
  const grp = buildPerson(p, !!p.focus);
  scene.add(grp);
  // 接地の暗がり（足元の AO）
  scene.add(floorBlob(0.5 * (p.h / 1.72), 0.26, p.x, -p.z, aoTex));
}

// 自分の靴・床の物は overlay（被写界深度の対象外。足元は必ず読めるように）
for (const sh of sc.shoes) {
  buildShoe(sh, overlay);
  overlay.add(floorBlob(0.32, 0.2, sh.x, -sh.z - 0.1, aoTex));
}
for (const it of sc.items) buildItem(it, overlay, scene);

// 被写界深度（焦点はカメラから focusZ。雲・床・人が距離で少しずつぼける）
const focusDist = closeupShoes ? 1.5 : sc.focusZ;
const composer = new EffectComposer(renderer);
composer.setPixelRatio(2);
composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: focusDist, aperture: 0.0075, maxblur: 0.011, width: W * 2, height: H * 2 });
composer.addPass(bokeh);
if (pal.bloom > 0) {
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W * 2, H * 2), pal.bloom, 0.35, 0.95));
}

window.renderShot = () => {
  composer.render();
  // 靴と床の物は被写界深度の後で、深度を消してから重ねる
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(overlay, camera);
  renderer.autoClear = true;
  return renderer.domElement.toDataURL('image/png');
};
window.__ready = true;
