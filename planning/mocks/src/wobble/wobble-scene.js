// 揺れの比較用の場面（three.js、390×844、一人称の駅の通路）。
// 揺れは素材ごとに uOn（群の on/off）で掛ける。群は P=人、S=自分の靴、O=床の物、B=背景。
// カメラは前進だけで、揺らさない。(a) 頂点の格子吸着、(b) アフィン写像、(c) 頂点の低速ノイズ、
// (d) 人だけ時間を粗くする（tq）、(e) 低解像度＋色数削減＋ディザ（画面全体）、被写界深度は gather 方式。
import * as THREE from 'three';

const W = 390;
const H = 844;
const CAM_Y = 1.5;
const CAM_SPEED = 0.4;           // m/s、前進のみ
const F_PX = 367;                // 焦点距離（px）。画面の高さに合わせた縦の画角
const FOV = (2 * Math.atan(H / 2 / F_PX) * 180) / Math.PI;
const SS = 2;                    // 背景は 2 倍で描いて縮小（簡易のアンチエイリアス）
const FOCUS_ID = 2;              // people の index（ピントを合わせる人）

// ---- 共有 uniform（全素材で同じ値） ----
const U = {
  uT: { value: 0 },
  uScreen: { value: new THREE.Vector2(W, H) },
  uSnap: { value: 0 },
  uAmp: { value: 0 },
  uSpd: { value: 0 },
  uAff: { value: 0 },
  uLight: { value: new THREE.Vector3(-0.45, 0.8, 0.45).normalize() },
  uRimDir: { value: new THREE.Vector3(-0.5, 0.6, 0.3).normalize() },
  uRim: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
  uFog: { value: new THREE.Vector3(206 / 255, 206 / 255, 208 / 255) },
  uFogK: { value: 0.07 },
  uCam: { value: new THREE.Vector3(0, CAM_Y, 0) },
};

const VS = /* glsl */ `
  uniform float uOn;
  uniform float uSnap;
  uniform float uAmp;
  uniform float uSpd;
  uniform float uT;
  uniform vec2 uScreen;
  varying vec3 vN;
  varying vec3 vW;
  varying vec2 vUv;
  varying vec2 vUvA;
  varying float vWc;
  varying float vD;
  void main() {
    vec3 p = position;
    if (uOn > 0.5 && uAmp > 0.0) {
      float w = 6.2831853 * uSpd * uT;
      float n = 0.55 * sin(p.y * 6.0 + w + p.x * 3.0)
              + 0.30 * sin(p.z * 8.0 - w * 0.73 + p.y * 4.0)
              + 0.15 * sin((p.x + p.z) * 10.0 + w * 1.37);
      p += normal * (n * uAmp);
    }
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    vec4 mv = viewMatrix * wp;
    vD = -mv.z;
    vec4 clip = projectionMatrix * mv;
    // 画面上で直線的な補間（アフィン）：uv*w と w を補間して、画素ごとに割る
    vUvA = uv * clip.w;
    vWc = clip.w;
    if (uOn > 0.5 && uSnap > 0.0) {
      vec2 s = (clip.xy / clip.w * 0.5 + 0.5) * uScreen;
      s = floor(s / uSnap + 0.5) * uSnap;
      clip.xy = (s / uScreen * 2.0 - 1.0) * clip.w;
    }
    gl_Position = clip;
  }`;

