import {prepareAtlas} from './indirect-atlas.js';
import * as THREE from 'three';
import { RGBELoader } from './vendor/RGBELoader.js';
import { equipmentBox, photographicSurfaces, subtleFloorReflection, microMaterials } from './realism.js';
import {workcellDetails,benchmarkDetails,rackFrontDetails,amrDetails,humanoidDetails,batchDetails} from './equipment-detail.js';
import { SITE, ZONES } from './data/layout-80ping.js';
import { loadUR10eAssets, createUR10eInstance } from './ur10e-loader.js';
import {
  addTSlotProfile,
  addIBeam,
  addBoltedPedestalAdapter,
  addNameplate,
  addHMIPanel,
  addRGBDCameraPod,
  addCableBundle,
  createMachinedGearboxWorkpiece,
  buildCeilingUtilities
} from './detail-kit.js';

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
  // 1. 溫潤拋光淺灰微水泥地坪（對齊 PPTX 室內渲染主調）
  const concreteColor = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c4c0b9';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 182 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgba(${v + 2},${v},${v - 4},0.20)`;
      ctx.fillRect(x, y, 2 + Math.random() * 5, 2 + Math.random() * 5);
    }
  }, { repeat: [6, 5] });

  // 1b. 模組化建築牆板（對齊 PPTX 淺暖白板材與細緻垂直/水平接縫）
  const wallPanel = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eae8e3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(130, 128, 122, 0.34)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, h * 0.62); ctx.lineTo(w, h * 0.62); ctx.stroke();
  }, { repeat: [5, 1] });

  // 1c. 溫潤胡桃木護牆板 / 櫥櫃木紋
  const walnutWood = makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b6443';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const y = Math.random() * h;
      const alpha = 0.06 + Math.random() * 0.1;
      ctx.fillStyle = i % 2 === 0 ? `rgba(55,34,18,${alpha})` : `rgba(182,138,96,${alpha})`;
      ctx.fillRect(0, y, w, 1 + Math.random() * 3);
    }
    ctx.strokeStyle = 'rgba(50,30,15,0.22)';
    ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
  }, { repeat: [3, 1] });

  const concreteRough = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8b8b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 105 + Math.floor(Math.random() * 68);
      ctx.fillStyle = `rgba(${v},${v},${v},0.3)`;
      ctx.fillRect(x, y, 3, 3);
    }
  }, { repeat: [6, 5], colorSpace: THREE.NoColorSpace });

  // 2. 溫潤木格柵（Albedo + Roughness + Bump，產生真實凹凸光澤）
  const woodSlat = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2d2016';
    ctx.fillRect(0, 0, w, h);
    const slats = 14;
    const step = w / slats;
    for (let i = 0; i < slats; i++) {
      const x = i * step + 4;
      const sw = step - 8;
      const grad = ctx.createLinearGradient(x, 0, x + sw, 0);
      grad.addColorStop(0, '#8d633d');
      grad.addColorStop(0.28, '#bf9363');
      grad.addColorStop(0.7, '#b58654');
      grad.addColorStop(1, '#7a5230');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, sw, h);
      // 木紋細絲
      ctx.fillStyle = 'rgba(70,42,18,0.12)';
      for (let g = 0; g < 18; g++) {
        ctx.fillRect(x + Math.random() * sw, 0, 1 + Math.random() * 2, h);
      }
    }
  }, { repeat: [2, 1] });

  const woodBump = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, w, h);
    const slats = 14;
    const step = w / slats;
    for (let i = 0; i < slats; i++) {
      ctx.fillStyle = '#e5e5e5';
      ctx.fillRect(i * step + 2, 0, step - 4, h);
    }
  }, { repeat: [2, 1], colorSpace: THREE.NoColorSpace });

  // 3. 拉絲鋁合金微紋理 Roughness / Bump
  const brushedAlum = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6c6c6c';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const v = 90 + Math.floor(Math.random() * 52);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, w, 1);
    }
  }, { repeat: [2, 2], colorSpace: THREE.NoColorSpace });

  // 4. 光學麵包板孔陣（含金屬倒角環）
  const breadboard = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2d333a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 16; y < h; y += 24) {
      for (let x = 16; x < w; x += 24) {
        ctx.fillStyle = '#47515c';
        ctx.beginPath(); ctx.arc(x, y, 4.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111519';
        ctx.beginPath(); ctx.arc(x, y, 3.0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, { repeat: [2, 2] });

  // 5. 伺服器打孔機櫃面板（含網格細節、品牌字樣與高對比 LED）
  const rackFront = makeCanvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#151b22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#33414e';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    for (let u = 0; u < 20; u++) {
      const y = 36 + u * 47;
      ctx.fillStyle = u % 3 === 0 ? '#202933' : '#11161c';
      ctx.fillRect(30, y, w - 60, 36);
      ctx.strokeStyle = '#2b3642';
      ctx.lineWidth = 2;
      ctx.strokeRect(30, y, w - 60, 36);
      // 散熱孔紋理
      ctx.fillStyle = '#090c10';
      for (let px = 46; px < w - 110; px += 18) {
        ctx.fillRect(px, y + 8, 9, 20);
      }
      // 狀態 LED
      ctx.fillStyle = u % 4 === 0 ? '#00f5d4' : (u % 6 === 0 ? '#38bdf8' : '#4ade80');
      ctx.fillRect(w - 82, y + 12, 12, 10);
      ctx.fillStyle = u % 5 === 0 ? '#fbbf24' : '#3b82f6';
      ctx.fillRect(w - 58, y + 12, 8, 10);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('NVIDIA OVX / GPU NODE', 36, h - 22);
  });

  // 6. 高架地板孔紋（高解析度）
  const raisedFloor = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4c5660';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2e363e';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeRect(w / 2, 0, 2, h);
    ctx.strokeRect(0, h / 2, w, 2);
    ctx.fillStyle = '#22282f';
    for (let y = 32; y < h; y += 28) {
      for (let x = 32; x < w; x += 28) {
        if ((x > 224 && x < 288) || (y > 224 && y < 288)) continue;
        ctx.fillRect(x, y, 8, 8);
      }
    }
  }, { repeat: [3, 2] });

  // 7. 棋盤格校正標靶
  const checkerboard = makeCanvasTexture(512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    const cols = 10, rows = 7;
    const cw = (w - 48) / cols, ch = (h - 48) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#0f1419' : '#f8fafc';
        ctx.fillRect(24 + c * cw, 24 + r * ch, cw, ch);
      }
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  // 8. 對外展示牆數位孿生 UI 畫面
  const showcaseScreen = makeCanvasTexture(1024, 576, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#071624');
    bg.addColorStop(0.5, '#0b2d44');
    bg.addColorStop(1, '#06131f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56, 208, 224, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 14; i++) {
      const y = 370 + i * 16;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath(); ctx.moveTo(w / 2 + i * 52, 370); ctx.lineTo(w / 2 + i * 130, h); ctx.stroke();
    }
    const glow = ctx.createRadialGradient(w / 2, 330, 30, w / 2, 330, 300);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.38)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const drawArm = (sx, dir) => {
      ctx.save();
      ctx.strokeStyle = '#eaf6ff';
      ctx.lineWidth = 24;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(sx, 412); ctx.lineTo(sx + dir * 24, 282); ctx.lineTo(sx + dir * 132, 182); ctx.lineTo(sx + dir * 198, 250);
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      for (const [x, y] of [[sx, 412], [sx + dir * 24, 282], [sx + dir * 132, 182], [sx + dir * 198, 250]]) {
        ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    drawArm(245, 1); drawArm(779, -1);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.fillRect(w / 2 - 64, 305, 128, 86);
    ctx.strokeRect(w / 2 - 64, 305, 128, 86);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 28px Inter, "Microsoft JhengHei", sans-serif';
    ctx.fillText('PHYSICAL AI  ·  DIGITAL TWIN', 48, 66);
    ctx.fillStyle = 'rgba(226, 244, 255, 0.88)';
    ctx.font = '20px Inter, "Microsoft JhengHei", sans-serif';
    ctx.fillText('R2S2R 雙臂協同操作即時模擬  |  80 坪標準訓練單元', 48, 102);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
    ctx.strokeRect(44, 42, 936, 492);
    ctx.fillStyle = 'rgba(8, 145, 178, 0.35)';
    ctx.fillRect(720, 462, 230, 46);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('SYNC: 10 Hz  OK', 744, 492);
  });

  // 9. 模擬工程師螢幕 UI
  const simMonitor = makeCanvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0e2234';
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

  return { concreteColor, concreteRough, wallPanel, walnutWood, woodSlat, woodBump, brushedAlum, breadboard, rackFront, raisedFloor, checkerboard, showcaseScreen, simMonitor };
}

function createRoomEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#dbe4e9');
  const panels = [
    { pos: [0, 8, 0], size: [18, 0.2, 14], color: 0xffffff, intensity: 2.0 },
    { pos: [-10, 4, 0], size: [0.2, 5, 14], color: 0xd9f0ff, intensity: 1.4 },
    { pos: [10, 4, 0], size: [0.2, 5, 14], color: 0xfff5e6, intensity: 1.1 },
    { pos: [0, 4, -10], size: [18, 5, 0.2], color: 0xe6f4ff, intensity: 1.3 },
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
 * 高精細 6 軸工業協作機械手臂（UR10e 比例風格：圓管連桿、法蘭軸承、藍綠端蓋、線束環、雙指伺服夾爪與腕部相機）
 */
function createRobotArm(scale = 1, matWhite, matJoint, matAccent, matLens) {
  const root = new THREE.Group();root.name='DYNAMIC__FALLBACK_ROBOT';
  const s = scale;

  // 底座法蘭 + 螺栓環
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.145 * s, 0.155 * s, 0.032 * s, 28), matJoint);
  basePlate.position.y = 0.016 * s;
  basePlate.castShadow = true;
  root.add(basePlate);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * s, 0.009 * s, 0.042 * s, 8), matWhite);
    bolt.position.set(Math.cos(a) * 0.125 * s, 0.021 * s, Math.sin(a) * 0.125 * s);
    root.add(bolt);
  }
  const baseCol = new THREE.Mesh(new THREE.CylinderGeometry(0.102 * s, 0.122 * s, 0.095 * s, 24), matWhite);
  baseCol.position.y = 0.075 * s;
  baseCol.castShadow = true;
  root.add(baseCol);

  const turret = new THREE.Group();
  turret.position.y = 0.122 * s;
  root.add(turret);

  // 肩關節總成（含端蓋）
  const shoulderCol = new THREE.Mesh(new THREE.CylinderGeometry(0.088 * s, 0.096 * s, 0.14 * s, 24), matWhite);
  shoulderCol.position.y = 0.07 * s;
  shoulderCol.castShadow = true;
  turret.add(shoulderCol);
  const shoulderBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.076 * s, 0.076 * s, 0.24 * s, 24), matJoint);
  shoulderBarrel.rotation.z = Math.PI / 2;
  shoulderBarrel.position.y = 0.135 * s;
  shoulderBarrel.castShadow = true;
  turret.add(shoulderBarrel);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * s, 0.068 * s, 0.02 * s, 24), matAccent);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(side * 0.125 * s, 0.135 * s, 0);
    turret.add(cap);
  }

  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.135 * s, 0);
  turret.add(upperPivot);

  // 上臂圓管連桿 + 關節環 + 線束環
  const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * s, 0.066 * s, 0.44 * s, 24), matWhite);
  upperTube.position.y = 0.22 * s;
  upperTube.castShadow = true;
  upperPivot.add(upperTube);
  const upperRing = new THREE.Mesh(new THREE.TorusGeometry(0.063 * s, 0.008 * s, 10, 24), matJoint);
  upperRing.rotation.x = Math.PI / 2;
  upperRing.position.y = 0.07 * s;
  upperPivot.add(upperRing);
  const cableLoop = new THREE.Mesh(new THREE.TorusGeometry(0.07 * s, 0.009 * s, 8, 20, Math.PI * 1.1), matJoint);
  cableLoop.position.set(0, 0.24 * s, -0.045 * s);
  cableLoop.rotation.y = Math.PI / 2;
  upperPivot.add(cableLoop);

  // 肘關節
  const elbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * s, 0.062 * s, 0.17 * s, 24), matJoint);
  elbowDrum.rotation.z = Math.PI / 2;
  elbowDrum.position.y = 0.44 * s;
  elbowDrum.castShadow = true;
  upperPivot.add(elbowDrum);
  const elbowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * s, 0.052 * s, 0.186 * s, 20), matAccent);
  elbowCap.rotation.z = Math.PI / 2;
  elbowCap.position.y = 0.44 * s;
  upperPivot.add(elbowCap);

  const forePivot = new THREE.Group();
  forePivot.position.y = 0.44 * s;
  upperPivot.add(forePivot);

  // 前臂錐形圓管
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * s, 0.05 * s, 0.36 * s, 24), matWhite);
  forearm.position.y = 0.18 * s;
  forearm.castShadow = true;
  forePivot.add(forearm);
  const wrist1 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * s, 0.046 * s, 0.1 * s, 20), matJoint);
  wrist1.rotation.z = Math.PI / 2;
  wrist1.position.y = 0.36 * s;
  forePivot.add(wrist1);
  const wristFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * s, 0.042 * s, 0.065 * s, 20), matAccent);
  wristFlange.position.y = 0.405 * s;
  forePivot.add(wristFlange);

  // 腕部 RGB-D 相機模組
  const wristCam = new THREE.Mesh(new THREE.BoxGeometry(0.068 * s, 0.032 * s, 0.04 * s), matJoint);
  wristCam.position.set(0, 0.425 * s, 0.05 * s);
  forePivot.add(wristCam);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * s, 0.01 * s, 0.015 * s, 14), matLens);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0.425 * s, 0.072 * s);
  forePivot.add(lens);

  // 平行伺服夾爪 + 雙側軟墊指片
  const gripperBody = new THREE.Mesh(new THREE.BoxGeometry(0.125 * s, 0.052 * s, 0.066 * s), matJoint);
  gripperBody.position.y = 0.462 * s;
  gripperBody.castShadow = true;
  forePivot.add(gripperBody);
  for (const side of [-1, 1]) {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.018 * s, 0.092 * s, 0.032 * s), matWhite);
    jaw.position.set(side * 0.042 * s, 0.52 * s, 0);
    forePivot.add(jaw);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.008 * s, 0.052 * s, 0.028 * s), matAccent);
    pad.position.set(side * 0.03 * s, 0.54 * s, 0);
    forePivot.add(pad);
  }

  return { root, turret, upperPivot, forePivot };
}

