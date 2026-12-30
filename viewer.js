import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { SITE, ZONES, ZONES_BY_NUMBER, PRESET_VIEWS } from './data/layout-80ping.js?v=5';
import { buildRobotGymScene } from './scene-builder.js?v=realism-5';
import { cinematicRenderer } from './realism.js?v=realism-5';

const $ = (id) => document.getElementById(id);
const mount = $('canvas-mount');
const wrap = $('canvas-wrap');
const markerLayer = $('markers');

let renderer, camera, controls, world, film;
let offline=false, offlineImage=null, offlineKey=null;
let selectedId = null;
let closeUp=false;
const closeViews=['macro','paired','human'];
function inspection(name){
  const on=closeViews.includes(name);
  closeUp=on;
  if(!offline)controls.minDistance=on?.38:1.4;
  document.querySelector('.minimap').hidden=on;
  wrap.classList.toggle('inspection',on);
  $('render-mode').href=(offline?'?mode=live':'?stills=1')+(on||name==='entry'||name==='01'?'&view='+name:'');
}
let isolated = false;
let cutawayAuto = true;

// 3D marker & CAD dim label references
const zoneMarkers = [];
const dimLabels = [];

// Smooth point-to-point camera transition ("glide")
let glide = null; // { startPos, endPos, startTarget, endTarget, startTime, duration }

// One-take continuous tour state
const tour = {
  active: false,
  paused: false,
  progress: 0, // 0..1
  speed: 1.0,
  totalDuration: 0,
  stops: [], // [{ zone, startU, dwellStartU, dwellEndU, endU }]
  posCurve: null,
  targetCurve: null,
  lastTick: 0
};

const clock = new THREE.Clock();

/**
 * 建置「一鏡到底」連續電影級導覽路徑
 * 透過各區 approach 中繼點 + 鑑賞停留區間，確保穿廊順暢、絕不穿牆。
 */
function buildOneTakeTour() {
  const posKeyframes = [];
  const tgtKeyframes = [];
  const segments = []; // { kind: 'intro'|'zone'|'outro', zone?, weight }

  const pushKF = (pos, target, weight, kind, zone = null) => {
    posKeyframes.push(new THREE.Vector3(...pos));
    tgtKeyframes.push(new THREE.Vector3(...target));
    segments.push({ weight, kind, zone });
  };

  // 開場：全場鳥瞰 → 俯衝進入主入口 DW 140（留足門框餘裕）
  pushKF(PRESET_VIEWS.overview.pos, PRESET_VIEWS.overview.target, 2.4, 'intro');
  pushKF([-2.8, 2.26, 13.45], [-3.8, 1.56, 7.35], 1.7, 'intro');
  pushKF(PRESET_VIEWS.entry.pos, PRESET_VIEWS.entry.target, 2.6, 'intro');
  pushKF([-3.8, 1.59, 8.52], [-3.87, 1.48, 5.45], 1.7, 'intro');

  // 依 12 頁簡報順序串聯所有分區
  for (const z of ZONES) {
    // Return through the 1 m opening instead of crossing the showroom glazing.
    if(z.id==='02'){
      pushKF([-5.56,1.6,5.38],[-4.81,1.52,5.54],1.3,'transit',z);
      pushKF([-4.29,1.64,5.54],[-4.07,1.49,3.31],1.3,'transit',z);
    }
    if (z.approach) {
      for (const ap of z.approach) {
        pushKF(ap, z.camera.target, 1.4, 'transit', z);
      }
    }
    // 進入鑑賞視角並微幅橫移/呼吸（保持「一鏡到底」持續流動感）
    const p = z.camera.pos;
    const t = z.camera.target;
    const dx = (t[0] - p[0]) * 0.06;
    const dz = (t[2] - p[2]) * 0.06;
    pushKF(p, t, 1.8, 'zone', z);
    pushKF([p[0] + dx - dz * 0.55, p[1] - 0.04, p[2] + dz + dx * 0.55], t, z.tourDuration || 3.6, 'zone', z);
  }

  // 收尾：從量測校正區緩緩拉升回英雄鳥瞰視角
  pushKF([-1.2, 3.4, 4.2], [0.5, 1.0, -0.5], 2.2, 'outro');
  pushKF([8.5, 9.5, 11.8], [0, 0.5, -0.2], 2.6, 'outro');
  pushKF(PRESET_VIEWS.overview.pos, PRESET_VIEWS.overview.target, 2.0, 'outro');

  const totalWeight = segments.reduce((a, s) => a + s.weight, 0);
  const cumulative = [];
  let acc = 0;
  for (const s of segments) {
    cumulative.push(acc / totalWeight);
    acc += s.weight;
  }

  // 建立 Catmull-Rom 樣條曲線（用 centripetal 避免轉角過衝）
  tour.posCurve = new THREE.CatmullRomCurve3(posKeyframes, false, 'centripetal', 0.45);
  tour.targetCurve = new THREE.CatmullRomCurve3(tgtKeyframes, false, 'centripetal', 0.45);
  tour.totalDuration = Math.max(46, Math.round(totalWeight * 0.68));

  // 建立各區在 progress (0..1) 上對應的起點供時間軸跳轉
  const n = posKeyframes.length - 1;
  tour.entryStart=1/n;
  tour.portal=posKeyframes.findIndex(p=>p.equals(new THREE.Vector3(...PRESET_VIEWS.entry.pos)))/n;
  tour.stops = ZONES.map((z) => {
    const idx = segments.findIndex((s) => s.kind === 'zone' && s.zone && s.zone.id === z.id);
    const endIdx = segments.map((s, i) => (s.kind === 'zone' && s.zone && s.zone.id === z.id ? i : -1)).filter((i) => i >= 0).pop();
    return {
      zone: z,
      u: idx / n,
      endU: Math.min(1, (endIdx + 0.5) / n)
    };
  });
}

