import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';

const $=id=>document.getElementById(id);
const mount=$('canvas-mount'), wrap=$('canvas-wrap'), markerLayer=$('markers');
let data, renderer, camera, controls, scene, model, labelElements=[], dimensionGroup, selected=null, isolated=false, currentView='overview', dirty=true;
const zoneGroups=new Map(), zonesById=new Map(), dimensionLabels=[];
const focusBox=new THREE.Group();
let targetSpan=42, aspect=1, mouseStart=null, ready=false;
const views={
  overview:{name:'全場鳥瞰',pos:[52,66,71],target:[0,.3,0],span:42,width:65},
  top:{name:'正交俯視',pos:[0,75,.0001],target:[0,0,0],span:34,width:55},
  work:{name:'採集工站近景',pos:[-3,10,11],target:[-12,1,-1.2],span:13.5,width:19},
  entry:{name:'接待及公共通道',pos:[12,14,26],target:[1.25,1,8],span:17,width:23}
};
let minWidth=65;
const BLEND_ROT=-Math.PI/2;
const dummy=new THREE.Object3D();

function initScene(){
  renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.setClearColor(0xdce6e9);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.19;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
  renderer.domElement.setAttribute('aria-label','拖曳以旋轉 RobotGym 三維模型');renderer.domElement.tabIndex=0;
  mount.appendChild(renderer.domElement);
  scene=new THREE.Scene();scene.background=new THREE.Color('#d9e4e7');
  camera=new THREE.OrthographicCamera(-35,35,25,-25,.05,250);
  camera.position.set(...views.overview.pos);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.target.set(...views.overview.target);
  controls.enableDamping=true;controls.dampingFactor=.085;controls.minZoom=.35;controls.maxZoom=7.5;
  controls.maxPolarAngle=Math.PI/2-.045;controls.minPolarAngle=.0001;
  controls.addEventListener('change',()=>dirty=true);
  scene.add(new THREE.HemisphereLight(0xf1faff,0x96a5a3,2.25));
  const sun=new THREE.DirectionalLight(0xfff6e8,2.45);sun.position.set(-30,45,25);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-34;sun.shadow.camera.right=34;sun.shadow.camera.top=28;sun.shadow.camera.bottom=-28;sun.shadow.camera.near=1;sun.shadow.camera.far=110;sun.shadow.bias=-.00025;sun.shadow.normalBias=.055;scene.add(sun);
  const fill=new THREE.DirectionalLight(0xc7e7fa,1.15);fill.position.set(30,28,-28);scene.add(fill);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(300,300),new THREE.MeshStandardMaterial({color:0xb7c8ce,roughness:.82}));floor.rotation.x=-Math.PI/2;floor.position.y=-.48;floor.receiveShadow=true;scene.add(floor);
  model=new THREE.Group();model.name='Blender Z-up reference mesh';model.rotation.x=BLEND_ROT;scene.add(model);scene.add(focusBox);
  const resize=()=>{const w=Math.max(wrap.clientWidth,1),h=Math.max(wrap.clientHeight,1);aspect=w/h;renderer.setSize(w,h,false);updateFrustum();dirty=true};
  new ResizeObserver(resize).observe(wrap);resize();
  renderer.domElement.addEventListener('pointerdown',e=>{mouseStart=[e.clientX,e.clientY]});
  renderer.domElement.addEventListener('pointerup',pickZone);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;showError('WebGL 連線中斷','請重新整理頁面以恢復 3D 瀏覽。')});
  animate();
}
function updateFrustum(){
  const h=Math.max(targetSpan,minWidth/aspect);camera.left=-h*aspect/2;camera.right=h*aspect/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();
}
function setView(preset,clear=true){
  if(!ready)return;if(clear)clearSelection(false);
  const v=views[preset];currentView=preset;controls.enableDamping=false;controls.update();camera.position.set(...v.pos);controls.target.set(...v.target);camera.zoom=1;targetSpan=v.span;minWidth=v.width;updateFrustum();controls.update();controls.enableDamping=true;
  $('view-current').textContent=v.name;document.querySelectorAll('.view-btn').forEach(el=>{let a=el.dataset.view===preset;el.classList.toggle('active',a);el.setAttribute('aria-pressed',String(a))});dirty=true;
}
function geometryFrom(d){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(d.positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(d.normals,3));g.setIndex(d.indices);g.computeBoundingSphere();return g;
}
function materialFrom(m){
  let color=new THREE.Color().setRGB(...m.color),emission=new THREE.Color().setRGB(...m.emission);
  const transparent=m.opacity<1;
  return new THREE.MeshStandardMaterial({name:m.name,color,metalness:m.metallic,roughness:m.roughness,emissive:emission,emissiveIntensity:1,opacity:m.opacity,transparent,depthWrite:!transparent,side:transparent?THREE.DoubleSide:THREE.FrontSide});
}
function makeModel(){
  const geo=data.geometries.map(geometryFrom),mats=data.materials.map(materialFrom);
  for(const z of ['00',...data.zones.map(z=>z.id)]){const g=new THREE.Group();g.name='Zone '+z;g.userData.zone=z;zoneGroups.set(z,g);model.add(g)}
  for(const batch of data.batches){
    let count=batch.transforms.length/10;
    const mesh=new THREE.InstancedMesh(geo[batch.geometry],mats[batch.material],count);
    mesh.name='Batched Blender mesh '+batch.zone;const a=batch.transforms;
    for(let i=0;i<count;i++){let p=i*10;dummy.position.fromArray(a,p);dummy.quaternion.fromArray(a,p+3).normalize();dummy.scale.fromArray(a,p+7);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}
    mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=!mesh.material.transparent;mesh.receiveShadow=true;mesh.computeBoundingSphere();zoneGroups.get(batch.zone).add(mesh)
  }
  renderer.shadowMap.needsUpdate=true;
}
function renderZoneList(){
  const list=$('zone-list');list.replaceChildren();
  data.zones.forEach(z=>{
    zonesById.set(z.id,z);
    const b=document.createElement('button');b.className='zone-row';b.dataset.zone=z.id;b.setAttribute('aria-pressed','false');
    const chip=document.createElement('span');chip.className='zone-key';chip.textContent=z.id;chip.style.background=z.color;
    const words=document.createElement('span');const title=document.createElement('span');title.className='zone-name';title.textContent=z.title;const en=document.createElement('span');en.className='zone-en';en.textContent=z.en;words.append(title,en);
    const area=document.createElement('span');area.className='zone-area';area.textContent=z.area+' ';const unit=document.createElement('small');unit.textContent='m²';area.append(unit);
    b.append(chip,words,area);b.addEventListener('click',()=>selectZone(z.id,true));list.append(b);
    const label=document.createElement('button');label.className='marker';label.dataset.zone=z.id;label.setAttribute('aria-label',z.title+' '+z.area+' 平方公尺');label.title=z.title+' · '+z.area+' m²';
    const num=document.createElement('span');num.className='marker-no';num.style.background=z.color;num.textContent=z.id;
    const name=document.createElement('span');name.className='marker-name';name.textContent=z.title;label.append(num,name);
    label.addEventListener('click',()=>selectZone(z.id,true));markerLayer.append(label);
    const [x0,x1,y0,y1]=z.rect;const position=new THREE.Vector3((x0+x1)/2,.8,-(y0+y1)/2);
    labelElements.push({label,position,id:z.id});
  });
}
function addDimensions(){
  dimensionGroup=new THREE.Group();const mat=new THREE.LineBasicMaterial({color:0x244f60,transparent:true,opacity:.95});const vectors=[
    [[-25,.035,16.6],[25,.035,16.6]], [[-25,.035,15.15],[-25,.035,17.15]],[[25,.035,15.15],[25,.035,17.15]],
    [[-26.5,.035,-15],[-26.5,.035,15]], [[-25.15,.035,-15],[-27,.035,-15]],[[-25.15,.035,15],[-27,.035,15]]
  ];for(const v of vectors){const g=new THREE.BufferGeometry().setFromPoints(v.map(p=>new THREE.Vector3(...p)));dimensionGroup.add(new THREE.Line(g,mat))}
  scene.add(dimensionGroup);dimensionGroup.visible=false;
  for(const [text,p] of [['50 m',[0,.3,16.6]],['30 m',[-26.5,.3,0]]]){let label=document.createElement('div');label.className='dim-label';label.textContent=text;markerLayer.append(label);dimensionLabels.push({label,position:new THREE.Vector3(...p)})}
}
function highlight(z){
  focusBox.clear();if(!z)return;
  const [x0,x1,y0,y1]=z.rect,pts=[[x0,-y0],[x1,-y0],[x1,-y1],[x0,-y1],[x0,-y0]];
  const mat=new THREE.MeshBasicMaterial({color:0x00a397,depthTest:true});
  for(let i=0;i<4;i++){const [ax,az]=pts[i],[bx,bz]=pts[i+1],dx=bx-ax,dz=bz-az;const length=Math.hypot(dx,dz);const bar=new THREE.Mesh(new THREE.BoxGeometry(length,.04,.10),mat);bar.position.set((ax+bx)/2,.045,(az+bz)/2);bar.rotation.y=-Math.atan2(dz,dx);focusBox.add(bar)}
}
function selectZone(id,focus){
  if(!ready)return;
  const z=zonesById.get(id);if(!z)return;
  selected=id;highlight(z);
  $('clear-zone').disabled=false;$('selected-card').hidden=false;
  $('selected-chip').style.background=z.color;$('selected-name').textContent=z.title;$('selected-detail').textContent=z.desc;
  const [x0,x1,y0,y1]=z.rect;$('selected-area').textContent=z.area+' m² · '+(x1-x0)+' × '+(y1-y0)+' m';$('selected-metric').textContent=z.metric;
  document.querySelectorAll('.zone-row').forEach(b=>{let on=b.dataset.zone===id;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
  labelElements.forEach(l=>l.label.classList.toggle('active',l.id===id));
  applyIsolation();
  if(focus){
    const x=(x0+x1)/2,zz=-(y0+y1)/2, w=x1-x0,d=y1-y0;
    let span=Math.max(8,Math.hypot(w,d)*.91);
    if(id==='09'){span=30}
    controls.enableDamping=false;controls.update();controls.target.set(x,.45,zz);camera.position.set(x+22,29,zz+30);camera.zoom=1;targetSpan=span;minWidth=span*1.16;updateFrustum();controls.update();controls.enableDamping=true;currentView='focus';
    document.querySelectorAll('.view-btn').forEach(el=>{el.classList.remove('active');el.setAttribute('aria-pressed','false')});$('view-current').textContent=z.title;
  }
  dirty=true;
}
function clearSelection(resetView=true){
  selected=null;isolated=false;highlight(null);$('clear-zone').disabled=true;$('selected-card').hidden=true;$('isolate').setAttribute('aria-pressed','false');$('isolate').textContent='僅顯示此區域';
  document.querySelectorAll('.zone-row,.marker').forEach(el=>{el.classList.remove('active');if(el.classList.contains('zone-row'))el.setAttribute('aria-pressed','false')});applyIsolation();
  if(resetView)setView('overview',false);dirty=true;
}
function applyIsolation(){
  for(const [id,g] of zoneGroups){g.visible=!isolated||id===selected||id==='00'}
  if(renderer)renderer.shadowMap.needsUpdate=true;
}
function pickZone(e){
  if(!ready||!mouseStart||Math.hypot(e.clientX-mouseStart[0],e.clientY-mouseStart[1])>6||e.button!==0)return;
  const b=renderer.domElement.getBoundingClientRect();
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
  const pt=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-.028),new THREE.Vector3());
  if(!pt)return;
  const hit=data.zones.find(z=>{const [x0,x1,y0,y1]=z.rect;return pt.x>=x0&&pt.x<=x1&&-pt.z>=y0&&-pt.z<=y1&&(!isolated||z.id===selected)});
  if(hit)selectZone(hit.id,false);
}
function place(el,p,visible){
  if(!visible){el.hidden=true;return}
  const q=p.clone().project(camera);const inside=q.z>=-1&&q.z<=1&&Math.abs(q.x)<.96&&Math.abs(q.y)<.94;
  el.hidden=!inside;if(inside){el.style.left=((q.x+1)*50)+'%';el.style.top=((1-q.y)*50)+'%'}
}
function renderOverlays(){
  const labels=$('toggle-labels').checked,dims=$('toggle-dims').checked;
  for(const l of labelElements)place(l.label,l.position,labels&&(!isolated||l.id===selected)&&(currentView!=='work'||l.id==='01'||l.id==='03')&&(currentView!=='entry'||l.id==='08'||l.id==='09'||l.id==='03'));
  for(const d of dimensionLabels)place(d.label,d.position,dims);
}
function animate(){
  requestAnimationFrame(animate);controls.update();
  if(dirty){dirty=false;renderer.render(scene,camera);renderOverlays()}
}
function showError(title,msg){
  const l=$('loading');l.hidden=false;l.classList.add('error');$('loading-title').textContent=title;$('loading-text').textContent=msg;$('status').textContent='3D 無法載入 · 顯示原始 Blender 渲染';$('poster').classList.remove('hidden');
}
async function loadData(){
  // Gzip bytes are kept as a repository asset (not a CDN dependency).
  const response=await fetch('./data/scene.json.gz');if(!response.ok)throw Error('Scene asset HTTP '+response.status);
  if('DecompressionStream' in window){const buf=await response.arrayBuffer();const bytes=new Uint8Array(buf);if(bytes[0]===0x1f&&bytes[1]===0x8b){return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text())}return JSON.parse(new TextDecoder().decode(bytes))}
  throw Error('瀏覽器不支援壓縮場景，建議使用最新版 Chrome、Edge、Safari 或 Firefox。');
}
document.querySelectorAll('.view-btn').forEach(btn=>btn.addEventListener('click',()=>setView(btn.dataset.view)));
$('clear-zone').addEventListener('click',()=>clearSelection());
$('isolate').addEventListener('click',()=>{isolated=!isolated;$('isolate').setAttribute('aria-pressed',String(isolated));$('isolate').textContent=isolated?'顯示全部區域':'僅顯示此區域';applyIsolation();dirty=true});
$('toggle-labels').addEventListener('change',()=>{dirty=true});
$('toggle-dims').addEventListener('change',()=>{if(dimensionGroup)dimensionGroup.visible=$('toggle-dims').checked;dirty=true});
$('zoom-in').addEventListener('click',()=>{if(ready){camera.zoom=Math.min(camera.zoom*1.23,controls.maxZoom);camera.updateProjectionMatrix();dirty=true}});
$('zoom-out').addEventListener('click',()=>{if(ready){camera.zoom=Math.max(camera.zoom/1.23,controls.minZoom);camera.updateProjectionMatrix();dirty=true}});
$('reset').addEventListener('click',()=>setView('overview'));
$('fullscreen').addEventListener('click',async()=>{const shell=$('view-shell');try{if(document.fullscreenElement){await document.exitFullscreen()}else if(shell.requestFullscreen){await shell.requestFullscreen()}else{shell.classList.toggle('pseudo-fullscreen')}}catch{shell.classList.toggle('pseudo-fullscreen')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('view-shell').classList.contains('pseudo-fullscreen'))$('view-shell').classList.remove('pseudo-fullscreen')});
(async()=>{
  try{
    data=await loadData();if(data.units!=='m'||data.zones.reduce((a,z)=>a+z.area,0)!==1500)throw Error('場景資料檢查失敗');
    renderZoneList();initScene();makeModel();addDimensions();ready=true;setView('overview');
    $('loading').hidden=true;$('poster').classList.add('hidden');$('model-status').textContent='1:1 · METRIC MESH';$('status').textContent=data.objectCount.toLocaleString()+' 個 Blender Mesh / 標誌 · 已載入';
    renderer.shadowMap.needsUpdate=true;dirty=true;
  }catch(err){console.error(err);showError('無法啟動 3D 場景','請重新整理，或使用支援 WebGL 2 的新版瀏覽器。')}
})();