function buildRoundedRectPoints(x0, x1, z0, z1, r, y = 0.028) {
  const pts = [];
  const seg = 12;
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

export function buildRobotGymScene(renderer, options = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dae3e8');
  scene.fog = new THREE.Fog('#dae3e8', 38, 82);
  if (!options.offline) scene.environment = createRoomEnvironment(renderer);
  scene.environmentIntensity = 0.72;

  const tex = createTextures();
  const micro = microMaterials();

  // === 高階 PBR + HDRI 材質庫 ===
  const mat = {
    floor: new THREE.MeshStandardMaterial({ map: tex.concreteColor, roughnessMap: tex.concreteRough, roughness: 0.52, metalness: 0.06, envMapIntensity: 1.25 }),
    groundOutside: new THREE.MeshStandardMaterial({ color: '#cfd9de', roughness: 0.92, metalness: 0.0 }),
    wall: new THREE.MeshStandardMaterial({ map: tex.wallPanel, color: '#f3f1ec', roughness: 0.72, metalness: 0.02, envMapIntensity: 0.92 }),
    walnut: new THREE.MeshStandardMaterial({ map: micro.walnut, roughness: 0.46, metalness: 0.04, envMapIntensity: 1.08 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#4c7c48', roughness: 0.76 }),
    wallCap: new THREE.MeshStandardMaterial({ color: '#374650', roughness: 0.55, metalness: 0.25, envMapIntensity: 1.15 }),
    woodSlat: new THREE.MeshStandardMaterial({ map: tex.woodSlat, bumpMap: tex.woodBump, bumpScale: 0.032, roughness: 0.52, metalness: 0.05, envMapIntensity: 1.1 }),
    woodLight: new THREE.MeshStandardMaterial({ color: '#caa87f', roughness: 0.48, metalness: 0.04, envMapIntensity: 1.05 }),
    alum: new THREE.MeshStandardMaterial({ color: '#c8d0d6', roughnessMap: tex.brushedAlum, roughness: 0.28, metalness: 0.84, envMapIntensity: 1.48 }),
    slotDark: new THREE.MeshStandardMaterial({ color: '#1b2226', roughness: 0.62, metalness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.26, metalness: 0.88, envMapIntensity: 1.5 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: '#263039', roughness: 0.36, metalness: 0.74, envMapIntensity: 1.38 }),
    blackFrame: new THREE.MeshStandardMaterial({ color: '#181f26', roughness: 0.38, metalness: 0.68, envMapIntensity: 1.32 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#deeced', transparent: true, opacity: 0.10, roughness: 0.11, metalness: 0.0, ior: 1.5, reflectivity: 0.9, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
    glassClear: new THREE.MeshPhysicalMaterial({ color: '#edf5f4', transparent: true, opacity: 0.065, roughness: 0.085, metalness: 0.0, ior: 1.5, reflectivity: 0.92, envMapIntensity: 1.65, depthWrite: false, side: THREE.DoubleSide }),
    whiteCabinet: new THREE.MeshPhysicalMaterial({ color: '#f6f8f9', roughness: 0.38, metalness: 0.06, clearcoat: 0.28, clearcoatRoughness: 0.24, envMapIntensity: 1.15 }),
    robotWhite: new THREE.MeshPhysicalMaterial({ color: '#f0f4f7', roughness: 0.2, metalness: 0.16, clearcoat: 0.72, clearcoatRoughness: 0.14, envMapIntensity: 1.32 }),
    robotJoint: new THREE.MeshStandardMaterial({ color: '#2c3640', roughness: 0.32, metalness: 0.68, envMapIntensity: 1.38 }),
    tealAccent: new THREE.MeshPhysicalMaterial({ color: '#0d9488', roughness: 0.25, metalness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 1.35 }),
    cameraLens: new THREE.MeshPhysicalMaterial({ color: '#173948', emissive: '#0d2535', emissiveIntensity: 0.08, roughness: 0.11, metalness: 0.48, envMapIntensity: 1.8 }),
    safetyYellow: new THREE.MeshPhysicalMaterial({ color: '#e8b00a', roughness: 0.32, metalness: 0.16, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 1.2 }),
    bluePath: new THREE.MeshBasicMaterial({ color: '#2b86c5', transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    breadboard: new THREE.MeshStandardMaterial({ map: tex.breadboard, bumpMap: tex.breadboard, bumpScale: 0.014, roughness: 0.38, metalness: 0.68, envMapIntensity: 1.35 }),
    rackFront: new THREE.MeshStandardMaterial({ map: tex.rackFront, roughness: 0.34, metalness: 0.55, envMapIntensity: 1.3 }),
    raisedFloor: new THREE.MeshStandardMaterial({ map: tex.raisedFloor, bumpMap: tex.raisedFloor, bumpScale: 0.016, roughness: 0.48, metalness: 0.42, envMapIntensity: 1.2 }),
    ledStrip: new THREE.MeshBasicMaterial({ color: '#f8fcff' }),
    warmLed: new THREE.MeshBasicMaterial({ color: '#ffe4b5' }),
    cyanLed: new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 1.15 }),
    blueBin: new THREE.MeshPhysicalMaterial({ color: '#2563eb', roughness: 0.35, clearcoat: 0.22, envMapIntensity: 1.1 }),
    clearBox: new THREE.MeshPhysicalMaterial({ color: '#d7e6ee', transparent: true, opacity: 0.58, roughness: 0.16, ior: 1.48 }),
    granite: new THREE.MeshPhysicalMaterial({ color: '#1b2024', roughness: 0.12, metalness: 0.18, clearcoat: 0.85, clearcoatRoughness: 0.08, envMapIntensity: 1.65 }),
    redStop: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.26, metalness: 0.18 }),
    greenLed: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 1.0 }),
    amberLed: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.85 }),
    humanoidBody: new THREE.MeshPhysicalMaterial({ color: '#dce4ea', roughness: 0.22, metalness: 0.44, clearcoat: 0.65, clearcoatRoughness: 0.16, envMapIntensity: 1.4 }),
    screenGlow: new THREE.MeshStandardMaterial({ map: tex.showcaseScreen, emissiveMap: tex.showcaseScreen, emissive: '#a6e9ff', emissiveIntensity: 0.72, roughness: 0.16, envMapIntensity: 1.2 }),
    simScreen: new THREE.MeshStandardMaterial({ map: tex.simMonitor, emissiveMap: tex.simMonitor, emissive: '#7ed9ff', emissiveIntensity: 0.48, roughness: 0.2 }),
    checkerboard: new THREE.MeshStandardMaterial({ map: tex.checkerboard, roughness: 0.6 })
  };

  // === 燈光配置（4096px 銳利軟陰影 + 電影級冷暖光比）===
  scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x7a8586, 0.66));
  const sun = new THREE.DirectionalLight(0xfff1db, 1.65);
  sun.position.set(-16, 17, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 48;
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.012;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xbedcf0, 0.37);
  fill.position.set(16, 12, -14);
  scene.add(fill);

  // 室內情境補光（暖色展廳、冷青機房、掃描區聚焦光）
  const showcaseLight = new THREE.PointLight(0xffe0b2, 2.1, 8.0, 1.45);
  showcaseLight.position.set(-6.9, 2.75, 5.4);
  scene.add(showcaseLight);
  const centerLight = new THREE.PointLight(0xf4faff, 1.45, 15, 1.4);
  centerLight.position.set(0, 3.3, -0.2);
  scene.add(centerLight);
  const serverGlow = new THREE.PointLight(0x38bdf8, 1.6, 6.5, 1.6);
  serverGlow.position.set(6.65, 2.2, -5.2);
  scene.add(serverGlow);
  const scanLight = new THREE.PointLight(0x2dd4bf, 1.4, 5.5, 1.7);
  scanLight.position.set(3.05, 1.85, 6.1);
  scene.add(scanLight);
  // Six broad practical luminaires represent the overhead strips; non-shadowed fill
  // complements the directional shadow map without one shadow pass per luminaire.
  for(const z of [-5.2,-.8,5.0])for(const x of [-4.4,4.4]){
    const l=new THREE.SpotLight(0xf5f7ff,73,10,Math.PI*.32,.68,2);
    l.position.set(x,3.88,z);l.target.position.set(x,.3,z);scene.add(l,l.target);
  }
  const ledWarm=new THREE.PointLight(0xffdeb1,13,4,2);ledWarm.position.set(-6.85,2.95,6.75);scene.add(ledWarm);

  // === GTA / 電影級大氣天空穹頂 Shader（窗外黃金時刻天際線）===
  const skyGeo = new THREE.SphereGeometry(78, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#6ea4d8') },
      horizonColor: { value: new THREE.Color('#efe4d2') },
      sunDir: { value: new THREE.Vector3(-16, 17, 9).normalize() }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = pow(clamp(dir.y * 1.15 + 0.08, 0.0, 1.0), 0.72);
        vec3 col = mix(horizonColor, topColor, h);
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.68) * pow(sunAmt, 16.0) * 0.38;
        col += vec3(1.0, 0.96, 0.88) * pow(sunAmt, 180.0) * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  if(!options.offline)scene.add(new THREE.Mesh(skyGeo, skyMat));

  // === 窗外科學園區遠景剪影與植栽（強化穿窗景深層次）===
  const exteriorGroup = new THREE.Group();
  const extTowerMat = new THREE.MeshStandardMaterial({ color: '#9ab0be', roughness: 0.38, metalness: 0.42 });
  const extGlassMat = new THREE.MeshStandardMaterial({ color: '#6b8fa6', roughness: 0.22, metalness: 0.65 });
  const treeFoliage = new THREE.MeshStandardMaterial({ color: '#4d7c58', roughness: 0.82 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.9 });
  const towers = [
    [-26, 11, -18, 8, 22, 9], [-24, 8, -2, 7, 16, 11], [-28, 13, 14, 9, 26, 8],
    [-8, 9, -28, 12, 18, 8], [10, 14, -30, 10, 28, 9], [28, 10, -22, 9, 20, 10]
  ];
  for (const [tx, ty, tz, tw, th, td] of towers) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), extTowerMat);
    t.position.set(tx, ty - 0.2, tz);
    exteriorGroup.add(t);
    const band = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.12, th * 0.12, td + 0.12), extGlassMat);
    band.position.set(tx, ty * 1.1, tz);
    exteriorGroup.add(band);
  }
  for (const [tx, tz, s] of [[-12.8, -5.0, 1.0], [-13.4, -1.2, 1.2], [-12.6, 2.8, 0.9], [-5.2, -10.8, 1.1], [0.8, -11.2, 1.25], [4.5, -10.6, 0.95]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.22 * s, 1.8 * s, 10), trunkMat);
    tr.position.set(tx, 0.9 * s - 0.18, tz);
    exteriorGroup.add(tr);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15 * s, 1), treeFoliage);
    crown.position.set(tx, 2.35 * s - 0.18, tz);
    exteriorGroup.add(crown);
  }
  scene.add(exteriorGroup);

  // === 落地窗體積光束（Volumetric God-Ray Shafts）===
  const beamTex = makeCanvasTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,244,214,0.22)');
    g.addColorStop(0.55, 'rgba(255,242,208,0.08)');
    g.addColorStop(1, 'rgba(255,242,208,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const beamsGroup = new THREE.Group();
  for (const bz of [-4.8, -2.0, 0.8]) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 6.2), beamMat);
    bm.position.set(-6.35, 1.85, bz);
    bm.rotation.order = 'YXZ';
    bm.rotation.y = Math.PI / 2;
    bm.rotation.x = 0.72;
    beamsGroup.add(bm);
  }
  beamsGroup.visible=false; scene.add(beamsGroup); // realistic lab: no stylized additive light shafts

  // === 懸浮微塵粒子（改用柔邊圓形發光貼圖，消除預設正方形點狀）===
  const moteTex = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,248,228,0.95)');
    g.addColorStop(0.38, 'rgba(255,244,214,0.42)');
    g.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const moteCount = 36;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 16.5;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 2.9;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 13.0;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const dustMotes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    map: moteTex,
    color: 0xfff5dc,
    size: 0.045,
    transparent: true,
    opacity: 0.12,
    alphaTest: 0.02,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  dustMotes.visible=false;scene.add(dustMotes);

  // === 接地 Contact AO 軟陰影貼片（消除物件漂浮感，強化類 AAA 寫實度）===
  const aoTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(15,24,30,0.48)');
    g.addColorStop(0.55, 'rgba(15,24,30,0.22)');
    g.addColorStop(1, 'rgba(15,24,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const addContactAO = (x, z, w, d, parent) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), aoMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.011, z);
    parent.add(m);
  };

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

  const urMats = [
    new THREE.MeshPhysicalMaterial({ color: '#d4d8d7', metalness: 0.72, roughness: 0.28, clearcoat: 0.16, clearcoatRoughness: 0.38, envMapIntensity: 1.4 }),
    new THREE.MeshPhysicalMaterial({ color: '#70a9c8', metalness: 0.14, roughness: 0.38, clearcoat: 0.42, clearcoatRoughness: 0.22, envMapIntensity: 1.3 }),
    new THREE.MeshPhysicalMaterial({ color: '#5f676a', metalness: 0.56, roughness: 0.38, clearcoat: 0.16, envMapIntensity: 1.35 }),
    new THREE.MeshStandardMaterial({ color: '#1f2326', metalness: 0.08, roughness: 0.74, envMapIntensity: 1.0 })
  ];
  const animState = { robots: [], urRobots: [], amrs: [], amrCurve: null, turntable: null, scanRing: null, humanoids: [], rackLeds: [] };
  const urSlots = [];
  const registerURSlot = (parent, pos, rotY, scale, phase, amp, basePose) => {
    urSlots.push({ parent, pos, rotY, scale, phase, amp, basePose });
  };

  const box = (w, h, d, material, x, y, z, parent, cast = true, receive = true) => {
    const smoothEdge = [mat.whiteCabinet,mat.darkMetal,mat.woodLight,mat.walnut,mat.robotJoint,mat.robotWhite,mat.humanoidBody,mat.blueBin,mat.safetyYellow,micro.fabric].includes(material);
    const m = new THREE.Mesh(equipmentBox(w,h,d,smoothEdge && Math.min(w,h,d)>.027 ? Math.min(.017,Math.min(w,h,d)*.14) : 0), material);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = receive;
    parent.add(m);
    return m;
  };
  const cyl = (rt, rb, h, seg, material, x, y, z, parent, cast = true) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // === 外部基底與 18 × 14.7 m 場地地板（嚴格分層零閃爍 + 1024px Reflector 倒影）===
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), mat.groundOutside);
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.18;
  outside.receiveShadow = true;
  scene.add(outside);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(SITE.width + 0.56, 0.14, SITE.depth + 0.56), mat.wallCap);
  plinth.position.y = -0.11;
  plinth.receiveShadow = true;
  scene.add(plinth);

  const reflector=options.offline?null:subtleFloorReflection(SITE.width,SITE.depth);
  if(reflector)scene.add(reflector);
  const floorMat=new THREE.MeshPhysicalMaterial({
    name:'Sealed mineral microcement',map:tex.concreteColor,roughnessMap:tex.concreteRough,roughness:.95,metalness:.02,
    clearcoat:.19,clearcoatRoughness:.43,envMapIntensity:.85
  });
  const floorSlab=new THREE.Mesh(new THREE.PlaneGeometry(SITE.width,SITE.depth),floorMat);
  floorSlab.name='Floor slab';floorSlab.rotation.x=-Math.PI/2;floorSlab.position.y=0;floorSlab.receiveShadow=true;scene.add(floorSlab);
  const giReady=options.offline?Promise.resolve(false):new Promise(resolve=>{
    new THREE.TextureLoader().load('./data/lighting/floor-indirect.jpg?v=detail-2',t=>{
      t.colorSpace=THREE.SRGBColorSpace;t.channel=0;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      floorMat.lightMap=t;floorMat.lightMapIntensity=isolatedLighting?0:.70;floorMat.needsUpdate=true;resolve(true);
    },undefined,e=>{console.warn('Baked floor GI unavailable',e);resolve(false);});
  });
  const surfaceReady=photographicSurfaces(mat,floorMat,options.readImage,options.offline?8:Math.min(8,renderer.capabilities.getMaxAnisotropy())).catch(e=>console.warn('Surface scan fallback:',e));
  if(!options.offline)new RGBELoader().load('./showcase/assets/surfaces/workshop.hdr', (hdrTex) => {
    hdrTex.mapping=THREE.EquirectangularReflectionMapping;
    const pmrem=new THREE.PMREMGenerator(renderer);
    const old=scene.environment;scene.environment=pmrem.fromEquirectangular(hdrTex).texture;
    hdrTex.dispose();pmrem.dispose();if(old)old.dispose();
  },undefined,e=>console.warn('HDRI fallback:',e));
  // Hairline expansion seams, without creating a second coplanar slab.
  const jointMat=new THREE.MeshStandardMaterial({color:'#737671',roughness:.86});
  for(const x of [-6,-3,0,3,6])box(.006,.002,SITE.depth-.38,jointMat,x,.0014,0,scene,false,true);
  for(const z of [-5,-2.5,0,2.5,5])box(SITE.width-.38,.002,.006,jointMat,0,.0014,z,scene,false,true);

  // 分區淡色地坪底墊（調淡至 0.032 保持 PPTX 潔淨微水泥美學，僅保留輕微辨識）
  for (const z of ZONES) {
    if (z.id === '08') continue;
    const [x0, x1, z0, z1] = z.rect;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0, z1 - z0),
      new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.032, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((x0 + x1) / 2, 0.008, (z0 + z1) / 2);
    getZoneGroup(z.id).add(pad);
  }

  // === 外牆與天花結構（嚴格區分 shellFullWalls 與 shellCutawayOnly，杜絕踢腳板閃爍）===
  const shellGroup = new THREE.Group();
  const shellFullWalls = new THREE.Group(); shellFullWalls.name='FULL_SOUTH_WALL';
  const shellCutawayOnly = new THREE.Group(); shellCutawayOnly.name='CUTAWAY_SOUTH';
  const shellHighTop = new THREE.Group(); shellHighTop.name='HIGH_WINDOW_TOP';
  const ceilingGroup = new THREE.Group(); ceilingGroup.name='CEILING';
  scene.add(shellGroup);
  scene.add(ceilingGroup);

  const H = SITE.height, T = SITE.wallThick, halfW = SITE.width / 2, halfD = SITE.depth / 2;
  // 北牆 + 窗下溫潤胡桃木護牆板（對齊 PPTX 室內設計風格）
  box(4.2, H, T, mat.wall, -6.9, H / 2, -halfD, shellGroup);
  box(9.2, 0.85, T, mat.wall, -0.2, 0.425, -halfD, shellGroup);
  box(9.1, 0.82, 0.04, mat.walnut, -0.2, 0.42, -halfD + T / 2 + 0.022, shellGroup);
  box(9.2, 0.55, T, mat.wall, -0.2, H - 0.275, -halfD, shellHighTop);
  box(9.0, 2.8, 0.04, mat.glass, -0.2, 2.25, -halfD, shellGroup, false, false);
  for (const mx of [-4.7, -2.5, -0.2, 2.1, 4.4]) box(0.06, 2.8, 0.12, mat.blackFrame, mx, 2.25, -halfD, shellGroup);
  box(9.0, 0.06, 0.1, mat.blackFrame, -0.2, 2.25, -halfD, shellGroup);
  box(4.6, H, T, mat.wall, 6.7, H / 2, -halfD, shellGroup);
  shellGroup.add(shellHighTop);

  // 東牆 + 內側踢腳線（不與牆共面）
  box(T, H, SITE.depth, mat.wall, halfW, H / 2, 0, shellGroup);
  box(0.03, 0.12, SITE.depth - 0.36, mat.wallCap, halfW - T / 2 - 0.016, 0.06, 0, shellGroup, false, true);

  // 西牆落地窗 + 窗下胡桃木護牆板 + 窗角大型室內植栽（對齊 PPTX Slide 8）
  box(T, 0.72, 9.2, mat.wall, -halfW, 0.36, -1.9, shellGroup);
  box(0.04, 0.7, 9.1, mat.walnut, -halfW + T / 2 + 0.022, 0.36, -1.9, shellGroup);
  box(T, 0.52, 9.2, mat.wall, -halfW, H - 0.26, -1.9, shellHighTop);
  box(0.04, 2.95, 9.1, mat.glass, -halfW, 2.19, -1.9, shellGroup, false, false);
  for (const mz of [-6.4, -4.6, -2.8, -1.0, 0.8, 2.6]) box(0.12, 2.95, 0.06, mat.blackFrame, -halfW, 2.19, mz, shellGroup);
  box(0.1, 0.06, 9.1, mat.blackFrame, -halfW, 2.15, -1.9, shellGroup);
  // 窗角室內盆栽（白陶瓷盆 + 綠植）
  cyl(0.2, 0.16, 0.36, 18, mat.whiteCabinet, -8.45, 0.18, 3.15, shellGroup);
  for (const [ox, oy, oz, r] of [[0, 0.62, 0, 0.26], [0.14, 0.82, 0.08, 0.2], [-0.12, 0.78, -0.06, 0.22], [0.04, 1.02, -0.04, 0.18]]) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat.foliage);
    leaf.position.set(-8.45 + ox, oy, 3.15 + oz);
    leaf.castShadow = true;
    shellGroup.add(leaf);
  }
  box(T, H, 1.4, mat.wall, -halfW, H / 2, -6.65, shellGroup);
  box(T, H, 4.7, mat.wall, -halfW, H / 2, 5.0, shellGroup);

  // 南牆 + 主入口雙開玻璃門 DW 140（全高牆與低矮剖切牆完全互斥顯示，零 Z-fighting！）
  box(4.5, 2.9, T, mat.wall, -6.75, 1.45, halfD, shellFullWalls);
  box(12.1, 2.9, T, mat.wall, 2.95, 1.45, halfD, shellFullWalls);
  // 獨立內側踢腳板（僅在完整外牆模式顯示，略微凸出牆內側避免共面）
  box(4.42, 0.12, 0.03, mat.wallCap, -6.75, 0.06, halfD - T / 2 - 0.018, shellFullWalls, false, true);
  box(12.0, 0.12, 0.03, mat.wallCap, 2.95, 0.06, halfD - T / 2 - 0.018, shellFullWalls, false, true);
  box(1.4, 0.6, T, mat.wall, -3.8, 2.6, halfD, shellFullWalls);
  box(0.08, 2.3, 0.14, mat.blackFrame, -4.5, 1.15, halfD, shellFullWalls);
  box(0.08, 2.3, 0.14, mat.blackFrame, -3.1, 1.15, halfD, shellFullWalls);
  const entryDoorLeaf = new THREE.Group();
  entryDoorLeaf.position.set(-4.5, 0, halfD);
  entryDoorLeaf.rotation.y = Math.PI * 0.42;
  box(0.95, 2.24, 0.04, mat.glass, 0.475, 1.12, 0, entryDoorLeaf, false, false);
  box(0.95, 0.06, 0.06, mat.blackFrame, 0.475, 2.24, 0, entryDoorLeaf);
  box(0.03, 0.45, 0.04, mat.alum, 0.84, 1.05, 0.04, entryDoorLeaf, false, false);
  shellFullWalls.add(entryDoorLeaf);

  // 低矮南牆基底僅在鳥瞰剖切模式顯示（shellCutawayOnly）
  box(4.5, 0.28, T, mat.wallCap, -6.75, 0.14, halfD, shellCutawayOnly);
  box(12.1, 0.28, T, mat.wallCap, 2.95, 0.14, halfD, shellCutawayOnly);
  shellGroup.add(shellCutawayOnly);
  shellGroup.add(shellFullWalls);

  buildCeilingUtilities(ceilingGroup, SITE.width, SITE.depth, H, mat.alum, mat.darkMetal, mat.ledStrip);
  // An actual room ceiling, service-light troughs and narrow panel reveals.
  const ceilingMat=new THREE.MeshStandardMaterial({color:'#d5d8d6',roughness:.87});
  const revealMat=new THREE.MeshStandardMaterial({color:'#a3acae',roughness:.92});
  const ceilingTile=equipmentBox(2.97,.045,2.42);
  for(let x=-7.5;x<=7.5;x+=3)for(let z=-6.125;z<=6.13;z+=2.45){
    const tile=new THREE.Mesh(ceilingTile,ceilingMat);tile.position.set(x,H+.035,z);tile.receiveShadow=true;ceilingGroup.add(tile);
  }
  box(SITE.width,.02,SITE.depth,revealMat,0,H+.075,0,ceilingGroup,false,true);
  ceilingGroup.visible = false;

  // === 人行動線 (藍色實線通道 y = 0.015) ===
  const pathsGroup = new THREE.Group();
  scene.add(pathsGroup);
  const addPathStrip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat.bluePath);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z);
    pathsGroup.add(m);
  };
  addPathStrip(0.95, 3.3, -3.8, 5.6);
  addPathStrip(12.6, 0.88, 1.2, 3.65);
  addPathStrip(0.84, 6.75, 4.78, -0.05);
  addPathStrip(9.6, 0.78, -0.4, -3.35);

  // === Zone 08: AMR 測試環道 (8.40 × 5.10 m 實體厚黃色虛線條，對齊 PPTX Slide 8) ===
  const z08 = getZoneGroup('08');
  const loop = SITE.amrLoop;
  const loopPts = buildRoundedRectPoints(loop.x0, loop.x1, loop.z0, loop.z1, loop.cornerRadius, 0.024);
  const amrCurve = new THREE.CatmullRomCurve3(loopPts.slice(0, -1), true, 'centripetal', 0.25);
  animState.amrCurve = amrCurve;

  // 以實體立體黃色短條取代 1px WebGL Line，呈現與 PPTX 一致的高對比圓角虛線環道
  const dashCount = 46;
  const dashGeo = new THREE.BoxGeometry(0.095, 0.005, 0.32);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf0c229, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (let i = 0; i < dashCount; i++) {
    const u = i / dashCount;
    const p = amrCurve.getPointAt(u);
    const tan = amrCurve.getTangentAt(u);
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(p.x, 0.024, p.z);
    d.rotation.y = Math.atan2(tan.x, tan.z);
    z08.add(d);
  }

  // 高精細 AMR 移動機器人
  const makeAMR = (offsetT) => {
    const amr = new THREE.Group();amr.name='DYNAMIC__AMR';
    // 底盤 + 黃色防撞條 + 前後 LED 導航燈條
    box(0.82, 0.16, 0.6, mat.darkMetal, 0, 0.13, 0, amr);
    box(0.86, 0.04, 0.64, mat.safetyYellow, 0, 0.08, 0, amr);
    box(0.76, 0.07, 0.54, mat.whiteCabinet, 0, 0.24, 0, amr);
    box(0.02, 0.03, 0.44, mat.cyanLed, 0.42, 0.13, 0, amr, false, false);
    box(0.02, 0.03, 0.44, mat.amberLed, -0.42, 0.13, 0, amr, false, false);
    // 雙角安全光達掃描窗
    for (const [lx, lz] of [[0.38, 0.27], [-0.38, -0.27]]) {
      cyl(0.048, 0.048, 0.06, 16, mat.blackFrame, lx, 0.12, lz, amr);
      cyl(0.042, 0.042, 0.02, 16, mat.cameraLens, lx, 0.12, lz, amr, false);
    }
    // 載具周轉箱（含手把凹槽）
    box(0.58, 0.24, 0.42, mat.blueBin, 0, 0.39, 0, amr);
    box(0.6, 0.03, 0.44, mat.darkMetal, 0, 0.52, 0, amr);
    box(0.14, 0.04, 0.03, mat.alum, 0, 0.44, 0.22, amr);
    box(0.14, 0.04, 0.03, mat.alum, 0, 0.44, -0.22, amr);
    // 頂部 3D LiDAR 塔 + 狀態燈 + 急停蘑菇按鈕 + 電量條
    cyl(0.055, 0.06, 0.09, 18, mat.blackFrame, 0.3, 0.31, 0, amr);
    cyl(0.048, 0.048, 0.02, 18, mat.cyanLed, 0.3, 0.32, 0, amr, false);
    cyl(0.025, 0.025, 0.05, 14, mat.greenLed, -0.32, 0.29, 0, amr, false);
    cyl(0.022, 0.022, 0.03, 14, mat.redStop, -0.34, 0.28, 0.16, amr, false);
    box(0.02, 0.022, 0.22, mat.greenLed, -0.415, 0.22, 0, amr, false, false);
    // 4 顆含輪框驅動輪
    for (const [wx, wz] of [[-0.24, 0.3], [0.24, 0.3], [-0.24, -0.3], [0.24, -0.3]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 20), mat.blackFrame);
      w.rotation.x = Math.PI / 2; w.position.set(wx, 0.075, wz); w.castShadow = true;
      amr.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.062, 16), mat.alum);
      hub.rotation.x = Math.PI / 2; hub.position.set(wx, 0.075, wz);
      amr.add(hub);
    }
    amrDetails(amr,offsetT===0?'01':'02');
    z08.add(amr);
    animState.amrs.push({ group: amr, offset: offsetT });
  };
  makeAMR(0.0);
  makeAMR(0.5);
  // 環道定位 QR 標記點（地坪高對比基準貼片）
  for (const [qx, qz] of [[0, -2.7], [0, 2.4], [-4.2, -0.15], [4.2, -0.15]]) {
    box(0.22, 0.004, 0.22, mat.whiteCabinet, qx, 0.022, qz, z08, false, true);
    box(0.14, 0.005, 0.14, mat.blackFrame, qx, 0.024, qz, z08, false, true);
  }

  // === Zone 01: 對外展示區 (3.90 × 3.20 m) ===
  const z01 = getZoneGroup('01');
  box(0.12, 3.0, 1.1, mat.wall, -4.85, 1.5, 4.5, z01);
  box(0.12, 3.0, 1.1, mat.wall, -4.85, 1.5, 6.6, z01);
  // 門楣牆體（底面 y = 2.26）與黑色門框（y ∈ [2.16, 2.26]）嚴格不相交，並略寬包覆避免共面閃爍
  box(0.12, 0.74, 1.0, mat.wall, -4.85, 2.63, 5.55, z01);
  box(0.148, 0.1, 1.04, mat.blackFrame, -4.85, 2.21, 5.55, z01);
  box(0.148, 2.16, 0.04, mat.blackFrame, -4.85, 1.08, 5.05, z01);
  box(0.148, 2.16, 0.04, mat.blackFrame, -4.85, 1.08, 6.05, z01);
  box(3.9, 2.9, 0.05, mat.glass, -6.8, 1.45, 3.95, z01, false, false);
  // 溫潤木格柵背牆 + 頂部暗藏燈槽
  box(3.76,3.1,.058,mat.walnut,-6.85,1.55,7.061,z01);
  for(let i=0;i<47;i++){const x=-8.68+i*.08;box(.048,3.08,.026,mat.walnut,x,1.55,7.004,z01,true,true);}
  box(3.76, 0.06, 0.2, mat.warmLed, -6.85, 3.08, 6.95, z01, false, false);
  // 懸浮展示櫃 (2.65 × 0.50 m) + 分隔櫃縫 + 下方暖色 LED
  box(2.65, 0.52, 0.5, mat.whiteCabinet, -6.85, 0.62, 6.72, z01);
  for (const dx of [-7.7, -6.85, -6.0]) box(0.015, 0.5, 0.51, mat.alum, dx, 0.62, 6.72, z01, false, false);
  box(2.45, 0.03, 0.04, mat.warmLed, -6.85, 0.35, 6.52, z01, false, false);
  // 數位孿生展示螢幕 + 超薄金屬外框 + 企業識別字牌
  box(2.58, 1.5, 0.06, mat.blackFrame, -6.85, 1.72, 6.97, z01);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 1.37), mat.screenGlow);
  screenMesh.position.set(-6.85, 1.72, 6.935); screenMesh.rotation.y = Math.PI;
  z01.add(screenMesh);
  addNameplate(z01, 'PHYSICAL AI · ROBOTICS LAB', -6.85, 2.7, 6.99, 1.85, 0.22, { bg: '#16242d', color: '#99f6e4', rotY: Math.PI });
  // 壓克力玻璃罩展示縮尺機械臂（載入後自動替換為真實 UR10e 網格）
  box(0.56, 0.56, 0.56, mat.glassClear, -7.65, 1.16, 6.72, z01, false, false);
  const miniArm = createRobotArm(0.45, mat.robotWhite, mat.robotJoint, mat.tealAccent, mat.cameraLens);
  miniArm.root.position.set(-7.65, 0.88, 6.72);
  z01.add(miniArm.root);
  animState.robots.push({ ...miniArm, phase: 0.4, amp: 0.25 });
  registerURSlot(z01, [-7.65, 0.88, 6.72], Math.PI, 0.34, 0.4, 0.25, [0, -1.35, 1.65, -1.8, -1.57, 0]);
  animState.robots.find(r => r.root === miniArm.root).urSlotIndex = urSlots.length - 1;

  // === Zone 02: 模擬訓練區 (10 席 = 5 排 × 2 席) ===
  const z02 = getZoneGroup('02');
  for (let row = 0; row < 5; row++) {
    const rz = -5.4 + row * 1.7;
    for (let col = 0; col < 2; col++) {
      const rx = col === 0 ? -8.0 : -6.3;
      box(1.25, 0.045, 0.72, mat.woodLight, rx, 0.74, rz, z02);
      for (const lx of [-0.55, 0.55]) {
        for (const lz of [-0.28, 0.28]) box(0.036, 0.72, 0.036, mat.darkMetal, rx + lx, 0.36, rz + lz, z02);
      }
      // 鍵盤 + 滑鼠 + 桌下 GPU 模擬工作站主機
      box(.36,.015,.12,mat.blackFrame,rx-.06,.77,rz+.14,z02,false,true);
      const keyTop=new THREE.Mesh(new THREE.PlaneGeometry(.345,.108),micro.key);keyTop.rotation.x=-Math.PI/2;keyTop.position.set(rx-.06,.7782,rz+.14);z02.add(keyTop);
      box(0.06, 0.02, 0.09, mat.darkMetal, rx + 0.22, 0.77, rz + 0.14, z02, false, false);
      box(0.21, 0.44, 0.46, mat.blackFrame, rx + 0.42, 0.22, rz - 0.04, z02);
      box(0.015, 0.28, 0.015, mat.cyanLed, rx + 0.42, 0.26, rz + 0.195, z02, false, false);
      // 雙螢幕 + 螢幕懸臂
      box(0.04, 0.28, 0.04, mat.alum, rx, 0.88, rz - 0.27, z02);
      box(0.62, 0.03, 0.03, mat.alum, rx, 1.0, rz - 0.24, z02);
      for (const mx of [-0.25, 0.25]) {
        box(0.45, 0.28, 0.025, mat.blackFrame, rx + mx, 1.02, rz - 0.19, z02);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.245), mat.simScreen);
        scr.position.set(rx + mx, 1.02, rz - 0.175);
        z02.add(scr);
      }
      // 五星腳人體工學網椅
      const ch = new THREE.Group();
      ch.position.set(rx, 0, rz + 0.52);
      box(.44,.075,.44,micro.fabric,0,.46,0,ch);
      const back=box(.42,.48,.048,micro.fabric,0,.74,.20,ch);back.rotation.x=-.08;
      box(.37,.12,.036,mat.blackFrame,0,.64,.234,ch);
      for (const ax of [-0.24, 0.24]) box(0.04, 0.18, 0.26, mat.darkMetal, ax, 0.56, 0.02, ch);
      cyl(0.03, 0.03, 0.4, 12, mat.alum, 0, 0.23, 0, ch);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spoke = box(0.04, 0.03, 0.26, mat.blackFrame, Math.sin(a) * 0.12, 0.045, Math.cos(a) * 0.12, ch);
        spoke.rotation.y = a;
        const wheel=cyl(.028,.028,.024,12,mat.blackFrame,Math.sin(a)*.247,.028,Math.cos(a)*.247,ch,false);wheel.rotation.z=Math.PI/2;
      }
      z02.add(ch);
    }
  }
  box(0.42, 2.1, 6.2, mat.whiteCabinet, -5.32, 1.05, -2.0, z02);
  box(0.43, 0.06, 6.2, mat.woodLight, -5.32, 2.12, -2.0, z02);

  // === 共用：作業半徑虛線圓 (y = 0.028) ===
  const addReachCircle = (parent, x, z, radius = 1.17) => {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      pts.push(new THREE.Vector3(x + Math.cos(a) * radius, 0.028, z + Math.sin(a) * radius));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0x0d9488, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.7 })
    );
    line.computeLineDistances();
    parent.add(line);
  };

  // === 共用：高精細鋁擠型採集工站 (1.70 × 1.70 m · 含真實 T-Slot 溝槽、不鏽鋼法蘭與 RGB-D 雙目相機) ===
  const makeCaptureCell = (parent, cx, cz, isDual, phaseOffset, tag) => {
    const W = 1.7, D = 1.7, tableH = 0.86;
    box(W, 0.06, D, isDual ? mat.breadboard : mat.alum, cx, tableH, cz, parent);
    // T-Slot 鋁擠型桌腳 + 可調水平腳座 + 鋁角碼
    for (const sx of [-0.79, 0.79]) {
      for (const sz of [-0.79, 0.79]) {
        addTSlotProfile(parent, [cx + sx, 0.04, cz + sz], [cx + sx, tableH - 0.03, cz + sz], 0.062, mat.alum, mat.slotDark);
        cyl(0.048, 0.052, 0.04, 16, mat.blackFrame, cx + sx, 0.02, cz + sz, parent);
        box(0.09, 0.08, 0.09, mat.darkMetal, cx + sx * 0.96, tableH - 0.07, cz + sz * 0.96, parent);
      }
    }
    // 下層邊緣運算與電源控制機箱 + 曲線線束
    box(0.55, 0.42, 0.58, mat.darkMetal, cx - 0.35, 0.36, cz, parent);
    box(0.55, 0.42, 0.58, mat.darkMetal, cx + 0.35, 0.36, cz, parent);
    box(0.18, 0.05, 0.03, mat.cyanLed, cx - 0.35, 0.5, cz + 0.295, parent, false, false);
    addCableBundle(parent, [[cx - 0.35, 0.58, cz - 0.15], [cx - 0.55, 0.72, cz - 0.35], [cx - 0.76, 0.95, cz - 0.72]], 0.014, mat.blackFrame);
    // 上方黑框 T-Slot 相機龍門架
    for (const sx of [-0.79, 0.79]) {
      addTSlotProfile(parent, [cx + sx, tableH + 0.03, cz - 0.75], [cx + sx, tableH + 1.38, cz - 0.75], 0.052, mat.blackFrame, mat.slotDark);
      addTSlotProfile(parent, [cx + sx, tableH + 0.03, cz + 0.75], [cx + sx, tableH + 1.38, cz + 0.75], 0.052, mat.blackFrame, mat.slotDark);
      addTSlotProfile(parent, [cx + sx, tableH + 1.38, cz - 0.75], [cx + sx, tableH + 1.38, cz + 0.75], 0.052, mat.blackFrame, mat.slotDark);
    }
    addTSlotProfile(parent, [cx - 0.79, tableH + 1.38, cz], [cx + 0.79, tableH + 1.38, cz], 0.052, mat.blackFrame, mat.slotDark);
    // 高精度 RGB-D 雙目深度相機（指向桌面工件中心）
    const focusPt = new THREE.Vector3(cx, tableH + 0.1, cz);
    for (const ox of isDual ? [-0.36, 0.36] : [0]) {
      addRGBDCameraPod(parent, cx + ox, tableH + 1.29, cz, focusPt, mat.darkMetal, mat.alum, mat.cameraLens, mat.cyanLed);
    }
    // 急停按鈕盒 + 工站銘牌
    box(0.09, 0.09, 0.07, mat.safetyYellow, cx + 0.78, tableH + 0.08, cz + 0.76, parent);
    cyl(0.026, 0.026, 0.04, 16, mat.redStop, cx + 0.78, tableH + 0.14, cz + 0.76, parent);
    addNameplate(parent, tag, cx, tableH + 1.44, cz + 0.76, 0.62, 0.11, { bg: '#16232c', color: '#e2e8f0' });

    if (isDual) {
      addBoltedPedestalAdapter(parent, cx - 0.52, tableH + 0.03, cz, 0.11, mat.alum, mat.darkMetal);
      addBoltedPedestalAdapter(parent, cx + 0.52, tableH + 0.03, cz, 0.11, mat.alum, mat.darkMetal);
      const aL = createRobotArm(0.88, mat.robotWhite, mat.robotJoint, mat.tealAccent, mat.cameraLens);
      aL.root.position.set(cx - 0.52, tableH + 0.05, cz); aL.root.rotation.y = Math.PI / 2;
      parent.add(aL.root);
      const aR = createRobotArm(0.88, mat.robotWhite, mat.robotJoint, mat.tealAccent, mat.cameraLens);
      aR.root.position.set(cx + 0.52, tableH + 0.05, cz); aR.root.rotation.y = -Math.PI / 2;
      parent.add(aR.root);
      animState.robots.push({ ...aL, phase: phaseOffset, amp: 0.28 });
      animState.robots.push({ ...aR, phase: phaseOffset + Math.PI, amp: 0.28 });
      registerURSlot(parent, [cx - 0.52, tableH + 0.05, cz], -.25, 0.58, phaseOffset, 0.065, [0, -1.54, 1.81, -1.84, -1.57, 0]);
      animState.robots.find(r => r.root === aL.root).urSlotIndex = urSlots.length - 1;
      registerURSlot(parent, [cx + 0.52, tableH + 0.05, cz], Math.PI-.25, 0.58, phaseOffset, 0.065, [0, -1.54, 1.81, -1.84, -1.57, 0]);
      animState.robots.find(r => r.root === aR.root).urSlotIndex = urSlots.length - 1;
      // Two-piece test enclosure on the fixture, with recessed seam and fasteners.
      box(.24,.086,.22,mat.tealAccent,cx,tableH+.096,cz,parent);
      box(.235,.007,.215,mat.slotDark,cx,tableH+.1425,cz,parent);
      box(.24,.032,.22,mat.whiteCabinet,cx,tableH+.162,cz,parent);
      for(const dx of [-.09,.09])for(const dz of [-.08,.08]){
        cyl(.007,.007,.004,16,mat.darkMetal,cx+dx,tableH+.179,cz+dz,parent);
        cyl(.003,.003,.002,6,mat.alum,cx+dx,tableH+.182,cz+dz,parent);
      }
      addNameplate(parent,'RG  /  FIXTURE   04',cx,tableH+.098,cz+.111,.16,.036,{bg:'#172931',color:'#eaf6f4'});
      box(0.34, 0.025, 0.3, mat.darkMetal, cx, tableH + 0.04, cz, parent);
    } else {
      addBoltedPedestalAdapter(parent, cx, tableH + 0.03, cz - 0.25, 0.115, mat.alum, mat.darkMetal);
      const arm = createRobotArm(0.95, mat.robotWhite, mat.robotJoint, mat.tealAccent, mat.cameraLens);
      arm.root.position.set(cx, tableH + 0.05, cz - 0.25);
      parent.add(arm.root);
      animState.robots.push({ ...arm, phase: phaseOffset, amp: 0.34 });
      registerURSlot(parent, [cx, tableH + 0.05, cz - 0.25], 0, 0.62, phaseOffset, 0.34, [0, -1.25, 1.85, -2.15, -1.57, 0]);
      animState.robots.find(r => r.root === arm.root).urSlotIndex = urSlots.length - 1;
      box(0.2, 0.12, 0.2, mat.safetyYellow, cx + 0.22, tableH + 0.09, cz + 0.22, parent);
    }
    workcellDetails(parent,cx,cz,tableH,isDual);
    addReachCircle(parent, cx, cz, 1.17);
  };

  makeCaptureCell(getZoneGroup('03'), -3.75, -5.55, false, 0.0, 'SINGLE-ARM 01 · UR10e');
  makeCaptureCell(getZoneGroup('03'), -1.55, -5.55, false, 1.6, 'SINGLE-ARM 02 · UR10e');
  makeCaptureCell(getZoneGroup('04'), 0.95, -5.55, true, 0.8, 'DUAL-ARM 01 · UR10e');
  makeCaptureCell(getZoneGroup('04'), 3.45, -5.55, true, 2.2, 'DUAL-ARM 02 · UR10e');
  addContactAO(-3.75, -5.55, 2.35, 2.35, getZoneGroup('03'));
  addContactAO(-1.55, -5.55, 2.35, 2.35, getZoneGroup('03'));
  addContactAO(0.95, -5.55, 2.35, 2.35, getZoneGroup('04'));
  addContactAO(3.45, -5.55, 2.35, 2.35, getZoneGroup('04'));
  addContactAO(-1.675, -0.15, 3.2, 3.3, getZoneGroup('06'));
  addContactAO(1.675, -0.15, 3.2, 3.3, getZoneGroup('07'));
  addContactAO(6.55, -0.2, 0.9, 0.9, getZoneGroup('09'));
  addContactAO(7.65, -0.2, 0.9, 0.9, getZoneGroup('09'));
  addContactAO(3.05, 6.1, 1.6, 1.6, getZoneGroup('11'));
  addContactAO(-0.575, 6.4, 3.9, 1.8, getZoneGroup('10'));

  // === Zone 05: 伺服器機房 (4.20 × 2.80 m) ===
  const z05 = getZoneGroup('05');
  box(4.2, 0.08, 2.8, mat.raisedFloor, 6.7, 0.04, -5.7, z05);
  box(0.14, 3.0, 1.6, mat.wall, 4.6, 1.5, -6.3, z05);
  box(0.14, 3.0, 0.3, mat.wall, 4.6, 1.5, -4.45, z05);
  box(0.14, 0.8, 1.0, mat.wall, 4.6, 2.6, -5.1, z05);
  box(4.2, 2.9, 0.05, mat.glass, 6.7, 1.45, -4.3, z05, false, false);
  box(0.08, 2.95, 2.6, mat.woodSlat, 8.75, 1.48, -5.7, z05);
  const rackLabels = ['OVX RACK + UPS', 'GPU NODE 02', 'GPU NODE 03'];
  for (const [i, rx] of [5.55, 6.65, 7.75].entries()) {
    box(0.86, 2.28, 1.08, mat.blackFrame, rx, 1.22, -6.48, z05);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 2.12), mat.rackFront);
    front.position.set(rx, 1.22, -5.935);
    z05.add(front);
    box(0.84, 2.22, 0.03, mat.glassClear, rx, 1.22, -5.915, z05, false, false);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.025), i === 0 ? mat.amberLed : mat.greenLed);
    led.position.set(rx, 2.2, -5.92);
    rackFrontDetails(z05,rx,i);
    z05.add(led);
    animState.rackLeds.push(led);
    addNameplate(z05, rackLabels[i], rx, 2.43, -5.93, 0.72, 0.12, { bg: '#0f172a', color: '#38bdf8' });
    // 弧形藍/黃光纖下線束導入機櫃頂部
    addCableBundle(z05, [[rx - 0.12, 2.74, -6.1], [rx - 0.12, 2.6, -6.28], [rx - 0.12, 2.36, -6.36]], 0.022, mat.blueBin);
    addCableBundle(z05, [[rx + 0.12, 2.74, -6.3], [rx + 0.12, 2.58, -6.42], [rx + 0.12, 2.36, -6.46]], 0.022, mat.safetyYellow);
  }
  // 機房上方高架線槽 + 藍/黃光纖電纜束 + 精密空調側櫃
  box(3.6, 0.08, 0.42, mat.darkMetal, 6.65, 2.66, -6.2, z05);
  cyl(0.035, 0.035, 3.3, 12, mat.blueBin, 6.65, 2.74, -6.1, z05).rotation.z = Math.PI / 2;
  cyl(0.035, 0.035, 3.3, 12, mat.safetyYellow, 6.65, 2.74, -6.3, z05).rotation.z = Math.PI / 2;
  box(0.62, 1.85, 0.85, mat.whiteCabinet, 8.42, 0.96, -4.95, z05);
  box(0.04, 1.4, 0.65, mat.darkMetal, 8.1, 0.96, -4.95, z05);

  // === 基準工站 A & B (2.60 × 2.70 m · 對齊 PPTX Slide 6/7/8 多隔柵銀色鋁擠型圍欄 + 內建白色控制櫃 + 輸送帶) ===
  const makeBenchmarkCell = (parent, cx, cz, isB, phaseOffset) => {
    const W = 2.6, D = 2.7, Hcell = 2.35;
    for (const sx of [-W / 2, W / 2]) {
      for (const sz of [-D / 2, -D / 6, D / 6, D / 2]) {
        addTSlotProfile(parent, [cx + sx, 0.04, cz + sz], [cx + sx, Hcell, cz + sz], 0.056, mat.alum, mat.slotDark);
      }
      cyl(0.055, 0.06, 0.04, 16, mat.blackFrame, cx + sx, 0.02, cz - D / 2, parent);
      cyl(0.055, 0.06, 0.04, 16, mat.blackFrame, cx + sx, 0.02, cz + D / 2, parent);
      addTSlotProfile(parent, [cx + sx, Hcell, cz - D / 2], [cx + sx, Hcell, cz + D / 2], 0.054, mat.alum, mat.slotDark);
      addTSlotProfile(parent, [cx + sx, 0.14, cz - D / 2], [cx + sx, 0.14, cz + D / 2], 0.042, mat.alum, mat.slotDark);
      box(0.035, 2.08, D - 0.14, mat.glassClear, cx + sx, 1.22, cz, parent, false, false);
    }
    for (const sz of [-D / 2, D / 2]) {
      for (const sx of [-W / 6, W / 6]) {
        addTSlotProfile(parent, [cx + sx, 0.04, cz + sz], [cx + sx, Hcell, cz + sz], 0.052, mat.alum, mat.slotDark);
      }
      addTSlotProfile(parent, [cx - W / 2, Hcell, cz + sz], [cx + W / 2, Hcell, cz + sz], 0.054, mat.alum, mat.slotDark);
      addTSlotProfile(parent, [cx - W / 2, 0.14, cz + sz], [cx + W / 2, 0.14, cz + sz], 0.042, mat.alum, mat.slotDark);
      box(W - 0.14, 2.08, 0.035, mat.glassClear, cx, 1.22, cz + sz, parent, false, false);
    }
    // 內建白色前右電控機櫃（對齊 PPTX Slide 8）
    box(0.58, 0.86, 0.44, mat.whiteCabinet, cx + W / 2 - 0.36, 0.44, cz + D / 2 - 0.3, parent);
    box(0.02, 0.14, 0.02, mat.darkMetal, cx + W / 2 - 0.56, 0.55, cz + D / 2 - 0.075, parent);
    addTSlotProfile(parent, [cx - W / 2, Hcell - 0.05, cz], [cx + W / 2, Hcell - 0.05, cz], 0.055, mat.blackFrame, mat.slotDark);
    const cellFocus = new THREE.Vector3(cx, 0.9, cz + 0.1);
    for (const ox of isB ? [-0.48, 0.48] : [0]) {
      addRGBDCameraPod(parent, cx + ox, Hcell - 0.14, cz, cellFocus, mat.darkMetal, mat.alum, mat.cameraLens, mat.cyanLed);
    }
    // 工業銘牌 + HMI 觸控懸臂 + 轉角防撞柱
    addNameplate(parent, isB ? 'BENCHMARK CELL B · UR10e' : 'BENCHMARK CELL A · UR10e', cx, Hcell + 0.1, cz + D / 2, 1.05, 0.14, { bg: '#162530', color: '#99f6e4' });
    addHMIPanel(parent, cx + W / 2 + 0.18, 1.38, cz + D / 2 - 0.45, -Math.PI / 6, mat.darkMetal, mat.alum, mat.simScreen);
    for (const bx of [-W / 2 - 0.16, W / 2 + 0.16]) {
      cyl(0.045, 0.048, 0.56, 16, mat.safetyYellow, cx + bx, 0.28, cz + D / 2 + 0.14, parent);
      cyl(0.075, 0.075, 0.02, 16, mat.darkMetal, cx + bx, 0.01, cz + D / 2 + 0.14, parent);
    }
    // 三色警示燈柱 + 急停盒
    box(0.036, 1.45, 0.036, mat.blackFrame, cx + W / 2 + 0.02, 1.85, cz + D / 2 - 0.04, parent);
    cyl(0.042, 0.042, 0.075, 16, mat.redStop, cx + W / 2 + 0.02, 2.72, cz + D / 2 - 0.04, parent);
    cyl(0.042, 0.042, 0.075, 16, mat.amberLed, cx + W / 2 + 0.02, 2.64, cz + D / 2 - 0.04, parent);
    cyl(0.042, 0.042, 0.075, 16, mat.greenLed, cx + W / 2 + 0.02, 2.56, cz + D / 2 - 0.04, parent);
    box(0.11, 0.13, 0.08, mat.safetyYellow, cx + W / 2 + 0.06, 1.15, cz + D / 2 - 0.06, parent);
    cyl(0.028, 0.028, 0.04, 14, mat.redStop, cx + W / 2 + 0.11, 1.15, cz + D / 2 - 0.06, parent).rotation.z = Math.PI / 2;

    benchmarkDetails(parent,cx,cz,W,D);
    // 重型鋼座 + 8 螺栓不鏽鋼法蘭 + UR10e 機械手臂 + 雙側快換治具台
    box(0.5, 0.82, 0.5, mat.darkMetal, cx, 0.41, cz - 0.1, parent);
    box(0.58, 0.04, 0.58, mat.alum, cx, 0.02, cz - 0.1, parent);
    addBoltedPedestalAdapter(parent, cx, 0.835, cz - 0.1, 0.135, mat.alum, mat.darkMetal);
    const arm = createRobotArm(1.04, mat.robotWhite, mat.robotJoint, mat.tealAccent, mat.cameraLens);
    arm.root.position.set(cx, 0.855, cz - 0.1);
    parent.add(arm.root);
    animState.robots.push({ ...arm, phase: phaseOffset, amp: 0.35 });
    registerURSlot(parent, [cx, 0.855, cz - 0.1], 0, 0.72, phaseOffset, 0.35, [0.1, -1.32, 1.82, -2.05, -1.57, 0]);
    animState.robots.find(r => r.root === arm.root).urSlotIndex = urSlots.length - 1;

    for (const side of [-1, 1]) {
      box(0.68, 0.78, 0.92, mat.alum, cx + side * 0.74, 0.39, cz + 0.18, parent);
      box(0.72, 0.06, 0.96, mat.breadboard, cx + side * 0.74, 0.8, cz + 0.18, parent);
      box(0.24, 0.09, 0.24, isB ? mat.tealAccent : mat.woodLight, cx + side * 0.74, 0.88, cz + 0.15, parent);
      box(0.08, 0.12, 0.08, mat.darkMetal, cx + side * 0.74 + 0.16, 0.89, cz + 0.02, parent);
    }
  };
  makeBenchmarkCell(getZoneGroup('06'), -1.675, -0.15, false, 0.2);
  makeBenchmarkCell(getZoneGroup('07'), 1.675, -0.15, true, 1.9);

  // === Zone 09: 人形機器人測試區 (3.30 × 5.80 m) ===
  const z09 = getZoneGroup('09');
  for (const [w, h, d, x, y, z] of [
    [3.3, 0.012, 0.12, 7.1, 0.022, -2.85], [3.3, 0.012, 0.12, 7.1, 0.022, 2.95],
    [0.12, 0.012, 5.8, 5.45, 0.022, 0.05], [0.12, 0.012, 5.8, 8.75, 0.022, 0.05]
  ]) box(w, h, d, mat.safetyYellow, x, y, z, z09, false, true);

  // 透明多隔柵鋁擠型安全圍欄 + 雙開滑門 + 不鏽鋼拉手（對齊 PPTX Slide 9）
  box(0.035, 2.75, 5.7, mat.glassClear, 5.45, 1.42, 0.05, z09, false, false);
  box(3.2, 2.75, 0.035, mat.glassClear, 7.1, 1.42, -2.85, z09, false, false);
  box(3.2, 2.75, 0.035, mat.glassClear, 7.1, 1.42, 2.95, z09, false, false);
  for (let pz = -2.85; pz <= 2.96; pz += 1.16) {
    addTSlotProfile(z09, [5.45, 0.04, pz], [5.45, 2.85, pz], 0.06, mat.alum, mat.slotDark);
    addTSlotProfile(z09, [8.75, 0.04, pz], [8.75, 2.85, pz], 0.06, mat.alum, mat.slotDark);
  }
  addTSlotProfile(z09, [5.45, 2.85, -2.85], [5.45, 2.85, 2.95], 0.065, mat.alum, mat.slotDark);
  addTSlotProfile(z09, [5.45, 2.85, 2.95], [8.75, 2.85, 2.95], 0.065, mat.alum, mat.slotDark);
  // 兩台人形機器人白色地坪站位基準框（對齊 PPTX Slide 9）
  for (const hx of [6.55, 7.65]) {
    for (const [w, d, ox, oz] of [[0.86, 0.04, 0, -0.42], [0.86, 0.04, 0, 0.42], [0.04, 0.86, -0.42, 0], [0.04, 0.86, 0.42, 0]]) {
      box(w, 0.005, d, mat.whiteCabinet, hx + ox, 0.024, -0.2 + oz, z09, false, true);
    }
  }
  // 黃色真實工字鋼梁 (I-Beam) 天車龍門 + 圓筒防墜捲揚機（對齊 PPTX Slide 9）
  for (const pz of [-2.85, 0.05, 2.95]) {
    box(0.1, 3.22, 0.1, mat.safetyYellow, 5.55, 1.61, pz, z09);
    box(0.1, 3.22, 0.1, mat.safetyYellow, 8.65, 1.61, pz, z09);
    box(0.28, 0.05, 0.28, mat.darkMetal, 5.55, 0.025, pz, z09);
    box(0.28, 0.05, 0.28, mat.darkMetal, 8.65, 0.025, pz, z09);
    addIBeam(z09, [5.55, 3.2, pz], [8.65, 3.2, pz], 0.14, 0.22, mat.safetyYellow);
  }
  addIBeam(z09, [5.55, 3.2, -0.2], [8.65, 3.2, -0.2], 0.16, 0.24, mat.safetyYellow);
  addNameplate(z09, 'HUMANOID TEST BAY · 3.3 × 5.8 m', 7.1, 3.38, 2.96, 1.45, 0.18, { bg: '#1c261f', color: '#fde047' });

  // 高精細關節式人形機器人（圓柱四肢、膝/肘伺服鼓輪、弧形玻璃面罩）
  const makeHumanoid = (hx, hz, phase) => {
    const hum = new THREE.Group();hum.name='DYNAMIC__HUMANOID';
    hum.position.set(hx, 0, hz);
    for (const lx of [-0.115, 0.115]) {
      // 小腿 + 大腿 + 膝關節鼓輪 + 腳掌
      cyl(0.05, 0.042, 0.38, 18, mat.humanoidBody, lx, 0.25, 0, hum);
      const knee = cyl(0.048, 0.048, 0.1, 18, mat.robotJoint, lx, 0.45, 0, hum);
      knee.rotation.z = Math.PI / 2;
      cyl(0.062, 0.052, 0.38, 18, mat.humanoidBody, lx, 0.65, 0, hum);
      box(0.11, 0.055, 0.23, mat.darkMetal, lx, 0.028, 0.04, hum);
    }
    // 骨盆 + 胸甲軀幹 + 領口 + 呼吸燈條 + 背部電池組與安全吊掛背帶
    box(0.36, 0.15, 0.19, mat.robotJoint, 0, 0.89, 0, hum);
    const torso=new THREE.Mesh(equipmentBox(.41,.42,.24,.052),mat.humanoidBody);torso.position.set(0,1.19,0);torso.castShadow=true;torso.receiveShadow=true;hum.add(torso);
    for(const sx of [-1,1]){box(.12,.22,.018,mat.robotJoint,sx*.13,1.15,.123,hum);box(.075,.19,.018,mat.humanoidBody,sx*.13,1.15,.138,hum);for(const yy of [1.08,1.22]){const bolt=cyl(.009,.009,.013,12,mat.alum,sx*.13,yy,.153,hum,false);bolt.rotation.x=Math.PI/2;}}
    box(.22,.07,.19,mat.slotDark,0,.981,0,hum);
    box(0.34, 0.16, 0.26, mat.darkMetal, 0, 1.28, 0.01, hum);
    box(0.24, 0.032, 0.02, mat.cyanLed, 0, 1.3, 0.145, hum, false, false);
    box(0.26, 0.34, 0.14, mat.darkMetal, 0, 1.2, -0.17, hum);
    box(0.16, 0.025, 0.02, mat.greenLed, 0, 1.31, -0.245, hum, false, false);
    for (const sx of [-0.14, 0.14]) box(0.03, 0.38, 0.27, mat.safetyYellow, sx, 1.21, 0, hum, false, false);
    cyl(0.06, 0.075, 0.09, 18, mat.robotJoint, 0, 1.44, 0, hum);
    // 圓潤頭部 + 弧形深色感測面罩
    cyl(0.095, 0.105, 0.2, 24, mat.humanoidBody, 0, 1.59, 0, hum);
    const visor = cyl(0.1, 0.1, 0.09, 20, mat.granite, 0, 1.6, 0.018, hum, false);
    visor.scale.set(1.02, 1, 0.92);
    // 雙臂（含肩球關節、肘伺服輪、手掌）
    const makeArm = (side) => {
      const a = new THREE.Group();
      a.position.set(side * 0.265, 1.36, 0);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.064, 18, 14), mat.robotJoint);
      a.add(sh);
      cyl(0.045, 0.04, 0.26, 16, mat.humanoidBody, 0, -0.15, 0, a);
      const el = cyl(0.042, 0.042, 0.09, 16, mat.robotJoint, 0, -0.29, 0, a);
      el.rotation.z = Math.PI / 2;
      cyl(0.038, 0.032, 0.24, 16, mat.humanoidBody, 0, -0.43, 0, a);
      box(.063,.075,.043,mat.darkMetal,0,-.567,0,a);
      for(let i=0;i<4;i++){const x=-.023+i*.015;const f=box(.012,.043,.023,mat.humanoidBody,x,-.624,.003,a);f.rotation.x=.17;box(.011,.024,.017,mat.robotJoint,x,-.656,.01,a);}
      const thumb=box(.015,.045,.028,mat.humanoidBody,side*.04,-.586,.009,a);thumb.rotation.z=side*.46;
      const cap=cyl(.036,.036,.014,18,mat.alum,side*.048,-.29,0,a);cap.rotation.z=Math.PI/2;
      hum.add(a);
      return a;
    };
    const armL = makeArm(-1), armR = makeArm(1);
    humanoidDetails(hum,armL,armR);
    z09.add(hum);
    // 防墜圓筒式黃色捲揚機 + 黑色防墜織帶（對齊 PPTX Slide 9）
    cyl(0.12, 0.12, 0.22, 20, mat.safetyYellow, hx, 2.96, hz, z09).rotation.x = Math.PI / 2;
    box(0.26, 0.12, 0.22, mat.darkMetal, hx, 3.1, hz, z09);
    cyl(0.014, 0.014, 1.42, 8, mat.blackFrame, hx, 2.24, hz, z09, false);
    animState.humanoids.push({ group: hum, armL, armR, phase });
  };
  makeHumanoid(6.55, -0.2, 0.0);
  makeHumanoid(7.65, -0.2, 1.4);

  // 外側監控工程師桌 + 胡桃木上方吊櫃與暖色下櫃燈（對齊 PPTX Slide 9）
  box(0.62, 0.045, 1.35, mat.woodLight, 4.95, 0.74, 2.1, z09);
  box(0.54, 0.7, 0.42, mat.whiteCabinet, 4.95, 0.36, 2.55, z09);
  box(0.05, 0.72, 0.05, mat.darkMetal, 4.95, 0.36, 1.48, z09);
  box(0.04, 0.28, 0.46, mat.blackFrame, 5.14, 0.98, 2.1, z09);
  box(0.36, 0.72, 1.35, mat.walnut, 4.82, 2.15, 2.1, z09);
  box(0.04, 0.025, 1.25, mat.warmLed, 4.94, 1.78, 2.1, z09, false, false);

  // === Zone 10: 量測校正區 (3.45 × 1.40 m) ===
  const z10 = getZoneGroup('10');
  box(3.45, 0.08, 1.4, mat.darkMetal, -0.575, 0.86, 6.4, z10);
  box(3.35, 0.82, 1.24, mat.alum, -0.575, 0.41, 6.4, z10);
  for (const dx of [-1.75, -0.95, -0.15, 0.65]) box(0.03, 0.76, 1.28, mat.darkMetal, dx, 0.41, 6.4, z10);
  // 鏡面黑色花崗岩精密平台（含黃銅調平腳）+ 高度規 + 校正球標靶 + 校正量塊
  box(0.78, 0.14, 0.64, mat.granite, -1.55, 0.99, 6.42, z10);
  for (const fx of [-1.88, -1.22]) for (const fz of [6.15, 6.68]) cyl(0.024, 0.028, 0.04, 14, mat.brass, fx, 0.9, fz, z10);
  cyl(0.025, 0.025, 0.5, 16, mat.alum, -1.42, 1.31, 6.32, z10);
  box(0.2, 0.06, 0.12, mat.redStop, -1.42, 1.42, 6.42, z10);
  box(0.22, 0.04, 0.12, mat.woodLight, -1.78, 1.08, 6.32, z10);
  // 精密光學校正球
  cyl(0.012, 0.018, 0.16, 12, mat.darkMetal, -1.18, 1.14, 6.52, z10);
  const calSphere = new THREE.Mesh(new THREE.SphereGeometry(0.038, 24, 18), mat.robotWhite);
  calSphere.position.set(-1.18, 1.24, 6.52);
  z10.add(calSphere);
  // 棋盤格校正板
  const cbStand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.03), mat.checkerboard);
  cbStand.position.set(-0.48, 1.22, 6.52); cbStand.rotation.x = -0.18;
  z10.add(cbStand);
  // 三腳架雷射光學追蹤儀（含藍玻光學頭）
  const tr = new THREE.Group();
  tr.position.set(0.55, 0.9, 6.25);
  cyl(0.11, 0.12, 0.22, 20, mat.safetyYellow, 0, 0.42, 0, tr);
  const trackerLens = cyl(0.042, 0.042, 0.12, 18, mat.cameraLens, 0, 0.54, 0.04, tr, false);
  trackerLens.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = cyl(0.015, 0.015, 0.44, 10, mat.darkMetal, Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.12, tr);
    leg.rotation.z = Math.cos(a) * 0.42; leg.rotation.x = -Math.sin(a) * 0.42;
  }
  z10.add(tr);

  // === Zone 11: 3D 掃描區 (2.00 × 2.00 m T-Slot 四柱環繞相機 + 航太精密齒輪箱工件) ===
  const z11 = getZoneGroup('11');
  const sx = 3.05, sz = 6.1;
  const scanCenter = new THREE.Vector3(sx, 0.92, sz);
  for (const ox of [-0.95, 0.95]) {
    for (const oz of [-0.95, 0.95]) {
      addTSlotProfile(z11, [sx + ox, 0, sz + oz], [sx + ox, 2.38, sz + oz], 0.062, mat.blackFrame, mat.slotDark);
      for (const cy of [0.92, 1.78]) {
        addRGBDCameraPod(z11, sx + ox * 0.85, cy, sz + oz * 0.85, scanCenter, mat.darkMetal, mat.alum, mat.cameraLens, mat.cyanLed);
      }
    }
  }
  addTSlotProfile(z11, [sx - 0.95, 2.38, sz - 0.95], [sx + 0.95, 2.38, sz - 0.95], 0.055, mat.blackFrame, mat.slotDark);
  addTSlotProfile(z11, [sx - 0.95, 2.38, sz + 0.95], [sx + 0.95, 2.38, sz + 0.95], 0.055, mat.blackFrame, mat.slotDark);
  addTSlotProfile(z11, [sx - 0.95, 2.38, sz - 0.95], [sx - 0.95, 2.38, sz + 0.95], 0.055, mat.blackFrame, mat.slotDark);
  addTSlotProfile(z11, [sx + 0.95, 2.38, sz - 0.95], [sx + 0.95, 2.38, sz + 0.95], 0.055, mat.blackFrame, mat.slotDark);
  addNameplate(z11, '3D OPTICAL SCANNER · 2.0 × 2.0 m', sx, 2.48, sz - 0.95, 1.2, 0.14, { bg: '#111c26', color: '#67e8f9', rotY: Math.PI });

  cyl(0.47, 0.54, 0.62, 32, mat.darkMetal, sx, 0.31, sz, z11);
  const turntable = new THREE.Group();turntable.name='DYNAMIC__TURNTABLE';
  turntable.position.set(sx, 0.64, sz);
  cyl(0.51, 0.51, 0.055, 40, mat.alum, 0, 0, 0, turntable);
  const degreeRing = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.012, 8, 48), mat.brass);
  degreeRing.rotation.x = Math.PI / 2;
  degreeRing.position.y = 0.03;
  turntable.add(degreeRing);
  const gearbox = createMachinedGearboxWorkpiece(mat.alum, mat.darkMetal, mat.tealAccent);
  gearbox.position.y = 0.03;
  turntable.add(gearbox);
  z11.add(turntable);
  animState.turntable = turntable;

  const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.58, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
  scanRing.name='DYNAMIC__SCAN_RING';scanRing.rotation.x = -Math.PI / 2; scanRing.position.set(sx, 0.85, sz);
  z11.add(scanRing);
  animState.scanRing = scanRing;

  // === Zone 12: 收納充電區 (2.80 × 1.40 m) ===
  const z12 = getZoneGroup('12');
  for(const xx of [6.005,6.895])for(const zz of [6.46,6.98])addTSlotProfile(z12,[xx,.025,zz],[xx,1.95,zz],.042,mat.alum,mat.slotDark);
  for(const yy of [.095,1.95])box(.95,.03,.56,mat.darkMetal,6.45,yy,6.72,z12);
  for (let sh = 0; sh < 4; sh++) {
    const sy = 0.25 + sh * 0.45;
    box(0.92, 0.03, 0.58, mat.darkMetal, 6.45, sy, 6.72, z12);
    for(let bi=-1;bi<=1;bi++){
      const bx=6.45+bi*.29,binMat=sh%2===0?mat.blueBin:mat.clearBox;
      box(.24,.025,.36,binMat,bx,sy+.042,6.72,z12);
      for(const dx of [-.108,.108])box(.024,.15,.36,binMat,bx+dx,sy+.115,6.72,z12);
      box(.24,.15,.024,binMat,bx,sy+.115,6.888,z12);
      box(.24,.083,.024,binMat,bx,sy+.085,6.552,z12);
      box(.10,.022,.008,mat.slotDark,bx,sy+.11,6.536,z12,false,true);
    }
  }
  box(0.86, 0.012, 0.92, mat.safetyYellow, 7.45, 0.016, 6.45, z12, false, true);
  box(0.72, 0.012, 0.78, mat.floor, 7.45, 0.021, 6.45, z12, false, true);
  box(0.54, 0.34, 0.16, mat.darkMetal, 7.45, 0.17, 6.95, z12);
  // 黃銅 AMR 充電接點
  for (const cx of [-0.08, 0.08]) box(0.05, 0.06, 0.03, mat.brass, 7.45 + cx, 0.14, 6.86, z12);
  box(0.22, 0.04, 0.03, mat.greenLed, 7.45, 0.28, 6.86, z12);
  // 雙門通風電池充電櫃（前面板位於 z = 6.43；所有前飾條與銘牌獨立凸出於 z <= 6.42，絕不共面閃爍）
  box(0.84, 1.94, 0.58, mat.darkMetal, 8.32, 0.97, 6.72, z12);
  box(0.024, 1.52, 0.018, mat.alum, 8.32, 0.84, 6.418, z12);
  box(0.68, 0.055, 0.018, mat.amberLed, 8.32, 1.81, 6.418, z12);
  addNameplate(z12, 'LI-ION CHARGING · 48V', 8.32, 1.65, 6.422, 0.62, 0.11, { bg: '#1e1b18', color: '#fbbf24', rotY: Math.PI });

  // === A-01 CAD 尺寸線 ===
  const dimsGroup = new THREE.Group();
  dimsGroup.visible = false;
  const dimMat = new THREE.LineBasicMaterial({ color: 0x1e3a4c });
  const addDimLine = (pts) => dimsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), dimMat));
  addDimLine([[-9, 0.05, 8.4], [9, 0.05, 8.4]]);
  addDimLine([[-9, 0.05, 7.55], [-9, 0.05, 8.7]]);
  addDimLine([[9, 0.05, 7.55], [9, 0.05, 8.7]]);
  addDimLine([[-10.1, 0.05, -7.35], [-10.1, 0.05, 7.35]]);
  addDimLine([[-9.2, 0.05, -7.35], [-10.4, 0.05, -7.35]]);
  addDimLine([[-9.2, 0.05, 7.35], [-10.4, 0.05, 7.35]]);
  scene.add(dimsGroup);

  function updateAnimation(t) {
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
    for (const r of animState.robots) {
      if (!r.root.visible) continue;
      const p = t * 1.15 + r.phase;
      r.turret.rotation.y = Math.sin(p * 0.7) * r.amp;
      r.upperPivot.rotation.z = -0.32 + Math.sin(p) * 0.22;
      r.forePivot.rotation.z = 0.68 + Math.cos(p * 1.2) * 0.26;
    }
    for (const ur of animState.urRobots) {
      const p = t * 1.05 + ur.phase;
      const b = ur.basePose;
      const motion=ur.root.scale.x===.58?.24:1;
      ur.applyPose([
        b[0] + Math.sin(p * 0.65) * ur.amp,
        b[1] + Math.sin(p) * 0.18 * motion,
        b[2] + Math.cos(p * 1.1) * 0.22 * motion,
        b[3] + Math.sin(p * 0.9) * 0.16 * motion,
        b[4],
        b[5] + Math.sin(p * 0.8) * 0.35
      ]);
    }
    if (animState.turntable) animState.turntable.rotation.y = t * 0.85;
    if (animState.scanRing) animState.scanRing.position.y = 0.72 + (Math.sin(t * 2.1) * 0.5 + 0.5) * 0.62;
    dustMotes.rotation.y = t * 0.015;
    dustMotes.position.y = Math.sin(t * 0.35) * 0.08;
    for (const h of animState.humanoids) {
      const p = t * 1.4 + h.phase;
      h.group.position.y = Math.abs(Math.sin(p * 0.8)) * 0.015;
      h.armL.rotation.x = Math.sin(p) * 0.14;
      h.armR.rotation.x = -Math.sin(p) * 0.14;
    }
  }

  const atlasMaterials=prepareAtlas(scene,[mat.wall,ceilingMat,mat.alum,mat.breadboard,mat.raisedFloor,mat.walnut]);
  let isolatedLighting=false;
  const atlasReady=options.offline?Promise.resolve(false):new Promise(resolve=>{
    new THREE.TextureLoader().load('./data/lighting/interior-v3.jpg',t=>{
      t.colorSpace=THREE.SRGBColorSpace;t.channel=1;
      for(const m of atlasMaterials){m.lightMap=t;m.lightMapIntensity=isolatedLighting?0:.88;m.needsUpdate=true;}
      resolve(true);
    },undefined,()=>resolve(false));
  });
  function setCutawayMode(isCutaway) {
    shellFullWalls.visible = !isCutaway;
    shellHighTop.visible = !isCutaway;
    shellCutawayOnly.visible = isCutaway;
  }
  function applyZoneIsolation(selectedId, isolated) {
    for (const [id, g] of zoneGroups) g.visible = !isolated || id === selectedId;
    isolatedLighting=isolated;
    for(const m of atlasMaterials)m.lightMapIntensity=isolated?0:.88;
    if(floorMat.lightMap)floorMat.lightMapIntensity=isolated?0:.70;
  }

  setCutawayMode(true);
  const detailCounts=batchDetails(scene);console.info('Facility manufacturing details',detailCounts);
  updateAnimation(0);

  // 非同步升級為官方 Universal Robots UR10e 41K 三角面高精網格（與 showcase V5.0 同級）
  const robotReady=loadUR10eAssets('./showcase/assets/ur10e/').then(() => {
    for (const r of animState.robots) {
      if (r.urSlotIndex === undefined) continue;
      const slot = urSlots[r.urSlotIndex];
      const ur = createUR10eInstance(slot.scale, urMats, slot.basePose);
      ur.root.position.set(...slot.pos);
      ur.root.rotation.y = slot.rotY;
      slot.parent.add(ur.root);
      animState.urRobots.push({ ...ur, phase: slot.phase, amp: slot.amp });
      r.root.visible = false;
    }
    const counts=batchDetails(scene);console.info('Manufacturing detail draw calls',counts);
    updateAnimation(0);
    return animState.urRobots.length;
  }).catch((err) => console.warn('UR10e fallback active:', err));

  const localProbe=(path,ids)=>options.offline?Promise.resolve(false):Promise.all([surfaceReady,robotReady,atlasReady]).then(()=>new Promise(resolve=>{
    new RGBELoader().load(path,hdr=>{
      let pmrem=null;
      try{
        hdr.mapping=THREE.EquirectangularReflectionMapping;
        pmrem=new THREE.PMREMGenerator(renderer);
        const baked=pmrem.fromEquirectangular(hdr).texture;
        const localMats=new Map();
        for(const id of ids)zoneGroups.get(id)?.traverse(o=>{
          if(!o.isMesh||Array.isArray(o.material))return;
          const m=o.material;
          if(!m.isMeshStandardMaterial||m.transparent||!(m.metalness>.40||m.clearcoat>.25))return;
          if(!localMats.has(m.uuid)){
            const copy=m.clone();copy.envMap=baked;copy.envMapIntensity=Math.min(m.envMapIntensity||1,1.1);copy.needsUpdate=true;localMats.set(m.uuid,copy);
          }
          o.material=localMats.get(m.uuid);
          if(o.material.lightMap&&!atlasMaterials.includes(o.material))atlasMaterials.push(o.material);
        });
        resolve(true);
      }catch(e){console.warn('Baked reflection unavailable',e);resolve(false);}
      finally{hdr.dispose();pmrem?.dispose();}
    },undefined,e=>{console.warn('Baked reflection probe unavailable',e);resolve(false);});
  }));
  const probeReady=localProbe('./data/lighting/benchmark-probe.hdr?v=detail-2',['06','07']);
  const captureReady=localProbe('./data/lighting/capture-v3.hdr',['03','04']);
  const ready=Promise.all([surfaceReady,robotReady,Promise.all([giReady,probeReady,atlasReady,captureReady])]);
  return { scene, zoneGroups, dimsGroup, ceilingGroup, reflector, ready, setCutawayMode, applyZoneIsolation, updateAnimation };
}
