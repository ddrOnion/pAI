import * as THREE from 'three';
import { RGBELoader } from './vendor/RGBELoader.js';
import { Reflector } from './vendor/Reflector.js';
import { SITE, ZONES } from './data/layout-80ping.js';

/**
 * 產生程式化 PBR 貼圖（零外部依賴，離線可用）
 */
function makeCanvasTexture(width, height, drawFn, { repeat = [1, 1], colorSpace = THREE.SRGBColorSpace, anisotropy = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  return tex;
}

function createTextures() {
  // 1. 拋光淺灰混凝土地坪（含微噪點與伸縮縫）
  const concreteColor = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c8cfd2';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 186 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.22)`;
      ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
    ctx.strokeStyle = 'rgba(130,142,148,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.strokeStyle = 'rgba(145,156,162,0.16)';
    ctx.stroke();
  }, { repeat: [6, 5] });

  const concreteRough = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8b8b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 110 + Math.floor(Math.random() * 60);
      ctx.fillStyle = `rgba(${v},${v},${v},0.3)`;
      ctx.fillRect(x, y, 3, 3);
    }
  }, { repeat: [6, 5], colorSpace: THREE.NoColorSpace });

  // 2. 溫潤木格柵
  const woodSlat = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3b2b1e';
    ctx.fillRect(0, 0, w, h);
    const slats = 12;
    const step = w / slats;
    for (let i = 0; i < slats; i++) {
      const x = i * step + 3;
      const grad = ctx.createLinearGradient(x, 0, x + step - 6, 0);
      grad.addColorStop(0, '#a67b50');
      grad.addColorStop(0.5, '#c29564');
      grad.addColorStop(1, '#8c633c');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, step - 6, h);
    }
  }, { repeat: [2, 1] });

  // 3. 光學麵包板孔陣
  const breadboard = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#31373d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#181c20';
    for (let y = 12; y < h; y += 20) {
      for (let x = 12; x < w; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { repeat: [2, 2] });

  // 4. 伺服器打孔機櫃面板
  const rackFront = makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1b2128';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#303b46';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    for (let u = 0; u < 18; u++) {
      const y = 20 + u * 26;
      ctx.fillStyle = u % 3 === 0 ? '#242c35' : '#14191f';
      ctx.fillRect(18, y, w - 36, 18);
      // 散熱孔紋理
      ctx.fillStyle = '#0c0f13';
      for (let px = 28; px < w - 58; px += 10) {
        ctx.fillRect(px, y + 4, 5, 10);
      }
      // 狀態 LED
      ctx.fillStyle = u % 5 === 0 ? '#00e5c8' : (u % 7 === 0 ? '#3b9eff' : '#43d17a');
      ctx.fillRect(w - 42, y + 6, 6, 6);
      ctx.fillStyle = '#2d8eff';
      ctx.fillRect(w - 30, y + 6, 4, 6);
    }
  });

  // 5. 高架地板孔紋
  const raisedFloor = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4e5861';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#363f47';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.strokeRect(w / 2, 0, 1, h);
    ctx.strokeRect(0, h / 2, w, 1);
    ctx.fillStyle = '#2b3238';
    for (let y = 22; y < h; y += 16) {
      for (let x = 22; x < w; x += 16) {
        if ((x > 110 && x < 146) || (y > 110 && y < 146)) continue;
        ctx.fillRect(x, y, 5, 5);
      }
    }
  }, { repeat: [3, 2] });

  // 6. 棋盤格校正標靶
  const checkerboard = makeCanvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    const cols = 8, rows = 6;
    const cw = (w - 24) / cols, ch = (h - 24) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#11161c' : '#f8fafc';
        ctx.fillRect(12 + c * cw, 12 + r * ch, cw, ch);
      }
    }
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });

  // 7. 對外展示牆數位孿生 UI 畫面
  const showcaseScreen = makeCanvasTexture(1024, 576, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#091b2b');
    bg.addColorStop(0.5, '#0c2c42');
    bg.addColorStop(1, '#081826');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Grid floor
    ctx.strokeStyle = 'rgba(56, 208, 224, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 14; i++) {
      const y = 370 + i * 16;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath(); ctx.moveTo(w / 2 + i * 52, 370); ctx.lineTo(w / 2 + i * 130, h); ctx.stroke();
    }
    // Glow circles
    const glow = ctx.createRadialGradient(w / 2, 330, 30, w / 2, 330, 290);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Dual arm silhouettes
    const drawArm = (sx, dir) => {
      ctx.save();
      ctx.strokeStyle = '#e8f5ff';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(sx, 410);
      ctx.lineTo(sx + dir * 24, 285);
      ctx.lineTo(sx + dir * 130, 185);
      ctx.lineTo(sx + dir * 195, 250);
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      for (const [x, y] of [[sx, 410], [sx + dir * 24, 285], [sx + dir * 130, 185], [sx + dir * 195, 250]]) {
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    drawArm(245, 1);
    drawArm(779, -1);

    // Central workpiece box
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.fillRect(w / 2 - 64, 305, 128, 86);
    ctx.strokeRect(w / 2 - 64, 305, 128, 86);

    // Header HUD
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 28px Inter, "Microsoft JhengHei", sans-serif';
    ctx.fillText('PHYSICAL AI  ·  DIGITAL TWIN', 48, 66);
    ctx.fillStyle = 'rgba(226, 244, 255, 0.85)';
    ctx.font = '20px Inter, "Microsoft JhengHei", sans-serif';
    ctx.fillText('R2S2R 雙臂協同操作即時模擬  |  80 坪標準訓練單元', 48, 102);

    ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 42, 936, 492);
    // Telemetry pills
    ctx.fillStyle = 'rgba(8, 145, 178, 0.35)';
    ctx.fillRect(720, 462, 230, 46);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('SYNC: 10 Hz  OK', 744, 492);
  });

  // 8. 模擬工程師螢幕 UI
  const simMonitor = makeCanvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#102437';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56,189,248,0.28)';
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(18, 18, 90, 10);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(18, 36, 130, 6);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(60, 132); ctx.lineTo(86, 86); ctx.lineTo(148, 62); ctx.lineTo(175, 92);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(184, 52, 50, 76);
    ctx.fillStyle = '#0b1926';
    ctx.fillRect(190, 62, 38, 10);
    ctx.fillRect(190, 80, 38, 10);
    ctx.fillRect(190, 98, 38, 10);
  });

  return { concreteColor, concreteRough, woodSlat, breadboard, rackFront, raisedFloor, checkerboard, showcaseScreen, simMonitor };
}

/**
 * 產生柔和室內環境貼圖供金屬/玻璃反射
 */
function createRoomEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#dfe8ec');
  const panels = [
    { pos: [0, 8, 0], size: [18, 0.2, 14], color: 0xffffff, intensity: 2.2 },
    { pos: [-10, 4, 0], size: [0.2, 5, 14], color: 0xd9f0ff, intensity: 1.5 },
    { pos: [10, 4, 0], size: [0.2, 5, 14], color: 0xfff5e6, intensity: 1.1 },
    { pos: [0, 4, -10], size: [18, 5, 0.2], color: 0xe6f4ff, intensity: 1.4 },
    { pos: [0, -1, 0], size: [20, 0.2, 20], color: 0x7c8a91, intensity: 0.7 }
  ];
  for (const p of panels) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(...p.size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.intensity) })
    );
    m.position.set(...p.pos);
    envScene.add(m);
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * 建立簡潔高精度的 6 軸白/灰工業協作手臂，回傳關節以便動態演繹
 */
function createRobotArm(scale = 1, matWhite, matJoint, matAccent) {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.135 * scale, 0.11 * scale, 20), matJoint);
  base.position.y = 0.055 * scale;
  base.castShadow = true;
  root.add(base);

  const turret = new THREE.Group();
  turret.position.y = 0.11 * scale;
  root.add(turret);

  const shoulderHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.085 * scale, 0.18 * scale, 18), matWhite);
  shoulderHub.position.y = 0.09 * scale;
  shoulderHub.castShadow = true;
  turret.add(shoulderHub);

  const shoulderCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * scale, 0.068 * scale, 0.22 * scale, 16), matJoint);
  shoulderCap.rotation.z = Math.PI / 2;
  shoulderCap.position.y = 0.14 * scale;
  turret.add(shoulderCap);

  const upperPivot = new THREE.Group();
  upperPivot.position.y = 0.14 * scale;
  turret.add(upperPivot);

  const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.09 * scale, 0.44 * scale, 0.09 * scale), matWhite);
  upperArm.position.y = 0.22 * scale;
  upperArm.castShadow = true;
  upperPivot.add(upperArm);

  const elbowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.06 * scale, 0.14 * scale, 16), matAccent);
  elbowRing.rotation.z = Math.PI / 2;
  elbowRing.position.y = 0.44 * scale;
  upperPivot.add(elbowRing);

  const forePivot = new THREE.Group();
  forePivot.position.y = 0.44 * scale;
  upperPivot.add(forePivot);

  const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.072 * scale, 0.36 * scale, 0.072 * scale), matWhite);
  forearm.position.y = 0.18 * scale;
  forearm.castShadow = true;
  forePivot.add(forearm);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.045 * scale, 0.09 * scale, 16), matJoint);
  wrist.position.y = 0.38 * scale;
  forePivot.add(wrist);

  const gripperBase = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 0.045 * scale, 0.06 * scale), matJoint);
  gripperBase.position.y = 0.43 * scale;
  forePivot.add(gripperBase);
  for (const s of [-1, 1]) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.018 * scale, 0.08 * scale, 0.025 * scale), matAccent);
    finger.position.set(s * 0.036 * scale, 0.48 * scale, 0);
    forePivot.add(finger);
  }

  return { root, turret, upperPivot, forePivot };
}

/**
 * 圓角矩形路徑（供 AMR 測試環道使用）
 */
function buildRoundedRectPoints(x0, x1, z0, z1, r, y = 0.018) {
  const pts = [];
  const seg = 10;
  const corners = [
    { cx: x1 - r, cz: z0 + r, start: -Math.PI / 2, end: 0 },
    { cx: x1 - r, cz: z1 - r, start: 0, end: Math.PI / 2 },
    { cx: x0 + r, cz: z1 - r, start: Math.PI / 2, end: Math.PI },
    { cx: x0 + r, cz: z0 + r, start: Math.PI, end: Math.PI * 1.5 }
  ];
  for (const c of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = c.start + (c.end - c.start) * (i / seg);
      pts.push(new THREE.Vector3(c.cx + Math.cos(a) * r, y, c.cz + Math.sin(a) * r));
    }
  }
  pts.push(pts[0].clone());
  return pts;
}

/**
 * 建置完整的 80 坪 Physical AI 機器人訓練場
 */