const FS = /* glsl */ `
  uniform vec3 uColor;
  uniform sampler2D uMap;
  uniform float uMapOn;
  uniform float uAmb;
  uniform float uRimK;
  uniform float uHaze;
  uniform float uOn;
  uniform float uAff;
  uniform vec3 uLight;
  uniform vec3 uRimDir;
  uniform vec3 uRim;
  uniform vec3 uFog;
  uniform float uFogK;
  uniform vec3 uCam;
  varying vec3 vN;
  varying vec3 vW;
  varying vec2 vUv;
  varying vec2 vUvA;
  varying float vWc;
  varying float vD;
  void main() {
    vec3 N = normalize(vN);
    float w = dot(N, normalize(uLight)) * 0.5 + 0.5;
    float diff = w * w;
    vec3 V = normalize(uCam - vW);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
    float side = clamp(dot(N, normalize(uRimDir)), 0.0, 1.0);
    float a = uOn * uAff;
    vec2 uv = mix(vUv, vUvA / vWc, a);
    vec3 tex = mix(vec3(1.0), texture2D(uMap, uv).rgb, uMapOn);
    vec3 col = uColor * tex * (uAmb + (1.0 - uAmb) * diff);
    col += uRim * fres * side * uRimK;
    float f = (1.0 - exp(-uFogK * vD)) * uHaze;
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }`;

// ---- 被写界深度（gather 方式。ピントからの距離で半径を決める） ----
const QUAD_VS = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const GATHER_FS = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform float uFocus;
  uniform float uAp;
  uniform float uMaxR;
  uniform float uNear;
  uniform float uFar;
  uniform vec2 uTexel;
  varying vec2 vUv;
  float lin(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }
  void main() {
    float d = lin(texture2D(tDepth, vUv).x);
    float coc = clamp(uAp * abs(d - uFocus) / max(d, 0.01), 0.0, uMaxR);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 32; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / 32.0) * coc;
      float an = fi * 2.39996323;
      acc += texture2D(tColor, vUv + vec2(cos(an), sin(an)) * r * uTexel).rgb;
    }
    gl_FragColor = vec4(acc / 32.0, 1.0);
  }`;

// ---- 最終：前景（靴・床の物）を重ね、低解像度なら色数削減とベイヤーのディザ ----
const FINAL_FS = /* glsl */ `
  uniform sampler2D tBg;
  uniform sampler2D tFg;
  uniform float uLevels;
  uniform float uDither;
  uniform vec2 uLow;
  varying vec2 vUv;
  const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  void main() {
    vec4 bg = texture2D(tBg, vUv);
    vec4 fg = texture2D(tFg, vUv);
    vec3 c = fg.rgb + bg.rgb * (1.0 - fg.a);
    if (uLevels < 255.0) {
      vec2 p = floor(vUv * uLow);
      int idx = int(mod(p.y, 4.0)) * 4 + int(mod(p.x, 4.0));
      float th = (BAYER[idx] + 0.5) / 16.0 - 0.5;
      float L = uLevels - 1.0;
      c = floor(c * L + 0.5 + th * uDither) / L;
    }
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

// ---- 素材 ----
const blankTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
blankTex.needsUpdate = true;
const MATS = [];

function mat(color, { map = null, amb = 0.42, rimK = 0.5, group = 'B' } = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    uniforms: {
      uOn: { value: 0 },
      uColor: { value: new THREE.Vector3(...color.map((c) => c / 255)) },
      uMap: { value: map ?? blankTex },
      uMapOn: { value: map ? 1 : 0 },
      uAmb: { value: amb },
      uRimK: { value: rimK },
      uHaze: { value: 0.6 },
      uT: U.uT, uScreen: U.uScreen, uSnap: U.uSnap, uAmp: U.uAmp, uSpd: U.uSpd, uAff: U.uAff,
      uLight: U.uLight, uRimDir: U.uRimDir, uRim: U.uRim, uFog: U.uFog, uFogK: U.uFogK, uCam: U.uCam,
    },
  });
  m.userData.group = group;
  MATS.push(m);
  return m;
}

function setScope(scope) {
  for (const m of MATS) m.uniforms.uOn.value = scope.includes(m.userData.group) ? 1 : 0;
}

