import * as THREE from 'three';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * 工業級高精度結構元件庫（對齊 showcase V5.0 機械工程細節標準）
 */

/**
 * 40×40 / 60×60 鋁擠型 T-Slot 型材（含四面深色溝槽）
 */
export function addTSlotProfile(parent, a, b, thickness, matAlum, matSlot) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const len = dir.length();
  if (len < 1e-4) return null;

  const g = new THREE.Group();
  g.position.copy(A.clone().add(B).multiplyScalar(0.5));
  g.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());

  const core = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), matAlum);
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  const grooveW = thickness * 0.22;
  const grooveL = Math.max(0.01, len - 0.012);
  const off = thickness * 0.5 + 0.001;
  for (const s of [-1, 1]) {
    const gx = new THREE.Mesh(new THREE.BoxGeometry(0.002, grooveL, grooveW), matSlot);
    gx.position.x = s * off;
    g.add(gx);
    const gz = new THREE.Mesh(new THREE.BoxGeometry(grooveW, grooveL, 0.002), matSlot);
    gz.position.z = s * off;
    g.add(gz);
  }
  parent.add(g);
  return g;
}

/**
 * 真實工字鋼梁（I-Beam：上下翼緣 + 腹板）
 */
export function addIBeam(parent, a, b, width, height, matSteel) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const len = dir.length();
  const g = new THREE.Group();
  g.position.copy(A.clone().add(B).multiplyScalar(0.5));
  g.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());

  const flangeT = height * 0.16;
  const webT = width * 0.18;
  const web = new THREE.Mesh(new THREE.BoxGeometry(webT, len, height - flangeT * 2), matSteel);
  web.castShadow = true;
  web.receiveShadow = true;
  g.add(web);

  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(width, len, flangeT), matSteel);
    fl.position.z = s * (height * 0.5 - flangeT * 0.5);
    fl.castShadow = true;
    fl.receiveShadow = true;
    g.add(fl);
  }
  parent.add(g);
  return g;
}

/**
 * 不鏽鋼法蘭底座 + 8 顆內六角螺栓（與 showcase V5.0 同級）
 */
export function addBoltedPedestalAdapter(parent, x, y, z, radius, matSteel, matDark) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.04, 0.042, 32), matSteel);
  disc.castShadow = true;
  disc.receiveShadow = true;
  g.add(disc);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (Math.PI / 4);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 6), matDark);
    bolt.position.set(Math.cos(a) * radius * 0.82, 0.025, Math.sin(a) * radius * 0.82);
    g.add(bolt);
  }
  parent.add(g);
  return g;
}

/**
 * 工業銘牌 / 標示牌（離線 CanvasTexture）
 */
export function addNameplate(parent, text, x, y, z, w, h, { bg = '#1e293b', color = '#e2e8f0', rotY = 0, rotX = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.max(96, Math.round((512 * h) / w));
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.round(c.height * 0.5)}px Inter, "Microsoft JhengHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2, c.width - 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  m.position.set(x, y, z);
  m.rotation.set(rotX, rotY, 0);
  parent.add(m);
  return m;
}

/**
 * 工業級 HMI 觸控操作面板 + 關節懸臂
 */
export function addHMIPanel(parent, x, y, z, rotY, matDark, matAlum, matScreen) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  // 懸臂管
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 14), matAlum);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(-0.12, 0, 0);
  g.add(arm);
  // 觸控螢幕外殼
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.34), matDark);
  housing.rotation.z = -0.18;
  housing.castShadow = true;
  g.add(housing);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), matScreen);
  scr.rotation.y = Math.PI / 2;
  scr.rotation.x = 0;
  scr.position.set(0.025, 0, 0);
  housing.add(scr);
  parent.add(g);
  return g;
}

/**
 * 高精度工業 RGB-D 雙目深度相機（含散熱鰭片、萬向支架與雙藍玻鏡頭）
 */