export function buildRobotGymScene(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dbe4e8');
  scene.fog = new THREE.Fog('#dbe4e8', 36, 78);
  scene.environment = createRoomEnvironment(renderer);

  const tex = createTextures();

  // 共用 PBR 材質
  const mat = {
    floor: new THREE.MeshStandardMaterial({ map: tex.concreteColor, roughnessMap: tex.concreteRough, roughness: 0.56, metalness: 0.04 }),
    groundOutside: new THREE.MeshStandardMaterial({ color: '#cfd9de', roughness: 0.92, metalness: 0.0 }),
    wall: new THREE.MeshStandardMaterial({ color: '#f3f5f6', roughness: 0.78, metalness: 0.02 }),
    wallOuter: new THREE.MeshStandardMaterial({ color: '#d9e0e3', roughness: 0.82 }),
    wallCap: new THREE.MeshStandardMaterial({ color: '#3b4a54', roughness: 0.65 }),
    woodSlat: new THREE.MeshStandardMaterial({ map: tex.woodSlat, roughness: 0.58, metalness: 0.04 }),
    woodLight: new THREE.MeshStandardMaterial({ color: '#c9a982', roughness: 0.55 }),
    alum: new THREE.MeshStandardMaterial({ color: '#bfc7cc', roughness: 0.34, metalness: 0.72 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: '#27313a', roughness: 0.42, metalness: 0.65 }),
    blackFrame: new THREE.MeshStandardMaterial({ color: '#1b2229', roughness: 0.48, metalness: 0.55 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#dff2f8', transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    glassClear: new THREE.MeshPhysicalMaterial({ color: '#e8f7fb', transparent: true, opacity: 0.17, roughness: 0.06, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    whiteCabinet: new THREE.MeshStandardMaterial({ color: '#f6f8f9', roughness: 0.46, metalness: 0.05 }),
    robotWhite: new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.32, metalness: 0.18 }),
    robotJoint: new THREE.MeshStandardMaterial({ color: '#303b45', roughness: 0.4, metalness: 0.55 }),
    tealAccent: new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35, metalness: 0.25 }),
    safetyYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.12 }),
    bluePath: new THREE.MeshBasicMaterial({ color: '#2b86c5', transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    blueLine: new THREE.MeshBasicMaterial({ color: '#1e6fa8', transparent: true, opacity: 0.72 }),
    yellowLine: new THREE.MeshBasicMaterial({ color: '#e0a512' }),
    breadboard: new THREE.MeshStandardMaterial({ map: tex.breadboard, roughness: 0.45, metalness: 0.55 }),
    rackFront: new THREE.MeshStandardMaterial({ map: tex.rackFront, roughness: 0.4, metalness: 0.45 }),
    raisedFloor: new THREE.MeshStandardMaterial({ map: tex.raisedFloor, roughness: 0.55, metalness: 0.35 }),
    ledStrip: new THREE.MeshBasicMaterial({ color: '#f8fcff' }),
    warmLed: new THREE.MeshBasicMaterial({ color: '#ffe4b5' }),
    blueBin: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 }),
    clearBox: new THREE.MeshPhysicalMaterial({ color: '#d7e6ee', transparent: true, opacity: 0.62, roughness: 0.25 }),
    granite: new THREE.MeshStandardMaterial({ color: '#1f2428', roughness: 0.18, metalness: 0.12 }),
    redStop: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 }),
    greenLed: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.9 }),
    amberLed: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.7 }),
    humanoidBody: new THREE.MeshStandardMaterial({ color: '#d5dde3', roughness: 0.34, metalness: 0.38 }),
    screenGlow: new THREE.MeshStandardMaterial({ map: tex.showcaseScreen, emissiveMap: tex.showcaseScreen, emissive: '#a6e9ff', emissiveIntensity: 0.65, roughness: 0.2 }),
    simScreen: new THREE.MeshStandardMaterial({ map: tex.simScreen, emissiveMap: tex.simScreen, emissive: '#7ed9ff', emissiveIntensity: 0.45, roughness: 0.25 }),
    checkerboard: new THREE.MeshStandardMaterial({ map: tex.checkerboard, roughness: 0.65 })
  };

  // === 燈光配置 ===
  scene.add(new THREE.HemisphereLight(0xf6fbff, 0x9aa9ae, 1.35));
  const sun = new THREE.DirectionalLight(0xfff8ed, 1.9);
  sun.position.set(-14, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -14;
  sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 12;
  sun.shadow.camera.bottom = -12;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 48;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xcbe8ff, 0.8);
  fill.position.set(16, 12, -14);
  scene.add(fill);

  // 室內重點補光（讓展示區與機房在 3D 看房視角更有層次）
  const showcaseLight = new THREE.PointLight(0xffedd2, 1.4, 7.5, 1.5);
  showcaseLight.position.set(-6.9, 2.8, 5.4);
  scene.add(showcaseLight);
  const centerLight = new THREE.PointLight(0xeef8ff, 1.2, 14, 1.5);
  centerLight.position.set(0, 3.3, -0.2);
  scene.add(centerLight);

  // === 群組管理 ===
  const zoneGroups = new Map();
  const getZoneGroup = (id) => {
    if (!zoneGroups.has(id)) {
      const g = new THREE.Group();
      g.name = `Zone_${id}`;
      zoneGroups.set(id, g);
      scene.add(g);
    }
    return zoneGroups.get(id);
  };

  const animState = {
    robots: [],
    amrs: [],
    amrCurve: null,
    turntable: null,
    scanRing: null,
    humanoids: [],
    rackLeds: []
  };

  const box = (w, h, d, material, x, y, z, parent, cast = true, receive = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  };

  // === 外部基底與 18 × 14.7 m 場地地板（嚴格分層避免任何 Z-fighting）===
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), mat.groundOutside);
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.18;
  outside.receiveShadow = true;
  scene.add(outside);

  // plinth 頂面 = -0.04（完全低於 floorSlab 底面 -0.04，絕不共面閃爍）
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(SITE.width + 0.56, 0.14, SITE.depth + 0.56), mat.wallCap);
  plinth.position.y = -0.11;
  plinth.receiveShadow = true;
  scene.add(plinth);

  // 平面鏡面反射層（微弱半透明疊合，呈現拋光環氧地坪擬真倒影）
  const reflector = new Reflector(new THREE.PlaneGeometry(SITE.width, SITE.depth), {
    clipBias: 0.004,
    textureWidth: 512,
    textureHeight: 512,
    color: 0x9aa6ad
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -0.001;
  scene.add(reflector);

  // 主地板 slab（頂面 y = 0.000，半透明 blend 讓下方 Reflector 呈現真實倒影）
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: tex.concreteColor,
    roughnessMap: tex.concreteRough,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.15
  });
  const floorSlab = new THREE.Mesh(new THREE.PlaneGeometry(SITE.width, SITE.depth), floorMat);
  floorSlab.rotation.x = -Math.PI / 2;
  floorSlab.position.y = 0.0;
  floorSlab.receiveShadow = true;
  scene.add(floorSlab);

  // 載入倉庫內建 Poly Haven 實拍 2K/4K 混凝土地坪貼圖 + 實拍 HDRI 環境光
  const texLoader = new THREE.TextureLoader();
  const setupTile = (t, isColor) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 7.35);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  texLoader.load('./showcase/assets/surfaces/floor-color-00.webp', (t) => {
    floorMat.map = setupTile(t, true);
    floorMat.needsUpdate = true;
  });
  texLoader.load('./showcase/assets/surfaces/floor-normal-00.webp', (t) => {
    floorMat.normalMap = setupTile(t, false);
    floorMat.normalScale = new THREE.Vector2(0.55, 0.55);
    floorMat.needsUpdate = true;
  });
  texLoader.load('./showcase/assets/surfaces/floor-rough-00.webp', (t) => {
    floorMat.roughnessMap = setupTile(t, false);
    floorMat.roughness = 0.62;
    floorMat.needsUpdate = true;
  });
  // 載入實拍金屬機櫃 PBR 貼圖（套用至深色機櫃與工業結構）
  texLoader.load('./showcase/assets/surfaces/cabinet-normal.webp', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    mat.darkMetal.normalMap = t;
    mat.darkMetal.normalScale = new THREE.Vector2(0.35, 0.35);
    mat.darkMetal.needsUpdate = true;
  });
  // 載入實拍 Poly Haven Workshop HDRI，顯著提升金屬、玻璃與塗裝反射擬真度
  new RGBELoader().load('./showcase/assets/surfaces/workshop.hdr', (hdrTex) => {
    hdrTex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(hdrTex);
    scene.environment = envRT.texture;
    hdrTex.dispose();
    pmrem.dispose();
  });

  // 分區淡色地坪底墊（嚴格 y = 0.008 + polygonOffset 避免閃爍）
  for (const z of ZONES) {
    if (z.id === '08') continue;
    const [x0, x1, z0, z1] = z.rect;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0, z1 - z0),
      new THREE.MeshBasicMaterial({
        color: z.color,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((x0 + x1) / 2, 0.008, (z0 + z1) / 2);
    getZoneGroup(z.id).add(pad);
  }

  // === 外牆架構（支援剖切模式與全高看房模式平滑切換） ===
  const shellGroup = new THREE.Group();
  shellGroup.name = 'ArchitecturalShell';
  const shellFullWalls = new THREE.Group(); // 南牆與高處牆段（鳥瞰可自動剖切降低）
  const shellHighTop = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  scene.add(shellGroup);
  scene.add(ceilingGroup);

  const H = SITE.height;
  const T = SITE.wallThick;
  const halfW = SITE.width / 2; // 9.0
  const halfD = SITE.depth / 2; // 7.35

  // 北牆（Z = -7.35）：保留左側窗景與右側實牆
  box(4.2, H, T, mat.wall, -6.9, H / 2, -halfD, shellGroup);
  // 北側採集區窗牆
  box(9.2, 0.85, T, mat.wall, -0.2, 0.425, -halfD, shellGroup);
  box(9.2, 0.55, T, mat.wall, -0.2, H - 0.275, -halfD, shellHighTop);
  const northGlass = box(9.0, 2.8, 0.04, mat.glass, -0.2, 2.25, -halfD, shellGroup, false, false);
  for (const mx of [-4.7, -2.5, -0.2, 2.1, 4.4]) {
    box(0.06, 2.8, 0.12, mat.blackFrame, mx, 2.25, -halfD, shellGroup);
  }
  box(4.6, H, T, mat.wall, 6.7, H / 2, -halfD, shellGroup);
  shellGroup.add(shellHighTop);

  // 東牆（X = +9.0）
  box(T, H, SITE.depth, mat.wall, halfW, H / 2, 0, shellGroup);

  // 西牆（X = -9.0）：模擬訓練區落地窗
  box(T, 0.72, 9.2, mat.wall, -halfW, 0.36, -1.9, shellGroup);
  box(T, 0.52, 9.2, mat.wall, -halfW, H - 0.26, -1.9, shellHighTop);
  box(0.04, 2.95, 9.1, mat.glass, -halfW, 2.19, -1.9, shellGroup, false, false);
  for (const mz of [-6.4, -4.6, -2.8, -1.0, 0.8, 2.6]) {
    box(0.12, 2.95, 0.06, mat.blackFrame, -halfW, 2.19, mz, shellGroup);
  }
  // 西牆南北實牆段
  box(T, H, 1.4, mat.wall, -halfW, H / 2, -6.65, shellGroup);
  box(T, H, 4.7, mat.wall, -halfW, H / 2, 5.0, shellGroup);

  // 南牆（Z = +7.35）：預留主入口 DW 140 (X ∈ [-4.5, -3.1])
  // 可在鳥瞰模式下隱藏/降低成矮牆，看房模式顯示玻璃與門框
  box(4.5, 2.9, T, mat.wall, -6.75, 1.45, halfD, shellFullWalls);
  box(12.1, 2.9, T, mat.wall, 2.95, 1.45, halfD, shellFullWalls);
  // 主入口玻璃門框與門楣
  box(1.4, 0.6, T, mat.wall, -3.8, 2.6, halfD, shellFullWalls);
  box(0.08, 2.3, 0.14, mat.blackFrame, -4.5, 1.15, halfD, shellFullWalls);
  box(0.08, 2.3, 0.14, mat.blackFrame, -3.1, 1.15, halfD, shellFullWalls);
  // 敞開式雙開玻璃門扇示意
  const entryDoorLeaf = new THREE.Group();
  entryDoorLeaf.position.set(-4.5, 0, halfD);
  entryDoorLeaf.rotation.y = Math.PI * 0.42;
  box(0.95, 2.24, 0.04, mat.glass, 0.475, 1.12, 0, entryDoorLeaf, false, false);
  box(0.95, 0.06, 0.06, mat.blackFrame, 0.475, 2.24, 0, entryDoorLeaf);
  shellFullWalls.add(entryDoorLeaf);

  // 低矮南牆基底（鳥瞰時仍能看出主入口位置）
  box(4.5, 0.28, T, mat.wallCap, -6.75, 0.14, halfD, shellGroup);
  box(12.1, 0.28, T, mat.wallCap, 2.95, 0.14, halfD, shellGroup);
  shellGroup.add(shellFullWalls);

  // 天花線型 LED 燈條與結構梁（預設關閉於正交俯視，可切換）
  for (const lz of [-5.2, -1.6, 1.8, 5.2]) {
    box(SITE.width - 1.2, 0.08, 0.14, mat.darkMetal, 0, H - 0.12, lz, ceilingGroup, false, false);
    box(SITE.width - 1.6, 0.03, 0.08, mat.ledStrip, 0, H - 0.17, lz, ceilingGroup, false, false);
  }
  for (const lx of [-6.0, -2.0, 2.0, 6.0]) {
    box(0.12, 0.16, SITE.depth - 0.6, mat.wallCap, lx, H - 0.08, 0, ceilingGroup, false, false);
  }
  ceilingGroup.visible = false; // 預設剖切無遮擋，方便鳥瞰；看房可開啟

  // === 人行動線 (藍色實線通道，嚴格 y = 0.015 平貼，零重疊) ===
  const pathsGroup = new THREE.Group();
  pathsGroup.name = 'PedestrianPaths';
  scene.add(pathsGroup);
  const addPathStrip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat.bluePath);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    pathsGroup.add(m);
  };
  addPathStrip(0.95, 3.3, -3.8, 5.6);
  addPathStrip(12.6, 0.88, 1.2, 3.65);
  addPathStrip(0.84, 6.75, 4.78, -0.05);
  addPathStrip(9.6, 0.78, -0.4, -3.35);

  // === Zone 08: AMR 測試環道 (8.40 × 5.10 m 黃色虛線，y = 0.028) ===
  const z08 = getZoneGroup('08');
  const loop = SITE.amrLoop;
  const loopPts = buildRoundedRectPoints(loop.x0, loop.x1, loop.z0, loop.z1, loop.cornerRadius, 0.028);
  const amrCurve = new THREE.CatmullRomCurve3(loopPts.slice(0, -1), true, 'centripetal', 0.25);
  animState.amrCurve = amrCurve;

  const trackLineGeo = new THREE.BufferGeometry().setFromPoints(amrCurve.getPoints(160));
  const trackLine = new THREE.Line(
    trackLineGeo,
    new THREE.LineDashedMaterial({ color: 0xe0a512, dashSize: 0.35, gapSize: 0.22, linewidth: 2 })
  );
  trackLine.computeLineDistances();
  z08.add(trackLine);

  // 內外輔助細線
  const innerPts = buildRoundedRectPoints(loop.x0 + 0.34, loop.x1 - 0.34, loop.z0 + 0.34, loop.z1 - 0.34, Math.max(0.4, loop.cornerRadius - 0.34), 0.024);
  const outerPts = buildRoundedRectPoints(loop.x0 - 0.34, loop.x1 + 0.34, loop.z0 - 0.34, loop.z1 + 0.34, loop.cornerRadius + 0.34, 0.024);
  for (const pts of [innerPts, outerPts]) {
    z08.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xe5b842, transparent: true, opacity: 0.38 })
    ));
  }

  // 2 台移動機器人 (AMR)
  const makeAMR = (offsetT) => {
    const amr = new THREE.Group();
    box(0.76, 0.22, 0.56, mat.darkMetal, 0, 0.14, 0, amr);
    box(0.78, 0.04, 0.58, mat.safetyYellow, 0, 0.09, 0, amr);
    box(0.56, 0.22, 0.42, mat.blueBin, 0, 0.36, 0, amr);
    // 光達塔
    const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 16), mat.blackFrame);
    lidar.position.set(0.28, 0.29, 0);
    amr.add(lidar);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 12), mat.greenLed);
    beacon.position.set(-0.28, 0.27, 0);
    amr.add(beacon);
    for (const [wx, wz] of [[-0.22, 0.27], [0.22, 0.27], [-0.22, -0.27], [0.22, -0.27]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), mat.blackFrame);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.07, wz);
      amr.add(wheel);
    }
    z08.add(amr);
    animState.amrs.push({ group: amr, offset: offsetT });
  };
  makeAMR(0.0);
  makeAMR(0.5);

  // === Zone 01: 對外展示區 (3.90 × 3.20 m) ===
  const z01 = getZoneGroup('01');
  // 右側隔間牆 + 1.00 m 門洞 (DW 100)
  box(0.12, 3.0, 1.1, mat.wall, -4.85, 1.5, 4.5, z01);
  box(0.12, 3.0, 1.1, mat.wall, -4.85, 1.5, 6.6, z01);
  box(0.12, 0.8, 1.0, mat.wall, -4.85, 2.6, 5.55, z01);
  box(0.12, 0.14, 1.0, mat.blackFrame, -4.85, 2.2, 5.55, z01);
  // 北側玻璃隔間
  box(3.9, 2.9, 0.05, mat.glass, -6.8, 1.45, 3.95, z01, false, false);
  // 溫潤木格柵背牆
  box(3.7, 3.1, 0.08, mat.woodSlat, -6.85, 1.55, 7.05, z01);
  // 懸浮展示櫃 (2.65 × 0.50 m) + 下方暖色燈帶
  box(2.65, 0.52, 0.5, mat.whiteCabinet, -6.85, 0.62, 6.72, z01);
  box(2.45, 0.03, 0.04, mat.warmLed, -6.85, 0.35, 6.52, z01, false, false);
  // 大型數位孿生雙臂展示牆
  box(2.55, 1.48, 0.07, mat.blackFrame, -6.85, 1.72, 6.97, z01);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 1.37), mat.screenGlow);
  screenMesh.position.set(-6.85, 1.72, 6.93);
  screenMesh.rotation.y = Math.PI;
  z01.add(screenMesh);
  // 展示櫃上方小型機器人縮尺模型
  const miniArm = createRobotArm(0.45, mat.robotWhite, mat.robotJoint, mat.tealAccent);
  miniArm.root.position.set(-7.65, 0.88, 6.72);
  z01.add(miniArm.root);
  animState.robots.push({ ...miniArm, phase: 0.4, amp: 0.25 });

  // === Zone 02: 模擬訓練區 (10 席 = 5 排 × 2 席，每席 1.40 × 1.00 m) ===
  const z02 = getZoneGroup('02');
  for (let row = 0; row < 5; row++) {
    const rz = -5.4 + row * 1.7;
    for (let col = 0; col < 2; col++) {
      const rx = col === 0 ? -8.0 : -6.3;
      // 淺木工作桌 (1.40 × 1.00 m 方向沿 Z 調整緊湊比例)
      box(1.25, 0.05, 0.72, mat.woodLight, rx, 0.74, rz, z02);
      for (const lx of [-0.54, 0.54]) {
        for (const lz of [-0.28, 0.28]) {
          box(0.04, 0.72, 0.04, mat.darkMetal, rx + lx, 0.36, rz + lz, z02);
        }
      }
      // 雙螢幕
      for (const mx of [-0.26, 0.26]) {
        box(0.44, 0.28, 0.03, mat.blackFrame, rx + mx, 1.02, rz - 0.19, z02);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.24), mat.simScreen);
        scr.position.set(rx + mx, 1.02, rz - 0.172);
        z02.add(scr);
        box(0.04, 0.16, 0.04, mat.blackFrame, rx + mx, 0.82, rz - 0.2, z02);
      }
      // 人體工學網椅
      const ch = new THREE.Group();
      ch.position.set(rx, 0, rz + 0.52);
      box(0.44, 0.06, 0.44, mat.blackFrame, 0, 0.46, 0, ch);
      box(0.42, 0.48, 0.05, mat.darkMetal, 0, 0.74, 0.2, ch);
      box(0.06, 0.44, 0.06, mat.alum, 0, 0.22, 0, ch);
      box(0.46, 0.04, 0.06, mat.blackFrame, 0, 0.04, 0, ch);
      box(0.06, 0.04, 0.46, mat.blackFrame, 0, 0.04, 0, ch);
      z02.add(ch);
    }
  }
  // 右側收納高櫃
  box(0.42, 2.1, 6.2, mat.whiteCabinet, -5.32, 1.05, -2.0, z02);
  box(0.43, 0.06, 6.2, mat.woodLight, -5.32, 2.12, -2.0, z02);

  // === 共用：作業半徑虛線圓 ===
  const addReachCircle = (parent, x, z, radius = 1.17) => {
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push(new THREE.Vector3(x + Math.cos(a) * radius, 0.028, z + Math.sin(a) * radius));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0x0d9488, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.65 })
    );
    line.computeLineDistances();
    parent.add(line);
  };

  // === 共用：鋁擠型採集工站 (1.70 × 1.70 m) ===
  const makeCaptureCell = (parent, cx, cz, isDual, phaseOffset) => {
    const W = 1.7, D = 1.7, tableH = 0.86;
    // 桌面（雙臂用光學麵包板）
    box(W, 0.06, D, isDual ? mat.breadboard : mat.alum, cx, tableH, cz, parent);
    // 桌腳 + 下層機箱
    for (const sx of [-0.79, 0.79]) {
      for (const sz of [-0.79, 0.79]) {
        box(0.06, tableH, 0.06, mat.alum, cx + sx, tableH / 2, cz + sz, parent);
      }
    }
    box(0.55, 0.42, 0.58, mat.darkMetal, cx - 0.35, 0.36, cz, parent);
    box(0.55, 0.42, 0.58, mat.darkMetal, cx + 0.35, 0.36, cz, parent);
    // 上方黑框相機龍門架
    for (const sx of [-0.79, 0.79]) {
      box(0.05, 1.38, 0.05, mat.blackFrame, cx + sx, tableH + 0.69, cz - 0.75, parent);
      box(0.05, 1.38, 0.05, mat.blackFrame, cx + sx, tableH + 0.69, cz + 0.75, parent);
      box(0.05, 0.05, D, mat.blackFrame, cx + sx, tableH + 1.38, cz, parent);
    }
    box(W, 0.05, 0.05, mat.blackFrame, cx, tableH + 1.38, cz, parent);
    // 上方 RGB-D 深度相機
    const camOffsets = isDual ? [-0.28, 0.28] : [0];
    for (const ox of camOffsets) {
      box(0.14, 0.07, 0.08, mat.blackFrame, cx + ox, tableH + 1.3, cz, parent);
      box(0.05, 0.04, 0.03, mat.tealAccent, cx + ox, tableH + 1.28, cz + 0.045, parent);
    }
    // 機械手臂
    if (isDual) {
      const aL = createRobotArm(0.88, mat.robotWhite, mat.robotJoint, mat.tealAccent);
      aL.root.position.set(cx - 0.52, tableH + 0.03, cz);
      aL.root.rotation.y = Math.PI / 2;
      parent.add(aL.root);
      const aR = createRobotArm(0.88, mat.robotWhite, mat.robotJoint, mat.tealAccent);
      aR.root.position.set(cx + 0.52, tableH + 0.03, cz);
      aR.root.rotation.y = -Math.PI / 2;
      parent.add(aR.root);
      animState.robots.push({ ...aL, phase: phaseOffset, amp: 0.28 });
      animState.robots.push({ ...aR, phase: phaseOffset + Math.PI, amp: 0.28 });
      // 中央協同工件
      box(0.24, 0.14, 0.22, mat.woodLight, cx, tableH + 0.1, cz, parent);
    } else {
      const arm = createRobotArm(0.95, mat.robotWhite, mat.robotJoint, mat.tealAccent);
      arm.root.position.set(cx, tableH + 0.03, cz - 0.25);
      parent.add(arm.root);
      animState.robots.push({ ...arm, phase: phaseOffset, amp: 0.34 });
      box(0.18, 0.12, 0.18, mat.safetyYellow, cx + 0.22, tableH + 0.09, cz + 0.22, parent);
    }
    addReachCircle(parent, cx, cz, 1.17);
  };

  // === Zone 03: 單臂資料採集區 ===
  const z03 = getZoneGroup('03');
  makeCaptureCell(z03, -3.75, -5.55, false, 0.0);
  makeCaptureCell(z03, -1.55, -5.55, false, 1.6);

  // === Zone 04: 雙臂操作區（中心距 2.50 m）===
  const z04 = getZoneGroup('04');
  makeCaptureCell(z04, 0.95, -5.55, true, 0.8);
  makeCaptureCell(z04, 3.45, -5.55, true, 2.2);

  // === Zone 05: 伺服器機房 (4.20 × 2.80 m) ===
  const z05 = getZoneGroup('05');
  // 高架地板
  box(4.2, 0.08, 2.8, mat.raisedFloor, 6.7, 0.04, -5.7, z05);
  // 隔間牆 + 1.00 m 門洞 (DW 100) + 前側玻璃
  box(0.14, 3.0, 1.6, mat.wall, 4.6, 1.5, -6.3, z05);
  box(0.14, 3.0, 0.3, mat.wall, 4.6, 1.5, -4.45, z05);
  box(0.14, 0.8, 1.0, mat.wall, 4.6, 2.6, -5.1, z05);
  box(4.2, 2.9, 0.05, mat.glass, 6.7, 1.45, -4.3, z05, false, false);
  // 木格柵點綴牆
  box(0.08, 2.95, 2.6, mat.woodSlat, 8.75, 1.48, -5.7, z05);
  // 三座打孔機櫃 (OVX Rack + UPS, GPU 2, GPU 3)
  const rackXs = [5.55, 6.65, 7.75];
  for (let i = 0; i < rackXs.length; i++) {
    const rx = rackXs[i];
    box(0.84, 2.25, 1.05, mat.blackFrame, rx, 1.2, -6.48, z05);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 2.12), mat.rackFront);
    front.position.set(rx, 1.2, -5.945);
    z05.add(front);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.02), i === 0 ? mat.amberLed : mat.greenLed);
    led.position.set(rx, 2.15, -5.94);
    z05.add(led);
    animState.rackLeds.push(led);
  }
  // 上方藍/黃纜線槽
  box(3.4, 0.08, 0.38, mat.darkMetal, 6.65, 2.62, -6.2, z05);
  box(3.2, 0.04, 0.08, mat.blueBin, 6.65, 2.68, -6.12, z05);
  box(3.2, 0.04, 0.08, mat.safetyYellow, 6.65, 2.68, -6.28, z05);

  // === 共用：基準工站 A & B (2.60 × 2.70 m，中心距 3.35 m) ===
  const makeBenchmarkCell = (parent, cx, cz, isB, phaseOffset) => {
    const W = 2.6, D = 2.7, Hcell = 2.35;
    // 鋁擠型安全護欄框
    for (const sx of [-W / 2, W / 2]) {
      for (const sz of [-D / 2, D / 2]) {
        box(0.06, Hcell, 0.06, mat.alum, cx + sx, Hcell / 2, cz + sz, parent);
      }
      box(0.05, 0.05, D, mat.alum, cx + sx, Hcell, cz, parent);
      box(0.04, 1.9, D - 0.14, mat.glassClear, cx + sx, 1.15, cz, parent, false, false);
    }
    for (const sz of [-D / 2, D / 2]) {
      box(W, 0.05, 0.05, mat.alum, cx, Hcell, cz + sz, parent);
      box(W - 0.14, 1.9, 0.04, mat.glassClear, cx, 1.15, cz + sz, parent, false, false);
    }
    // 上方相機橫桿
    box(W, 0.06, 0.06, mat.blackFrame, cx, Hcell - 0.05, cz, parent);
    for (const ox of isB ? [-0.45, 0.45] : [0]) {
      box(0.14, 0.08, 0.09, mat.blackFrame, cx + ox, Hcell - 0.15, cz, parent);
      box(0.06, 0.05, 0.04, mat.tealAccent, cx + ox, Hcell - 0.16, cz + 0.05, parent);
    }
    // 急停按鈕 + 三色狀態警示燈柱
    box(0.04, 1.45, 0.04, mat.blackFrame, cx + W / 2 + 0.02, 1.85, cz + D / 2 - 0.04, parent);
    const stackR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 12), mat.redStop);
    stackR.position.set(cx + W / 2 + 0.02, 2.7, cz + D / 2 - 0.04);
    parent.add(stackR);
    const stackG = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 12), mat.greenLed);
    stackG.position.set(cx + W / 2 + 0.02, 2.58, cz + D / 2 - 0.04);
    parent.add(stackG);
    box(0.1, 0.12, 0.08, mat.safetyYellow, cx + W / 2 + 0.06, 1.15, cz + D / 2 - 0.06, parent);

    // 底座機械手臂 + 雙側可換治具台
    box(0.46, 0.82, 0.46, mat.darkMetal, cx, 0.41, cz - 0.1, parent);
    const arm = createRobotArm(1.02, mat.robotWhite, mat.robotJoint, mat.tealAccent);
    arm.root.position.set(cx, 0.82, cz - 0.1);
    parent.add(arm.root);
    animState.robots.push({ ...arm, phase: phaseOffset, amp: 0.35 });

    for (const side of [-1, 1]) {
      box(0.68, 0.78, 0.92, mat.alum, cx + side * 0.74, 0.39, cz + 0.18, parent);
      box(0.72, 0.06, 0.96, mat.breadboard, cx + side * 0.74, 0.8, cz + 0.18, parent);
      box(0.22, 0.09, 0.22, isB ? mat.tealAccent : mat.woodLight, cx + side * 0.74, 0.88, cz + 0.15, parent);
    }
  };

  makeBenchmarkCell(getZoneGroup('06'), -1.675, -0.15, false, 0.2);
  makeBenchmarkCell(getZoneGroup('07'), 1.675, -0.15, true, 1.9);

  // === Zone 09: 人形機器人測試區 (3.30 × 5.80 m) ===
  const z09 = getZoneGroup('09');
  // 黃色地坪安全框線（嚴格位於 y = 0.022，高於藍色人行動線與區墊）
  const hEdges = [
    [3.3, 0.012, 0.12, 7.1, 0.022, -2.85],
    [3.3, 0.012, 0.12, 7.1, 0.022, 2.95],
    [0.12, 0.012, 5.8, 5.45, 0.022, 0.05],
    [0.12, 0.012, 5.8, 8.75, 0.022, 0.05]
  ];
  for (const [w, h, d, x, y, z] of hEdges) box(w, h, d, mat.safetyYellow, x, y, z, z09, false, true);

  // 透明安全圍欄
  box(0.04, 1.85, 5.7, mat.glassClear, 5.45, 0.93, 0.05, z09, false, false);
  box(3.2, 1.85, 0.04, mat.glassClear, 7.1, 0.93, -2.85, z09, false, false);
  box(3.2, 1.85, 0.04, mat.glassClear, 7.1, 0.93, 2.95, z09, false, false);
  for (const pz of [-2.85, 0.05, 2.95]) {
    box(0.08, 3.2, 0.08, mat.safetyYellow, 5.55, 1.6, pz, z09);
    box(0.08, 3.2, 0.08, mat.safetyYellow, 8.65, 1.6, pz, z09);
    box(3.18, 0.16, 0.12, mat.safetyYellow, 7.1, 3.16, pz, z09);
  }
  box(0.14, 0.16, 5.85, mat.safetyYellow, 7.1, 3.16, 0.05, z09);

  // 2 台人形機器人並排測試 + 防墜吊掛安全帶
  const makeHumanoid = (hx, hz, phase) => {
    const hum = new THREE.Group();
    hum.position.set(hx, 0, hz);
    // 雙腿
    for (const lx of [-0.12, 0.12]) {
      box(0.11, 0.8, 0.12, mat.humanoidBody, lx, 0.44, 0, hum);
      box(0.13, 0.06, 0.24, mat.darkMetal, lx, 0.03, 0.04, hum);
    }
    // 骨盆 + 軀幹
    box(0.38, 0.18, 0.2, mat.darkMetal, 0, 0.91, 0, hum);
    box(0.42, 0.48, 0.24, mat.humanoidBody, 0, 1.24, 0, hum);
    // 胸前光條
    box(0.22, 0.04, 0.02, mat.tealAccent, 0, 1.32, 0.13, hum);
    // 頭部 + 黑色面罩
    box(0.2, 0.22, 0.21, mat.humanoidBody, 0, 1.62, 0, hum);
    box(0.18, 0.09, 0.04, mat.blackFrame, 0, 1.64, 0.1, hum);
    // 雙臂
    const armL = new THREE.Group();
    armL.position.set(-0.27, 1.42, 0);
    box(0.09, 0.56, 0.1, mat.humanoidBody, 0, -0.26, 0, armL);
    hum.add(armL);
    const armR = new THREE.Group();
    armR.position.set(0.27, 1.42, 0);
    box(0.09, 0.56, 0.1, mat.humanoidBody, 0, -0.26, 0, armR);
    hum.add(armR);
    z09.add(hum);
    // 防墜吊繩
    box(0.025, 1.65, 0.025, mat.safetyYellow, hx, 2.32, hz, z09, false, false);
    animState.humanoids.push({ group: hum, armL, armR, phase });
  };
  makeHumanoid(6.55, -0.2, 0.0);
  makeHumanoid(7.65, -0.2, 1.4);

  // 外側監控工程師桌
  box(0.6, 0.04, 1.15, mat.woodLight, 4.98, 0.74, 2.15, z09);
  box(0.05, 0.72, 1.05, mat.darkMetal, 4.98, 0.36, 2.15, z09);
  box(0.04, 0.28, 0.46, mat.blackFrame, 5.15, 0.98, 2.15, z09);

  // === Zone 10: 量測校正區 (3.45 × 1.40 m) ===
  const z10 = getZoneGroup('10');
  box(3.45, 0.08, 1.4, mat.darkMetal, -0.575, 0.86, 6.4, z10);
  box(3.35, 0.82, 1.24, mat.alum, -0.575, 0.41, 6.4, z10);
  // 抽屜分縫
  for (const dx of [-1.75, -0.95, -0.15, 0.65]) {
    box(0.03, 0.76, 1.28, mat.darkMetal, dx, 0.41, 6.4, z10);
  }
  // 花崗岩精密平台 + 高度規
  box(0.75, 0.14, 0.62, mat.granite, -1.55, 0.97, 6.42, z10);
  box(0.06, 0.48, 0.06, mat.alum, -1.42, 1.28, 6.32, z10);
  box(0.18, 0.06, 0.12, mat.redStop, -1.42, 1.38, 6.42, z10);
  // 棋盤格校正板
  const cbStand = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.48, 0.03), mat.checkerboard);
  cbStand.position.set(-0.48, 1.22, 6.52);
  cbStand.rotation.x = -0.18;
  z10.add(cbStand);
  // 三腳架雷射光學追蹤儀
  const tr = new THREE.Group();
  tr.position.set(0.55, 0.9, 6.25);
  box(0.18, 0.24, 0.18, mat.safetyYellow, 0, 0.42, 0, tr);
  box(0.12, 0.12, 0.12, mat.blackFrame, 0, 0.56, 0, tr);
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 8), mat.darkMetal);
    const a = (i / 3) * Math.PI * 2;
    leg.position.set(Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.12);
    leg.rotation.z = Math.cos(a) * 0.42;
    leg.rotation.x = -Math.sin(a) * 0.42;
    tr.add(leg);
  }
  z10.add(tr);

  // === Zone 11: 3D 掃描區 (2.00 × 2.00 m 四柱環繞相機 + 電動轉台) ===
  const z11 = getZoneGroup('11');
  const sx = 3.05, sz = 6.1;
  for (const ox of [-0.95, 0.95]) {
    for (const oz of [-0.95, 0.95]) {
      box(0.06, 2.35, 0.06, mat.blackFrame, sx + ox, 1.175, sz + oz, z11);
      // 上/下多角度光學掃描頭
      for (const cy of [0.92, 1.78]) {
        const cam = box(0.14, 0.09, 0.1, mat.darkMetal, sx + ox * 0.85, cy, sz + oz * 0.85, z11);
        cam.lookAt(sx, 0.95, sz);
      }
    }
  }
  box(1.96, 0.05, 0.05, mat.blackFrame, sx, 2.35, sz - 0.95, z11);
  box(1.96, 0.05, 0.05, mat.blackFrame, sx, 2.35, sz + 0.95, z11);
  box(0.05, 0.05, 1.96, mat.blackFrame, sx - 0.95, 2.35, sz, z11);
  box(0.05, 0.05, 1.96, mat.blackFrame, sx + 0.95, 2.35, sz, z11);

  // 電動圓盤轉台 + 金屬鑄件
  const ttBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.62, 24), mat.darkMetal);
  ttBase.position.set(sx, 0.31, sz);
  z11.add(ttBase);
  const turntable = new THREE.Group();
  turntable.position.set(sx, 0.64, sz);
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 28), mat.alum);
  platter.castShadow = true;
  turntable.add(platter);
  const casting = new THREE.Mesh(new THREE.TorusKnotGeometry(0.18, 0.06, 64, 12), mat.alum);
  casting.position.y = 0.28;
  casting.castShadow = true;
  turntable.add(casting);
  z11.add(turntable);
  animState.turntable = turntable;

  const scanRing = new THREE.Mesh(
    new THREE.RingGeometry(0.52, 0.58, 36),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.position.set(sx, 0.85, sz);
  z11.add(scanRing);
  animState.scanRing = scanRing;

  // === Zone 12: 收納充電區 (2.80 × 1.40 m) ===
  const z12 = getZoneGroup('12');
  // 開放式鋼製層架 + 藍色零件盒 / 透明箱
  box(0.95, 1.95, 0.56, mat.alum, 6.45, 0.975, 6.72, z12);
  for (let sh = 0; sh < 4; sh++) {
    const sy = 0.25 + sh * 0.45;
    box(0.92, 0.03, 0.58, mat.darkMetal, 6.45, sy, 6.72, z12);
    for (let bi = -1; bi <= 1; bi++) {
      box(0.24, 0.18, 0.36, sh % 2 === 0 ? mat.blueBin : mat.clearBox, 6.45 + bi * 0.29, sy + 0.11, 6.72, z12);
    }
  }
  // 黃色 AMR 地坪回充區（嚴格分層：外框頂面 0.022，內墊頂面 0.027）
  box(0.86, 0.012, 0.92, mat.safetyYellow, 7.45, 0.016, 6.45, z12, false, true);
  box(0.72, 0.012, 0.78, mat.floor, 7.45, 0.021, 6.45, z12, false, true);
  box(0.54, 0.34, 0.16, mat.darkMetal, 7.45, 0.17, 6.95, z12);
  box(0.18, 0.04, 0.03, mat.greenLed, 7.45, 0.28, 6.86, z12);
  // 雙門通風電池充電櫃
  box(0.82, 1.92, 0.58, mat.darkMetal, 8.32, 0.96, 6.72, z12);
  box(0.03, 1.75, 0.03, mat.alum, 8.32, 0.96, 6.42, z12);
  box(0.66, 0.06, 0.03, mat.amberLed, 8.32, 1.78, 6.42, z12);

  // === A-01 CAD 尺寸線群組（可切換） ===
  const dimsGroup = new THREE.Group();
  dimsGroup.name = 'CAD_Dimensions';
  dimsGroup.visible = false;
  const dimMat = new THREE.LineBasicMaterial({ color: 0x1e3a4c });
  const addDimLine = (pts) => {
    dimsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p))), dimMat));
  };
  // 南側總寬 18.00 m
  addDimLine([[-9, 0.05, 8.4], [9, 0.05, 8.4]]);
  addDimLine([[-9, 0.05, 7.55], [-9, 0.05, 8.7]]);
  addDimLine([[9, 0.05, 7.55], [9, 0.05, 8.7]]);
  // 西側總深 14.70 m
  addDimLine([[-10.1, 0.05, -7.35], [-10.1, 0.05, 7.35]]);
  addDimLine([[-9.2, 0.05, -7.35], [-10.4, 0.05, -7.35]]);
  addDimLine([[-9.2, 0.05, 7.35], [-10.4, 0.05, 7.35]]);
  scene.add(dimsGroup);

  // 更新動畫回呼
  function updateAnimation(t) {
    // 1. AMR 沿 8.40 × 5.10 m 黃色虛線環道動態行駛
    if (animState.amrCurve) {
      const speed = 0.048;
      for (const a of animState.amrs) {
        const u = (a.offset + t * speed) % 1;
        const pos = animState.amrCurve.getPointAt(u);
        const tan = animState.amrCurve.getTangentAt(u);
        a.group.position.set(pos.x, 0, pos.z);
        a.group.rotation.y = Math.atan2(tan.x, tan.z) - Math.PI / 2;
      }
    }
    // 2. 各區機械手臂柔順動作
    for (const r of animState.robots) {
      const p = t * 1.15 + r.phase;
      r.turret.rotation.y = Math.sin(p * 0.7) * r.amp;
      r.upperPivot.rotation.z = -0.32 + Math.sin(p) * 0.22;
      r.forePivot.rotation.z = 0.68 + Math.cos(p * 1.2) * 0.26;
    }
    // 3. 3D 掃描區電動轉台與雷射環
    if (animState.turntable) animState.turntable.rotation.y = t * 0.85;
    if (animState.scanRing) {
      animState.scanRing.position.y = 0.72 + (Math.sin(t * 2.1) * 0.5 + 0.5) * 0.62;
    }
    // 4. 人形機器人細微平衡擺動
    for (const h of animState.humanoids) {
      const p = t * 1.4 + h.phase;
      h.group.position.y = Math.abs(Math.sin(p * 0.8)) * 0.015;
      h.armL.rotation.x = Math.sin(p) * 0.14;
      h.armR.rotation.x = -Math.sin(p) * 0.14;
    }
  }

  function setCutawayMode(isCutaway) {
    shellFullWalls.visible = !isCutaway;
    shellHighTop.visible = !isCutaway;
  }

  function applyZoneIsolation(selectedId, isolated) {
    for (const [id, g] of zoneGroups) {
      g.visible = !isolated || id === selectedId;
    }
  }

  // 預設啟動時為剖切鳥瞰模式（方便一眼看清 12 區全貌）
  setCutawayMode(true);
  updateAnimation(0);

  return {
    scene,
    zoneGroups,
    dimsGroup,
    ceilingGroup,
    setCutawayMode,
    applyZoneIsolation,
    updateAnimation
  };
}