function canvasTex(size, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  return t;
}
const checkTex = () => canvasTex(64, (g) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#ffffff' : '#7a7a7c';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
});
const tileTex = (rx, ry) => canvasTex(128, (g, s) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 4; g.strokeRect(0, 0, s, s);
}, [rx, ry]);
const panelTex = (rx, ry) => canvasTex(128, (g, s) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 0, 6, s); g.fillRect(s / 2, 0, 4, s);
}, [rx, ry]);
const blobTex = (alpha) => canvasTex(128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(0,0,0,${alpha})`);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// ---- 人の骨格（2D の式は organic-3d と同じ。胴・腕・脚は管と回転体） ----
function ik(hip, tgt, L1, L2, side) {
  const dx = tgt[0] - hip[0], dy = tgt[1] - hip[1];
  const d = Math.min(Math.max(Math.hypot(dx, dy), 0.05), L1 + L2 - 0.001);
  const base = Math.atan2(dy, dx);
  const a = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  return [hip[0] + L1 * Math.cos(base + side * a), hip[1] + L1 * Math.sin(base + side * a)];
}
function skeleton(h, gait) {
  const k = h / 1.72;
  const sw = Math.sin(gait), sw2 = Math.sin(gait + Math.PI);
  const lift = (s) => 0.04 * Math.max(0, s);
  const hipL = [-0.085 * k, 0.9 * k], hipR = [0.085 * k, 0.9 * k];
  const ankL = [-0.09 * k + 0.02 * sw, 0.06 + lift(sw)];
  const ankR = [0.09 * k + 0.02 * sw2, 0.06 + lift(sw2)];
  const kneeL = ik(hipL, ankL, 0.44 * k, 0.42 * k, -1);
  const kneeR = ik(hipR, ankR, 0.44 * k, 0.42 * k, -1);
  const shL = [-0.19 * k, 1.36 * k], shR = [0.19 * k, 1.36 * k];
  const aL = 0.22 * sw2, aR = 0.22 * sw;
  const elL = [shL[0] - 0.02 + 0.27 * k * Math.sin(-0.14 + aL), shL[1] - 0.27 * k * Math.cos(-0.14 + aL)];
  const elR = [shR[0] + 0.02 + 0.27 * k * Math.sin(0.14 + aR), shR[1] - 0.27 * k * Math.cos(0.14 + aR)];
  const wrL = [elL[0] + 0.22 * k * Math.sin(aL * 0.5 - 0.05), elL[1] - 0.22 * k * Math.cos(aL * 0.5 - 0.05)];
  const wrR = [elR[0] + 0.22 * k * Math.sin(aR * 0.5 + 0.05), elR[1] - 0.22 * k * Math.cos(aR * 0.5 + 0.05)];
  return { k, hipL, hipR, ankL, ankR, kneeL, kneeR, shL, shR, elL, elR, wrL, wrR };
}

const UP = new THREE.Vector3(0, 1, 0);
function placeLimb(mesh, a, b) {
  const A = new THREE.Vector3(a[0], a[1], 0), B = new THREE.Vector3(b[0], b[1], 0);
  const d = new THREE.Vector3().subVectors(B, A);
  const len = d.length();
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  mesh.scale.set(1, len, 1);
}

// ---- 人の組み立て（顔なし。群 P）----
const COATS = [[70, 70, 72], [92, 92, 94], [58, 58, 60], [110, 110, 112]];
function buildPerson(p, scene, shared) {
  const k = p.h / 1.72;
  const g = new THREE.Group();
  scene.add(g);
  const coat = mat(COATS[p.coat], { map: shared.check, rimK: 0.55, group: 'P' });
  const pants = mat([46, 46, 50], { rimK: 0.5, group: 'P' });
  const skin = mat([150, 150, 150], { rimK: 0.6, group: 'P' });
  const hair = mat([30, 30, 32], { rimK: 0.4, group: 'P' });
  const shoeM = mat([60, 60, 62], { rimK: 0.3, group: 'P' });
  const add = (geo, m) => { const mesh = new THREE.Mesh(geo, m); g.add(mesh); return mesh; };

  const prof = [[0.10, -0.07], [0.15, 0.0], [0.125, 0.2], [0.165, 0.36], [0.14, 0.46], [0.05, 0.56]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = add(new THREE.LatheGeometry(prof, 14), coat);
  torso.scale.set(k, k, 0.62 * k);
  torso.position.set(0, 0.9 * k, 0);

  const head = add(new THREE.SphereGeometry(0.105 * k, 16, 12), skin);
  head.scale.set(1, 1.12, 0.95);
  head.position.set(0, 1.56 * k, 0);
  const cap = add(new THREE.SphereGeometry(0.112 * k, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), hair);
  cap.scale.set(1, 1.12, 0.95);
  cap.position.copy(head.position);

  const limb = (rt, rb, m) => ({ mesh: add(new THREE.CylinderGeometry(rt, rb, 1, 10, 1), m) });
  const L = {
    thighL: limb(0.06 * k, 0.085 * k, pants), thighR: limb(0.06 * k, 0.085 * k, pants),
    shinL: limb(0.045 * k, 0.06 * k, pants), shinR: limb(0.045 * k, 0.06 * k, pants),
    uaL: limb(0.035 * k, 0.05 * k, coat), uaR: limb(0.035 * k, 0.05 * k, coat),
    faL: limb(0.03 * k, 0.035 * k, coat), faR: limb(0.03 * k, 0.035 * k, coat),
  };
  const feet = [add(new THREE.SphereGeometry(1, 8, 6), shoeM), add(new THREE.SphereGeometry(1, 8, 6), shoeM)];
  const hands = [add(new THREE.SphereGeometry(0.032 * k, 8, 6), skin), add(new THREE.SphereGeometry(0.032 * k, 8, 6), skin)];
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({
    map: shared.ao, transparent: true, depthWrite: false,
  }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.003;
  blob.renderOrder = 1;
  scene.add(blob);

  return {
    p, g, blob, L, feet, hands,
    // tq は秒。人の位置と歩きだけをここで決める（d の「コマ落とし」に使う）
    update(tq) {
      const sk = skeleton(p.h, p.g0 + 2 * Math.PI * 0.9 * tq);
      g.position.set(p.x, 0, p.z0 + p.vz * tq);
      blob.position.set(p.x, 0.003, p.z0 + p.vz * tq);
      placeLimb(L.thighL.mesh, sk.hipL, sk.kneeL);
      placeLimb(L.thighR.mesh, sk.hipR, sk.kneeR);
      placeLimb(L.shinL.mesh, sk.kneeL, sk.ankL);
      placeLimb(L.shinR.mesh, sk.kneeR, sk.ankR);
      placeLimb(L.uaL.mesh, sk.shL, sk.elL);
      placeLimb(L.uaR.mesh, sk.shR, sk.elR);
      placeLimb(L.faL.mesh, sk.elL, sk.wrL);
      placeLimb(L.faR.mesh, sk.elR, sk.wrR);
      feet[0].position.set(sk.ankL[0], sk.ankL[1] - 0.02, 0.03);
      feet[1].position.set(sk.ankR[0], sk.ankR[1] - 0.02, 0.03);
      feet[0].scale.set(0.055, 0.035, 0.11);
      feet[1].scale.set(0.055, 0.035, 0.11);
      hands[0].position.set(sk.wrL[0], sk.wrL[1], 0);
      hands[1].position.set(sk.wrR[0], sk.wrR[1], 0);
    },
  };
}

// ---- 場面（x 横、y 上、z は前が負。カメラは (0, 1.5, camZ) から -Z を見る） ----
const PEOPLE = [
  { x: -0.9, z0: -3.2, vz: 0.5, h: 1.70, coat: 0, g0: 0.4 },
  { x: 0.8, z0: -4.0, vz: 0.6, h: 1.80, coat: 1, g0: 2.1 },
  { x: -0.1, z0: -5.0, vz: -0.3, h: 1.72, coat: 2, g0: 1.2 },
  { x: 0.9, z0: -6.5, vz: 0.8, h: 1.66, coat: 1, g0: 3.6 },
  { x: -1.0, z0: -7.5, vz: -0.4, h: 1.76, coat: 0, g0: 5.0 },
  { x: 0.3, z0: -9.0, vz: 0.4, h: 1.70, coat: 3, g0: 0.9 },
  { x: -0.5, z0: -10.5, vz: -0.2, h: 1.82, coat: 2, g0: 2.7 },
];

let renderer, canvas, camera, quadCam;
let bgScene, fgScene, people = [], shoes = [], items = [];
let rtBg, rtFg, rtPost, gatherMat, finalMat, sceneGather, sceneFinal;
let cfgG;

function build(cfg) {
  cfgG = cfg;
  canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.autoClear = true;

  camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 40);
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  U.uSnap.value = cfg.snap || 0;
  U.uAmp.value = cfg.amp || 0;
  U.uSpd.value = cfg.spd || 0;
  U.uAff.value = cfg.aff || 0;

  const shared = { check: checkTex(), ao: blobTex(0.55) };
  const tiles = tileTex(8, 66);
  const panels = panelTex(20, 1);

  bgScene = new THREE.Scene();
  fgScene = new THREE.Scene();
  const haze = 0.6;

  // 床・壁・天井（B）
  const floorM = mat([168, 168, 168], { map: tiles, group: 'B' });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 40, 6, 40), floorM);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -19);
  bgScene.add(floor);
  const wallM = mat([150, 150, 152], { map: panels, group: 'B' });
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(40, 3.4, 40, 4), wallM);
  wl.rotation.y = Math.PI / 2; wl.position.set(-2.4, 1.7, -19);
  const wr = new THREE.Mesh(new THREE.PlaneGeometry(40, 3.4, 40, 4), wallM);
  wr.rotation.y = -Math.PI / 2; wr.position.set(2.4, 1.7, -19);
  bgScene.add(wl, wr);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 40, 4, 40), mat([120, 120, 122], { group: 'B' }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.4, -19);
  bgScene.add(ceil);
  for (let i = 0; i < 9; i++) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.2), mat([255, 255, 250], { amb: 1, rimK: 0, group: 'B' }));
    lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 3.39, -2.2 - 2.2 * i);
    bgScene.add(lamp);
  }
  // 床の接地の暗がり（物と靴の下）
  const itemAO = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: shared.ao, transparent: true, depthWrite: false }));
  itemAO.rotation.x = -Math.PI / 2; itemAO.position.set(0.5, 0.003, -2.2);
  fgScene.add(itemAO);

  // 人（P）
  people = PEOPLE.map((p) => buildPerson(p, bgScene, shared));

  // 床の物（O）：本物は影あり・陰影あり、擬態物は影なし・平ら
  const realM = mat([236, 236, 236], { rimK: 0.6, group: 'O' });
  const real = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.085), realM);
  real.position.set(0.5, 0.008, -2.2);
  const mimicM = mat([170, 170, 170], { amb: 1, rimK: 0, group: 'O' });
  const mimic = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), mimicM);
  body.scale.set(1, 0.55, 1); body.position.y = 0.03; mimic.add(body);
  for (const [dx, dy, dz, r] of [[0.03, 0.08, 0.02, 0.035], [-0.04, 0.09, -0.01, 0.028], [0.0, 0.11, 0.04, 0.022]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mimicM);
    b.position.set(dx, dy, dz); mimic.add(b);
  }
  mimic.position.set(-0.55, 0, -2.6);
  fgScene.add(real, mimic);
  items = [real, mimic];

  // 自分の靴（S）。床の高さ 1.43m 手前で、画面の下端に出る位置
  const shoeM = mat([128, 128, 130], { rimK: 0.6, amb: 0.35, group: 'S' });
  const soleM = mat([44, 44, 46], { rimK: 0.2, amb: 0.35, group: 'S' });
  for (const sx of [-0.12, 0.12]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), shoeM);
    sh.scale.set(0.06, 0.05, 0.14);
    const so = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), soleM);
    so.scale.set(0.062, 0.02, 0.145);
    fgScene.add(sh, so);
    shoes.push([sh, so, sx]);
  }

  setScope(cfg.scope ?? 'P');

  // ---- 描画先（背景 / 前景 / 被写界深度の後） ----
  const e = !!cfg.px;
  const s = e ? cfg.px : 1;
  const ss = e ? 1 : SS;
  const RW = Math.round((W * ss) / s), RH = Math.round((H * ss) / s);
  const filt = e ? THREE.NearestFilter : THREE.LinearFilter;
  const rtOpt = { minFilter: filt, magFilter: filt, depthBuffer: true };
  rtBg = new THREE.WebGLRenderTarget(RW, RH, rtOpt);
  rtBg.depthTexture = new THREE.DepthTexture(RW, RH);
  rtFg = new THREE.WebGLRenderTarget(RW, RH, { minFilter: filt, magFilter: filt, depthBuffer: false });
  rtPost = new THREE.WebGLRenderTarget(RW, RH, { minFilter: filt, magFilter: filt, depthBuffer: false });
  cfgG.RW = RW; cfgG.RH = RH;

  gatherMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS, fragmentShader: GATHER_FS,
    uniforms: {
      tColor: { value: rtBg.texture }, tDepth: { value: rtBg.depthTexture },
      uFocus: { value: 5 }, uAp: { value: 0 }, uMaxR: { value: 12 * RW / W },
      uNear: { value: 0.1 }, uFar: { value: 40 }, uTexel: { value: new THREE.Vector2(1 / RW, 1 / RH) },
    },
    depthTest: false, depthWrite: false,
  });
  finalMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS, fragmentShader: FINAL_FS,
    uniforms: {
      tBg: { value: rtPost.texture }, tFg: { value: rtFg.texture },
      uLevels: { value: e ? cfg.levels : 256 }, uDither: { value: cfg.dither ?? 0 },
      uLow: { value: new THREE.Vector2(RW, RH) },
    },
    depthTest: false, depthWrite: false,
  });
  sceneGather = new THREE.Scene();
  sceneGather.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gatherMat));
  sceneFinal = new THREE.Scene();
  sceneFinal.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalMat));
}

function frame(t, cfg) {
  const tq = cfg.fpsP ? Math.floor(t * cfg.fpsP + 1e-9) / cfg.fpsP : t;
  U.uT.value = t;
  const camZ = -CAM_SPEED * t;
  camera.position.set(0, CAM_Y, camZ);
  camera.lookAt(0, CAM_Y, camZ - 1);
  U.uCam.value.set(0, CAM_Y, camZ);

  for (const P of people) P.update(tq);
  for (const [sh, so, sx] of shoes) {
    sh.position.set(sx, 0.05, camZ - 1.43);
    so.position.set(sx, 0.02, camZ - 1.43);
  }

  // ピント：ピントを合わせた人までの距離
  const focusP = people[FOCUS_ID].p;
  const focusD = camZ - (focusP.z0 + focusP.vz * tq);
  gatherMat.uniforms.uFocus.value = focusD;
  gatherMat.uniforms.uAp.value = cfg.dof ? cfg.dof * cfg.RW / W : 0;

  renderer.setRenderTarget(rtBg);
  renderer.setClearColor(0xcecece, 1);
  renderer.clear();
  renderer.render(bgScene, camera);

  renderer.setRenderTarget(rtFg);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(fgScene, camera);

  renderer.setRenderTarget(rtPost);
  renderer.render(sceneGather, quadCam);

  renderer.setRenderTarget(null);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(sceneFinal, quadCam);
}

// 1 ケースを、n コマ分まとめて PNG の data URL として返す（1 ページ 1 ケース）
window.renderSeq = (cfg, n, fps) => {
  build(cfg);
  const out = [];
  for (let i = 0; i < n; i++) {
    frame(i / fps, cfg);
    out.push(canvas.toDataURL('image/png'));
  }
  return out;
};
window.__ready = true;