function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', 'RobotGym 80 坪互動式 3D 場域');
  mount.appendChild(renderer.domElement);

  camera = new THREE.PerspectiveCamera(48, 1, 0.08, 160);
  camera.position.set(...PRESET_VIEWS.overview.pos);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...PRESET_VIEWS.overview.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.4;
  controls.maxDistance = 38;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  controls.update();

  // 使用者手動拖曳時自動暫停一鏡到底導覽與滑行
  controls.addEventListener('start', () => {
    glide = null;
    if (tour.active && !tour.paused) {
      setTourPaused(true);
    }
  });

  world = buildRobotGymScene(renderer);
  try {film = cinematicRenderer(renderer);} catch (e) {console.warn('Standard render fallback',e);}
  world.ready.then(([,count,lighting])=>{if(!offline)$('status').textContent=`80.04 坪 · 12 區 · ${count??0} 台 UR10e · ${lighting?.[0]&&lighting?.[2]?'室內間接光 · ':''}${lighting?.[1]&&lighting?.[3]?'局部 HDR · ':''}即時 PBR`;});

  const resize = () => {
    const w = Math.max(wrap.clientWidth, 1);
    const h = Math.max(wrap.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    film?.resize();
  };
  new ResizeObserver(resize).observe(wrap);
  resize();
}

function renderSidebarZones() {
  const list = $('zone-list');
  list.replaceChildren();
  for (const z of ZONES_BY_NUMBER) {
    const b = document.createElement('button');
    b.className = 'zone-row';
    b.dataset.zone = z.id;
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `
      <span class="zone-key" style="background:${z.color}">${z.id}</span>
      <span>
        <span class="zone-name">${z.title}</span>
        <span class="zone-en">${z.dimText} · ${z.en}</span>
      </span>
      <span class="zone-area">${z.area}<small> m²</small></span>
    `;
    b.addEventListener('click', () => goToZone(z.id));
    list.appendChild(b);
  }
}

