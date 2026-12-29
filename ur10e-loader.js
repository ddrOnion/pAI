import * as THREE from 'three';

/**
 * 載入倉庫內建 Universal Robots UR10e 官方 ROS2 視覺網格（BSD-3-Clause）
 * 來源：./showcase/assets/ur10e/*.bin（每台約 41,049 三角面，共用 BufferGeometry 快取）
 */
const UR_NAMES = ['base', 'shoulder', 'upperarm', 'forearm', 'wrist1', 'wrist2', 'wrist3'];
const UR_ORIGINS = [
  [0, 0, 0.1807, 0, 0, 0],
  [0, 0, 0, Math.PI / 2, 0, 0],
  [-0.6127, 0, 0, 0, 0, 0],
  [-0.57155, 0, 0.17415, 0, 0, 0],
  [0, -0.11985, 0, Math.PI / 2, 0, 0],
  [0, 0.11655, 0, Math.PI / 2, Math.PI, Math.PI]
];
const UR_VISUAL = [
  [0, 0, 0, 0, 0, Math.PI],
  [0, 0, 0, 0, 0, Math.PI],
  [0, 0, 0.1762, Math.PI / 2, 0, -Math.PI / 2],
  [0, 0, 0.0393, Math.PI / 2, 0, -Math.PI / 2],
  [0, 0, -0.135, Math.PI / 2, 0, 0],
  [0, 0, -0.120, 0, 0, 0],
  [0, -0.0005, -0.1168, Math.PI / 2, 0, 0]
];

const UR_GEOMETRY = new Map();
let urLoaded = false;

function decodeURM1(raw) {
  const d = new DataView(raw);
  if (d.getUint32(0, false) !== 0x55524d31) {
    throw new Error('Bad URM1 header');
  }
  const count = d.getUint32(4, true);
  let offset = 8;
  const parts = [];
  for (let p = 0; p < count; p++) {
    const material = d.getUint32(offset, true);
    const nv = d.getUint32(offset + 4, true);
    const ni = d.getUint32(offset + 8, true);
    offset += 12;
    const P = new Float32Array(nv * 3);
    const N = new Float32Array(nv * 3);
    const UV = new Float32Array(nv * 2);
    const I = new Uint16Array(ni);
    for (let i = 0; i < P.length; i++, offset += 2) P[i] = d.getInt16(offset, true) / 20000;
    for (let i = 0; i < N.length; i++, offset++) N[i] = d.getInt8(offset) / 127;
    if (offset % 2) offset++;
    for (let i = 0; i < ni; i++, offset += 2) I[i] = d.getUint16(offset, true);
    for (let i = 0; i < nv; i++) {
      UV[i * 2] = Math.atan2(P[i * 3 + 1], P[i * 3]) / (2 * Math.PI) + 0.5;
      UV[i * 2 + 1] = P[i * 3 + 2] * 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingSphere();
    parts.push({ g, material });
  }
  return parts;
}

export async function loadUR10eAssets(baseUrl = './showcase/assets/ur10e/') {
  if (urLoaded) return true;
  await Promise.all(
    UR_NAMES.map(async (name) => {
      const r = await fetch(`${baseUrl}${name}.bin`);
      if (!r.ok) throw new Error(`Missing UR10e mesh: ${name}`);
      const buf = await r.arrayBuffer();
      UR_GEOMETRY.set(name, decodeURM1(buf));
    })
  );
  urLoaded = true;
  return true;
}

function rpy(obj, p) {
  obj.position.set(p[0], p[1], p[2]);
  obj.rotation.set(p[3], p[4], p[5], 'ZYX');
  return obj;
}

/**
 * 依據 UR10e 標稱運動學建立可驅動關節的真實 3D 機器手臂
 * @param {number} scale 整體縮放比例（1.0 = 真實 1:1 公尺制，雙臂桌面可設 0.62）
 * @param {THREE.Material[]} urMats [urLight, urBlue, urJoint, urBlack, urLight]
 */
export function createUR10eInstance(scale, urMats, basePose = [0, -1.45, 1.85, -1.95, -1.57, 0]) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // REP-103 Z-up → Three.js Y-up
  const zUp = new THREE.Group();
  zUp.rotation.x = -Math.PI / 2;
  root.add(zUp);

  const mount = new THREE.Group();
  mount.rotation.z = Math.PI;
  zUp.add(mount);

  const attach = (parent, name, idx) => {
    const visual = rpy(new THREE.Group(), UR_VISUAL[idx]);
    parent.add(visual);
    const parts = UR_GEOMETRY.get(name) || [];
    for (const p of parts) {
      const m = new THREE.Mesh(p.g, urMats[p.material] || urMats[0]);
      m.castShadow = true;
      m.receiveShadow = true;
      visual.add(m);
    }
  };

  attach(mount, 'base', 0);
  const joints = [];
  let link = mount;
  for (let i = 0; i < 6; i++) {
    const origin = rpy(new THREE.Group(), UR_ORIGINS[i]);
    link.add(origin);
    const joint = new THREE.Group();
    origin.add(joint);
    joints.push(joint);
    attach(joint, UR_NAMES[i + 1], i + 1);
    link = joint;
  }

  // 簡易平行伺服夾爪（掛載於 wrist3 末端）
  const flange = rpy(new THREE.Group(), [0, 0, 0, 0, -Math.PI / 2, -Math.PI / 2]);
  link.add(flange);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.08), urMats[2]);
  grip.position.set(0.03, 0, 0);
  grip.castShadow = true;
  flange.add(grip);
  for (const sy of [-0.036, 0.036]) {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.028), urMats[1]);
    jaw.position.set(0.095, sy, 0);
    flange.add(jaw);
  }

  const applyPose = (q) => {
    for (let k = 0; k < 6; k++) joints[k].rotation.z = q[k];
  };
  applyPose(basePose);

  return { root, joints, basePose, applyPose };
}