export function addRGBDCameraPod(parent, x, y, z, targetVec, matDark, matAlum, matLens, matLed) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  // 萬向支架桿
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.09, 12), matAlum);
  stem.position.y = 0.05;
  g.add(stem);

  const head = new THREE.Group();
  head.lookAt(targetVec.clone().sub(new THREE.Vector3(x, y, z)));
  g.add(head);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.052, 0.068), matDark);
  body.castShadow = true;
  head.add(body);
  // 散熱條紋
  for (const fx of [-0.05, 0, 0.05]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.058, 0.054), matAlum);
    fin.position.x = fx;
    head.add(fin);
  }
  // 雙目鏡頭 + 狀態藍燈
  for (const lx of [-0.048, 0.048]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.022, 16), matAlum);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(lx, 0, 0.04);
    head.add(barrel);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 16), matLens);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(lx, 0, 0.05);
    head.add(glass);
  }
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.008), matLed);
  led.position.set(0, 0.014, 0.036);
  head.add(led);

  parent.add(g);
  return g;
}

/**
 * 曲線電纜束（TubeGeometry）
 */
export function addCableBundle(parent, points, radius, matCable) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, Math.max(12, points.length * 6), radius, 8, false);
  const m = new THREE.Mesh(geo, matCable);
  m.castShadow = false;
  parent.add(m);
  return m;
}

/**
 * 精密航太鋁合金齒輪箱工件（取代單純 TorusKnot，供 3D 掃描區展示）
 */
export function createMachinedGearboxWorkpiece(matAlum, matDark, matAccent) {
  const g = new THREE.Group();
  // 主法蘭底盤
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 32), matAlum);
  base.position.y = 0.025;
  base.castShadow = true;
  g.add(base);
  // 主腔體
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.22, 28), matAlum);
  body.position.y = 0.16;
  body.castShadow = true;
  g.add(body);
  // 散熱環鰭片 × 4
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.014, 28), matAlum);
    fin.position.y = 0.09 + i * 0.045;
    g.add(fin);
  }
  // 側向輸入軸法蘭
  const sideShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.18, 24), matDark);
  sideShaft.rotation.z = Math.PI / 2;
  sideShaft.position.set(0.16, 0.17, 0);
  sideShaft.castShadow = true;
  g.add(sideShaft);
  const sideCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), matAccent);
  sideCap.rotation.z = Math.PI / 2;
  sideCap.position.set(0.255, 0.17, 0);
  g.add(sideCap);
  // 頂部軸承座與螺栓圈
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 24), matDark);
  topCap.position.y = 0.3;
  topCap.castShadow = true;
  g.add(topCap);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.11, 20), matAlum);
  spindle.position.y = 0.37;
  g.add(spindle);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 6), matDark);
    b.position.set(Math.cos(a) * 0.195, 0.055, Math.sin(a) * 0.195);
    g.add(b);
  }
  return g;
}

/**
 * 工業懸吊式天花機電管線（鍍鋅螺旋風管 HVAC + 線槽 + 線型工業燈具）
 */
export function buildCeilingUtilities(parent, width, depth, height, matAlum, matDark, matLed) {
  // 主鍍鋅螺旋風管（東西向雙幹管）
  for (const dz of [-3.4, 3.2]) {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, width - 1.6, 24), matAlum);
    duct.rotation.z = Math.PI / 2;
    duct.position.set(0, height - 0.36, dz);
    parent.add(duct);
    // 抱箍吊桿
    for (let x = -7.2; x <= 7.2; x += 2.4) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.015, 8, 24), matDark);
      collar.rotation.y = Math.PI / 2;
      collar.position.set(x, height - 0.36, dz);
      parent.add(collar);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 8), matDark);
      rod.position.set(x, height - 0.12, dz);
      parent.add(rod);
    }
  }
  // 懸吊工業線型 LED 燈條（4 排）
  for (const lz of [-5.2, -1.5, 1.8, 5.2]) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(width - 1.4, 0.065, 0.12), matDark);
    body.position.set(0, height - 0.16, lz);
    parent.add(body);
    const diff = new THREE.Mesh(new THREE.BoxGeometry(width - 1.6, 0.02, 0.08), matLed);
    diff.position.set(0, height - 0.2, lz);
    parent.add(diff);
  }
  // 結構鋼梁（南北向 4 跨）
  for (const lx of [-6.0, -2.0, 2.0, 6.0]) {
    addIBeam(parent, [lx, height - 0.08, -depth / 2 + 0.2], [lx, height - 0.08, depth / 2 - 0.2], 0.14, 0.2, matDark);
  }
}