function createMarkers() {
  markerLayer.replaceChildren();
  zoneMarkers.length = 0;
  dimLabels.length = 0;

  for (const z of ZONES_BY_NUMBER) {
    const el = document.createElement('button');
    el.className = 'marker';
    el.dataset.zone = z.id;
    el.title = `${z.title} · ${z.dimText}`;
    el.innerHTML = `<span class="marker-no" style="background:${z.color}">${z.id}</span><span class="marker-name">${z.title}</span>`;
    el.addEventListener('click', () => goToZone(z.id));
    markerLayer.appendChild(el);
    const [x0, x1, z0, z1] = z.rect;
    zoneMarkers.push({
      id: z.id,
      el,
      pos: z.id === '08'
        ? new THREE.Vector3(0, 0.45, 2.28)
        : new THREE.Vector3((x0 + x1) / 2, 2.55, (z0 + z1) / 2)
    });
  }

  const dims = [
    ['18.00 m', [0, 0.35, 8.55]],
    ['14.70 m', [-10.25, 0.35, 0]],
    ['DW 140', [-3.8, 0.65, 7.85]],
    ['AMR 8.40 × 5.10 m', [0, 0.35, 2.75]]
  ];
  for (const [txt, p] of dims) {
    const d = document.createElement('div');
    d.className = 'dim-label';
    d.textContent = txt;
    markerLayer.appendChild(d);
    dimLabels.push({ el: d, pos: new THREE.Vector3(...p) });
  }
}

function renderMiniMap() {
  const svg = $('minimap-svg');
  if (!svg) return;
  const W = SITE.width;
  const D = SITE.depth;
  const pad = 0.8;
  svg.setAttribute('viewBox', `${-W / 2 - pad} ${-D / 2 - pad} ${W + pad * 2} ${D + pad * 2}`);
  let markup = `<rect x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}" fill="#eef3f5" stroke="#304856" stroke-width="0.22"/>`;
  // AMR loop
  const l = SITE.amrLoop;
  markup += `<rect x="${l.x0}" y="${l.z0}" width="${l.width}" height="${l.depth}" rx="${l.cornerRadius}" fill="none" stroke="#e0a512" stroke-width="0.18" stroke-dasharray="0.45 0.3"/>`;
  // Zones
  for (const z of ZONES_BY_NUMBER) {
    if (z.id === '08') continue;
    const [x0, x1, z0, z1] = z.rect;
    markup += `<rect class="mm-zone" data-zone="${z.id}" x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" fill="${z.color}" fill-opacity="0.24" stroke="${z.color}" stroke-width="0.1"/>`;
  }
  // Main entrance indicator
  markup += `<line x1="-4.5" y1="${D / 2}" x2="-3.1" y2="${D / 2}" stroke="#0d9488" stroke-width="0.34"/>`;
  // Camera cone + dot
  markup += `<g id="mm-cam"><polygon id="mm-cone" points="0,0 -1.2,-2.4 1.2,-2.4" fill="rgba(8,126,133,0.28)"/><circle r="0.42" fill="#087e85" stroke="#fff" stroke-width="0.14"/></g>`;
  svg.innerHTML = markup;
  svg.querySelectorAll('.mm-zone').forEach((rect) => {
    rect.style.cursor = 'pointer';
    rect.addEventListener('click', () => goToZone(rect.dataset.zone));
  });
}

function updateMiniMap() {
  const camG = $('mm-cam');
  if (!camG) return;
  const cx = THREE.MathUtils.clamp(camera.position.x, -SITE.width / 2 - 0.5, SITE.width / 2 + 0.5);
  const cz = THREE.MathUtils.clamp(camera.position.z, -SITE.depth / 2 - 0.5, SITE.depth / 2 + 0.5);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const deg = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
  camG.setAttribute('transform', `translate(${cx.toFixed(2)},${cz.toFixed(2)}) rotate(${deg.toFixed(1)})`);

  document.querySelectorAll('.mm-zone').forEach((r) => {
    const active = r.dataset.zone === selectedId;
    r.setAttribute('fill-opacity', active ? '0.58' : '0.22');
    r.setAttribute('stroke-width', active ? '0.22' : '0.1');
  });
}

function startGlide(endPos, endTarget, duration = 1.25) {
  if(offline){camera.position.set(...endPos);controls.target.set(...endTarget);controls.update();return;}
  glide = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...endPos),
    startTarget: controls.target.clone(),
    endTarget: new THREE.Vector3(...endTarget),
    startTime: performance.now(),
    duration: duration * 1000
  };
  // Use the same doorway spline when switching directly between these two views.
  const entry=new THREE.Vector3(...PRESET_VIEWS.entry.pos);
  const gallery=new THREE.Vector3(...ZONES[0].camera.pos);
  const inbound=glide.startPos.distanceTo(entry)<.12 && glide.endPos.equals(gallery);
  const outbound=glide.startPos.distanceTo(gallery)<.12 && glide.endPos.equals(entry);
  if(inbound||outbound){
    glide.route=inbound?[tour.portal,tour.stops[0].u]:[tour.stops[0].u,tour.portal];
    glide.duration=5400;
  }
}

function selectZoneUI(z) {
  selectedId = z ? z.id : null;
  document.querySelectorAll('.zone-row').forEach((b) => {
    const on = b.dataset.zone === selectedId;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  zoneMarkers.forEach((m) => m.el.classList.toggle('active', m.id === selectedId));

  const card = $('selected-card');
  const clearBtn = $('clear-zone');
  const hud = $('tour-caption');
  if (!z) {
    card.hidden = true;
    clearBtn.disabled = true;
    if (hud) hud.classList.remove('visible');
    $('view-current').textContent = '全場鳥瞰';
    world.applyZoneIsolation(null, false);
    return;
  }

  clearBtn.disabled = false;
  card.hidden = false;
  $('selected-chip').style.background = z.color;
  $('selected-name').textContent = `${z.id} ${z.title}`;
  $('selected-detail').textContent = z.desc;
  $('selected-area').textContent = `${z.dimText} · ${z.area} m²`;
  $('selected-metric').textContent = z.metric;
  $('view-current').textContent = `${z.id} · ${z.title}`;
  world.applyZoneIsolation(z.id, isolated);

  // Sync cinematic floating caption
  if (hud) {
    $('cap-badge').textContent = z.id;
    $('cap-badge').style.background = z.color;
    $('cap-title').textContent = z.title;
    $('cap-en').textContent = `${z.en} · ${z.dimText}`;
    $('cap-list').innerHTML = z.bullets.map((t) => `<li>${t}</li>`).join('');
    const linkEl = $('cap-showcase-link');
    if (linkEl) linkEl.hidden = !(z.id === '04' || z.id === '06' || z.id === '07');
    hud.classList.add('visible');
  }
}

function goToZone(id) {
  inspection(id);
  const z = ZONES.find((item) => item.id === id);
  if (!z) return;
  if (tour.active) {
    setTourActive(false);
  }
  selectZoneUI(z);
  startGlide(z.camera.pos, z.camera.target, 1.35);
  if(offline)showOfflineView(z.id);
  document.querySelectorAll('.view-btn').forEach((b) => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
}

function setPresetView(name) {
  const v = PRESET_VIEWS[name];
  if (!v) return;
  inspection(name);
  if (tour.active) setTourActive(false);
  if (closeUp || name === 'entry' || name === 'overview' || name === 'top') {
    selectZoneUI(null);
  }
  startGlide(v.pos, v.target, 1.15);
  if(offline)showOfflineView(name);
  $('view-current').textContent = v.name;
  document.querySelectorAll('.view-btn').forEach((el) => {
    const on = el.dataset.view === name;
    el.classList.toggle('active', on);
    el.setAttribute('aria-pressed', String(on));
  });
}

function setTourActive(active) {
  tour.active = active;
  tour.paused = false;
  tour.lastTick = performance.now();
  const btn = $('btn-tour');
  const bar = $('tour-bar');
  btn.classList.toggle('playing', active);
  btn.setAttribute('aria-pressed', String(active));
  btn.innerHTML = active
    ? '<span>■</span> 停止導覽'
    : offline?'<span>▶</span> 逐區影像導覽':'<span>▶</span> 一鏡到底 3D 看房';
  bar.classList.toggle('visible', active);
  if (active) {
    inspection(false);
    glide = null;
    isolated = false;
    $('isolate').setAttribute('aria-pressed', 'false');
    $('isolate').textContent = '僅顯示此區域';
    world.applyZoneIsolation(null, false);
    if (tour.progress >= 0.995) tour.progress = 0;
    $('tour-play-icon').textContent = '❚❚';
    $('view-current').textContent = offline?'逐區影像導覽中':'一鏡到底導覽中';
    document.querySelectorAll('.view-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
  } else {
    $('tour-caption').classList.remove('visible');
  }
}

function setTourPaused(paused) {
  tour.paused = paused;
  tour.lastTick = performance.now();
  $('tour-play-icon').textContent = paused ? '▶' : '❚❚';
  $('view-current').textContent = paused ? '導覽已暫停' : offline?'逐區影像導覽中':'一鏡到底導覽中';
}

function renderTourTicks() {
  const track = $('tour-ticks');
  if (!track) return;
  track.innerHTML = tour.stops
    .map((s) => `<button class="tour-tick" data-u="${s.u.toFixed(4)}" style="left:${(s.u * 100).toFixed(2)}%;background:${s.zone.color}" title="${s.zone.id} ${s.zone.title}"></button>`)
    .join('');
  track.querySelectorAll('.tour-tick').forEach((tick) => {
    tick.addEventListener('click', (e) => {
      e.stopPropagation();
      tour.progress = parseFloat(tick.dataset.u);
      applyTourPose(tour.progress);
      if (!tour.active) setTourActive(true);
      setTourPaused(false);
    });
  });
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function applyTourPose(u) {
  const t = THREE.MathUtils.clamp(u, 0, 1);
  const pos = tour.posCurve.getPoint(t);
  const tgt = tour.targetCurve.getPoint(t);
  camera.position.copy(pos);
  controls.target.copy(tgt);
  controls.update();

  // 更新進度條
  $('tour-scrubber').value = String(Math.round(t * 1000));
  $('tour-time').textContent = `${formatTime(t * tour.totalDuration)} / ${formatTime(tour.totalDuration)}`;

  // 找出目前對應分區並同步字幕卡
  const hit = tour.stops.find((s) => t >= s.u - 0.012 && t <= s.endU + 0.01);
  if(offline){
    const stop=hit||tour.stops.filter(s=>s.u<=t).at(-1);
    const zone=t<tour.stops[0].u-.012||t>tour.stops.at(-1).endU+.02?null:stop?.zone;
    showOfflineView(zone?.id||(t>=tour.entryStart && t<tour.stops[0].u?'entry':'overview'));
    if(selectedId!==(zone?.id||null))selectZoneUI(zone||null);
    return;
  }
  if (hit && selectedId !== hit.zone.id) {
    selectZoneUI(hit.zone);
    $('view-current').textContent = `導覽 · ${hit.zone.id} ${hit.zone.title}`;
  } else if (!hit && selectedId !== null && (t < 0.08 || t > 0.94)) {
    selectedId = null;
    $('tour-caption').classList.remove('visible');
    $('view-current').textContent = t < 0.1 ? '一鏡到底 · 全場開場' : '一鏡到底 · 總覽收尾';
  }
}

function stepTourZone(delta) {
  if (!tour.stops.length) return;
  let curIdx = tour.stops.findIndex((s) => s.zone.id === selectedId);
  if (curIdx < 0) curIdx = delta > 0 ? -1 : tour.stops.length;
  const nextIdx = (curIdx + delta + tour.stops.length) % tour.stops.length;
  const targetStop = tour.stops[nextIdx];
  tour.progress = targetStop.u;
  if (!tour.active) {
    goToZone(targetStop.zone.id);
  } else {
    applyTourPose(tour.progress);
  }
}

function updateOverlays() {
  const showLabels = (camera.position.z<7.35 || camera.position.y>3.9) && !closeUp && $('toggle-labels').checked && !tour.active && !(camera.position.y < 3.6 && selectedId);
  const showDims = !closeUp && $('toggle-dims').checked;
  const project = (el, worldPos, visible) => {
    if (!visible) { el.hidden = true; return; }
    const q = worldPos.clone().project(camera);
    const inView = q.z >= -1 && q.z <= 1 && Math.abs(q.x) < 0.96 && Math.abs(q.y) < 0.92;
    el.hidden = !inView;
    if (inView) {
      el.style.left = `${(q.x + 1) * 50}%`;
      el.style.top = `${(1 - q.y) * 50}%`;
    }
  };
  for (const m of zoneMarkers) project(m.el, m.pos, showLabels && (!isolated || m.id === selectedId));
  for (const d of dimLabels) project(d.el, d.pos, showDims);
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const elapsed = clock.getElapsedTime();

  // 更新機器人、AMR、轉台與人形微動畫
  if(!offline)world.updateAnimation(elapsed);

  // 一鏡到底導覽播放
  if (tour.active && !tour.paused) {
    const dt = Math.min((now - tour.lastTick) / 1000, 0.1);
    tour.lastTick = now;
    tour.progress += (dt * tour.speed) / tour.totalDuration;
    if (tour.progress >= 1) {
      tour.progress = 1;
      applyTourPose(1);
      setTourActive(false);
      $('view-current').textContent = '導覽完成 · 全場鳥瞰';
    } else {
      applyTourPose(tour.progress);
    }
  } else if (glide) {
    const raw = Math.min(1, (now - glide.startTime) / glide.duration);
    // Ease in-out cubic
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    if(glide.route){
      const u=THREE.MathUtils.lerp(...glide.route,raw*raw*(3-2*raw));
      camera.position.copy(tour.posCurve.getPoint(u));
      controls.target.copy(tour.targetCurve.getPoint(u));
    }else{
      camera.position.lerpVectors(glide.startPos, glide.endPos, e);
      controls.target.lerpVectors(glide.startTarget, glide.endTarget, e);
    }
    if (raw >= 1) glide = null;
  }

  controls.update();

  // 自動剖切：鏡頭低於 3.6m 進入室內看房時顯示完整牆面與玻璃門框，高空鳥瞰自動剖切
  if(!offline){
    const cut=camera.position.y>3.9;
    if (cutawayAuto) world.setCutawayMode(cut);
    world.ceilingGroup.visible=$('toggle-ceiling').checked&&!cut;
    const quality=$('toggle-quality').checked;
    if(world.reflector)world.reflector.visible=quality&&!cut&&!!film;
    if(film&&quality){
      try{film.render(world.scene,camera);}catch(e){console.warn('Disabling cinematic pass',e);film.dispose();film=null;renderer.setRenderTarget(null);renderer.render(world.scene,camera);}
    }else renderer.render(world.scene,camera);
    updateOverlays();
  }
  updateMiniMap();
}

function bindEvents() {
  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => setPresetView(btn.dataset.view));
  });
  $('btn-tour').addEventListener('click', () => {
    if (tour.active) setTourActive(false);
    else {
      if (tour.progress >= 0.99) tour.progress = 0;
      setTourActive(true);
    }
  });
  $('tour-toggle').addEventListener('click', () => {
    if (!tour.active) setTourActive(true);
    else setTourPaused(!tour.paused);
  });
  $('tour-prev').addEventListener('click', () => stepTourZone(-1));
  $('tour-next').addEventListener('click', () => stepTourZone(1));
  $('tour-scrubber').addEventListener('input', (e) => {
    tour.progress = parseInt(e.target.value, 10) / 1000;
    applyTourPose(tour.progress);
  });
  $('tour-speed').addEventListener('change', (e) => {
    tour.speed = parseFloat(e.target.value);
  });
  $('clear-zone').addEventListener('click', () => {
    isolated = false;
    $('isolate').setAttribute('aria-pressed', 'false');
    $('isolate').textContent = '僅顯示此區域';
    setPresetView('overview');
  });
  $('isolate').addEventListener('click', () => {
    isolated = !isolated;
    $('isolate').setAttribute('aria-pressed', String(isolated));
    $('isolate').textContent = isolated ? '顯示全部區域' : '僅顯示此區域';
    world.applyZoneIsolation(selectedId, isolated);
  });
  $('toggle-dims').addEventListener('change', (e) => {
    world.dimsGroup.visible = e.target.checked;
  });
  $('toggle-ceiling').addEventListener('change', (e) => {
    world.ceilingGroup.visible = e.target.checked;
  });
  $('toggle-walls').addEventListener('change', (e) => {
    cutawayAuto = false;
    world.setCutawayMode(!e.target.checked);
  });
  $('zoom-in').addEventListener('click', () => {
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target).multiplyScalar(0.8);
    if (dir.length() > controls.minDistance) {
      camera.position.copy(controls.target).add(dir);
    }
  });
  $('zoom-out').addEventListener('click', () => {
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target).multiplyScalar(1.25);
    if (dir.length() < controls.maxDistance) {
      camera.position.copy(controls.target).add(dir);
    }
  });
  $('reset').addEventListener('click', () => setPresetView('overview'));
  $('fullscreen').addEventListener('click', async () => {
    const shell = $('view-shell');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (shell.requestFullscreen) await shell.requestFullscreen();
      else shell.classList.toggle('pseudo-fullscreen');
    } catch {
      shell.classList.toggle('pseudo-fullscreen');
    }
  });
  // 鍵盤快捷鍵
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!tour.active) setTourActive(true);
      else setTourPaused(!tour.paused);
    } else if (e.code === 'ArrowRight') stepTourZone(1);
    else if (e.code === 'ArrowLeft') stepTourZone(-1);
    else if (e.key === 'Escape' && tour.active) setTourActive(false);
  });
}

function showOfflineView(key){
  if(key===offlineKey)return;
  offlineKey=key;
  offlineImage.alt=key==='overview'?'80 坪全場鳥瞰':(ZONES.find(z=>z.id===key)?.title||PRESET_VIEWS[key]?.name||'場景預覽');
  offlineImage.src='./data/tour/preview-'+key+'.jpg?v=detail-5';
}
function initOffline(){
  offline=true;try{renderer?.dispose();}catch{}
  mount.replaceChildren();
  offlineImage=new Image();offlineImage.className='offline-frame';mount.appendChild(offlineImage);
  offlineImage.onerror=()=>{if(offlineKey!=='overview')showOfflineView('overview');};
  camera=new THREE.PerspectiveCamera(48,1,.08,160);camera.position.set(...PRESET_VIEWS.overview.pos);
  controls={target:new THREE.Vector3(...PRESET_VIEWS.overview.target),update(){camera.lookAt(this.target);camera.updateMatrixWorld(true);}};
  controls.update();
  world={applyZoneIsolation(){},setCutawayMode(){},dimsGroup:{},ceilingGroup:{}};
  showOfflineView('overview');
  for(const id of ['toggle-labels','toggle-dims','toggle-walls','toggle-ceiling','toggle-quality','zoom-in','zoom-out','isolate'])$(id).disabled=true;
  $('btn-tour').innerHTML='<span>▶</span> 逐區影像導覽';
  $('render-mode').href='./';$('render-mode').textContent='即時 3D';
  $('viewport-mode').textContent='80 坪 · Blender 離線渲染';
  $('gesture-hint').textContent='Space 播放 · ←/→ 切區';
  $('status').textContent='Blender 離線渲染 · 逐區影像導覽；即時一鏡到底需 WebGL 2';
  // Preload the other images after the first paint.
  setTimeout(()=>{for(const key of [...Object.keys(PRESET_VIEWS),...ZONES.map(z=>z.id)]){const pic=new Image();pic.src='./data/tour/preview-'+key+'.jpg?v=detail-5';}},1200);
}
if(new URLSearchParams(location.search).get('stills')==='1')initOffline();
else try {initRenderer();} catch(err){console.warn('WebGL unavailable, using exact-model stills',err);initOffline();}
try {
  renderSidebarZones();
  if(!offline)createMarkers();
  renderMiniMap();
  buildOneTakeTour();
  renderTourTicks();
  bindEvents();
  const initialView=new URLSearchParams(location.search).get('view');
  if(initialView==='01'){
    goToZone('01');glide=null;
    const v=ZONES[0].camera;
    camera.position.set(...v.pos);controls.target.set(...v.target);controls.update();
  }else if(initialView==="entry"  || closeViews.includes(initialView)){
    setPresetView(initialView);glide=null;
    camera.position.set(...PRESET_VIEWS[initialView].pos);
    controls.target.set(...PRESET_VIEWS[initialView].target);controls.update();
  }
  $('loading').hidden = true;
  if(!offline)$('status').textContent = '80.04 坪 · 12 區 · 電影畫質 PBR 場景載入中';
  animate();
} catch (err) {
  console.error(err);
  const l = $('loading');
  l.hidden = false;
  l.classList.add('error');
  $('loading-title').textContent = '無法啟動 3D 場景';
  $('loading-text').textContent = '請使用支援 WebGL 2 的新版瀏覽器開啟。';
}
