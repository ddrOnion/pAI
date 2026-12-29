import * as Core from 'three';
import {RGBELoader} from '../vendor/RGBELoader.js';
let T=Core,useWebGPU=false;
const gpuRequested=new URLSearchParams(location.search).get('renderer')==='webgpu';
if(gpuRequested&&navigator.gpu){
 try{const adapter=await navigator.gpu.requestAdapter();if(adapter){T=await import('../vendor/three.webgpu.min.js');useWebGPU=true;}}catch(e){console.warn('WebGPU unavailable; using WebGL2',e);}
}
import {Reflector} from '../vendor/Reflector.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// All dimensions are metres. Cell geometry is original; UR10e visual meshes and nominal frames are BSD-3-Clause assets.
const $=id=>document.getElementById(id);
const host=$('canvas'),viewport=$('viewport');
let scene,renderer,camera,controls,root,architecture,robotA,robotB,fold,foldL,foldR,fixture,step=0,playing=false,cycle=0,dirty=true,ready=false,currentCamera='hero';
let lastTime=0,highQuality=true,frameCount=0,lastFps=0,hotspots=[];
const clock=new T.Clock(),DURATION=12;
const Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
const UP=new T.Vector3(0,1,0);
const CAPTURE_POS=[[-1.22,2.51,-.38],[1.22,2.51,-.38],[-.66,2.51,.48],[.66,2.51,-1.13]],CAPTURE_TARGET=[0,1.08,-.1],CAPTURE_W=320,CAPTURE_H=180,CAPTURE_FOV=60;
let sensorState=null,sensorDirty=true,sensorLast=0,floorReflection=null;
const INSTANCES=[
 [0,'background','#000000'],[1,'facility_floor','#738b9c'],[2,'architecture','#54646f'],[3,'workbench','#db9b55'],[4,'capture_gantry','#afc17a'],[5,'edge_compute','#c08bdc'],[6,'material_cart','#9e7448'],[7,'folding_fixture','#e395b3'],[8,'carton_base','#bda06b'],[9,'left_flap','#ffcf52'],[10,'right_flap','#f28145'],[11,'robot_a','#55bedb'],[12,'robot_b','#9a9eff'],[13,'human_operator','#44db98'],[14,'service_accessories','#df6a77']
].map(([id,label,color])=>({id,label,color}));
function instanceOf(obj){
 for(let o=obj;o;o=o.parent){
  if(o===foldL)return 9;if(o===foldR)return 10;if(o===fold)return 8;if(o===fixture)return 7;
  if(o===robotA?.R)return 11;if(o===robotB?.R)return 12;if(o===human?.R)return 13;
  if(o===architecture)return 2;
  const id={'Industrial modular workbench':3,'Multi-view capture gantry':4,'Edge compute and recorder cabinet':5,'Cardboard material cart':6,'Service accessories':14}[o.name];if(id)return id;
 }
 return 1;
}
const v=(x,y,z)=>new T.Vector3(x,y,z);
let seed=1827;
function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
function seg(t,a,b){return smooth((t-a)/(b-a))}
const cache=new Map();
let MAT={},scanFloor=null,scanCabinet=null,humanAsset=null,human=null,demoMode='robot';
async function loadSurfaceMaps(readImage){
 async function floorMap(kind,color){
  const c=canvas(4096),ctx=c.getContext('2d');
  await Promise.all([0,1].flatMap(r=>[0,1].map(async col=>{let img=await readImage('surfaces/floor-'+kind+'-'+r+col+'.webp');ctx.drawImage(img,col*2048,r*2048,2048,2048)})));
  return tex(c,color);
 }
 async function cabinetMap(kind,color){let im=await readImage('surfaces/cabinet-'+kind+'.webp');let c=canvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return tex(c,color)}
 try{scanFloor=await Promise.all([floorMap('color',true),floorMap('normal',false),floorMap('rough',false)])}catch(e){console.warn('Scan floor maps unavailable: procedural fallback',e)}
 try{scanCabinet=await Promise.all([cabinetMap('color',true),cabinetMap('normal',false),cabinetMap('rough',false)])}catch(e){console.warn('Scan cabinet maps unavailable: procedural fallback',e)}
}
function browserImage(path){return new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src='./assets/'+path;})}
async function loadOperatorAsset(){
 const [a,b]=await Promise.all([fetch('./assets/operator/operator.json'),fetch('./assets/operator/operator.bin')]);
 if(!a.ok||!b.ok)throw Error('Operator asset missing');humanAsset={meta:await a.json(),bin:await b.arrayBuffer()};
}
function std(name,color,metalness,roughness,extra={}){const m=new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});return m}
function phys(name,color,metalness,roughness,extra={}){return new T.MeshPhysicalMaterial({name,color,metalness,roughness,...extra})}
function canvas(w,h=w){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function tex(c,color=true,repeatX=1,repeatY=1){let t=new T.CanvasTexture(c);if(color)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeatX,repeatY);t.anisotropy=8;return t}
// Tileable fBm noise, separate albedo / normal / roughness channels.
// Input colors approximate measured industrial surfaces rather than display whites.
function noiseMaps(kind,w=768){
 const c=canvas(w),ct=c.getContext('2d'),im=ct.createImageData(w,w),heights=new Float32Array(w*w),rough=new Float32Array(w*w);
 const cfg={concrete:{base:[88,91,88],amp:19,grain:8,rough:.54},steel:{base:[151,155,152],amp:5,grain:7,rough:.36},card:{base:[151,110,66],amp:10,grain:17,rough:.86},paint:{base:[217,218,210],amp:4,grain:4,rough:.31},rubber:{base:[46,49,49],amp:4,grain:11,rough:.76},wall:{base:[156,161,157],amp:7,grain:5,rough:.64},yellow:{base:[210,152,45],amp:9,grain:8,rough:.62},powder:{base:[48,56,59],amp:6,grain:9,rough:.55}}[kind];
 const grids=[4,9,21,49,113].map(n=>({n,a:Float32Array.from({length:n*n},()=>rand()*2-1)}));
 function sample(g,x,y){const X=x/w*g.n,Y=y/w*g.n,i=Math.floor(X),j=Math.floor(Y),u=smooth(X-i),v=smooth(Y-j);const at=(a,b)=>g.a[((b+g.n)%g.n)*g.n+((a+g.n)%g.n)];return lerp(lerp(at(i,j),at(i+1,j),u),lerp(at(i,j+1),at(i+1,j+1),u),v)}
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  const j=y*w+x,k=j*4;
  let f=sample(grids[0],x,y)*.48+sample(grids[1],x,y)*.28+sample(grids[2],x,y)*.15+sample(grids[3],x,y)*.07+sample(grids[4],x,y)*.04;
  let fine=kind==='steel'?((Math.sin(y*2.7+x*.002)*.62)+(rand()-.5)*.22):kind==='card'?Math.sin(y*2.1+sample(grids[3],x,y)*3)*.45:rand()-.5;
  let n=f*cfg.amp+fine*cfg.grain;
  if(kind==='concrete'){let p=sample(grids[4],x,y);n-=Math.max(0,p-.64)*22;}
  heights[j]=(f*.18+fine*.10)*(kind==='concrete'?1.15:kind==='steel'?.30:.32);
  rough[j]=clamp(cfg.rough+f*.11+fine*.034,.08,.99);
  for(let q=0;q<3;q++)im.data[k+q]=clamp(cfg.base[q]+n,0,255);
  im.data[k+3]=255;
 }
 ct.putImageData(im,0,0);
 if(kind==='concrete'){
  for(let i=0;i<200;i++){let x=rand()*w,y=rand()*w,r=rand()*13+1;ct.fillStyle='rgba(11,14,14,'+(rand()*.075)+')';ct.beginPath();ct.ellipse(x,y,r,r*.46,rand()*Math.PI,0,Math.PI*2);ct.fill()}
  for(let i=0;i<220;i++){let x=rand()*w,y=rand()*w;ct.strokeStyle='rgba(218,221,209,.09)';ct.lineWidth=.65;ct.beginPath();ct.moveTo(x,y);ct.lineTo(x+rand()*24,y+rand()*12);ct.stroke()}
 }else if(kind==='card'||kind==='steel'){
  for(let i=0;i<(kind==='card'?1600:1000);i++){let x=rand()*w,y=rand()*w;ct.strokeStyle=rand()>.5?'rgba(255,240,210,.09)':'rgba(33,26,19,.09)';ct.lineWidth=.5;ct.beginPath();ct.moveTo(x,y);ct.lineTo(x+rand()*(kind==='steel'?145:16),y+(kind==='steel'?0:rand()*1.4));ct.stroke()}
 }
 const nc=canvas(w),nctx=nc.getContext('2d'),ni=nctx.createImageData(w,w),rc=canvas(w),rctx=rc.getContext('2d'),ri=rctx.createImageData(w,w);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  const j=y*w+x,k=j*4,dx=heights[y*w+(x+1)%w]-heights[y*w+(x+w-1)%w],dy=heights[((y+1)%w)*w+x]-heights[((y+w-1)%w)*w+x],len=Math.sqrt(1+dx*dx+dy*dy);
  ni.data[k]=-dx/len*127.5+127.5;ni.data[k+1]=dy/len*127.5+127.5;ni.data[k+2]=127.5+127.5/len;ni.data[k+3]=255;
  ri.data[k]=ri.data[k+1]=ri.data[k+2]=rough[j]*255;ri.data[k+3]=255;
 }nctx.putImageData(ni,0,0);rctx.putImageData(ri,0,0);return [tex(c),tex(nc,false),tex(rc,false)];
}
function materials(){
 const sets={};for(const k of ['concrete','steel','card','paint','rubber','wall','yellow','powder'])sets[k]=k==='concrete'&&scanFloor?scanFloor:k==='powder'&&scanCabinet?scanCabinet:noiseMaps(k,['concrete','steel'].includes(k)?2048:1024);
 const maps=(k,repeat=1,normal=.7)=>{const a=sets[k].map(t=>t.clone());a.forEach(t=>{t.repeat.set(repeat,repeat);t.needsUpdate=true});return {map:a[0],normalMap:a[1],roughnessMap:a[2],normalScale:new T.Vector2(normal,normal)}};
 MAT.floor=phys('Sealed trowelled concrete',0xffffff,.05,1,{...maps('concrete',3,.35),clearcoat:.35,clearcoatRoughness:.46});
 MAT.steel=phys('Brushed anodized aluminium',0xffffff,.83,1,{...maps('steel',1,.7),anisotropy:.52});
 MAT.alu=phys('Anodized T-slot extrusions',0xc6c9c5,.85,.36,{anisotropy:.42});
 MAT.chrome=phys('Machined stainless tool',0xc4c8c3,1,.23);
 MAT.white=phys('Satin powder-coated robot shell',0xffffff,.08,1,{...maps('paint',1,.8),clearcoat:.32,clearcoatRoughness:.29});
 MAT.black=phys('Molded black polymer',0x8d999a,.04,1,{...maps('rubber',1,.72)});
 MAT.rubber=std('Cable and grip rubber',0x242929,.02,.85);
 MAT.navy=phys('Graphite equipment cabinet',0xffffff,.16,1,{...maps('powder',1,.26),clearcoat:.16});
 MAT.dark=std('Fixture gunmetal',0x414c4c,.64,.44);
 MAT.slot=std('Rail channel',0x202627,.45,.59);
 MAT.teal=phys('RobotGym teal lacquer',0x2d7270,.32,.43,{clearcoat:.25});
 MAT.orange=std('Safety amber powder coat',0xd39639,.15,.46);
 MAT.red=phys('Emergency stop red',0xc32823,.12,.35,{clearcoat:.35});
 MAT.yellow=std('Worn safety floor paint',0xffffff,.02,1,maps('yellow',1,.62));
 MAT.paper=std('Kraft board',0xffffff,.02,1,maps('card',1,.75));
 MAT.edge=std('Cardboard corrugation',0x986638,.0,.91);
 MAT.foam=std('Anti-slip fixture',0x82908d,.0,1,maps('rubber',2,.8));
 MAT.concrete=std('Architectural grey concrete',0x9da7a1,.02,1,maps('concrete',.60,.65));
 MAT.wall=std('Modular insulated panel',0xffffff,.08,1,maps('wall',.8,.55));
 MAT.glass=phys('Inspection glazing',0x9ec5c5,.0,.13,{transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,clearcoat:1});
 MAT.lens=phys('Optical glass',0x102b36,.64,.11,{clearcoat:1,clearcoatRoughness:.07});
 MAT.light=std('Linear LED diffuser',0xd9f8f7,.0,.32,{emissive:0xe5f2ff,emissiveIntensity:4.2});
 MAT.green=std('Status LED',0x69f0b6,.15,.37,{emissive:0x3ae29c,emissiveIntensity:3});
 MAT.blueLed=std('Sensor LED',0x6ac6ee,.12,.36,{emissive:0x1d9bec,emissiveIntensity:2.4});
 MAT.blackText=std('Printed dark label',0x15262c,.04,.8);
 MAT.urLight=phys('UR10e satin aluminium links',0xd2d5d4,.72,.29,{clearcoat:.12,clearcoatRoughness:.42});
 MAT.urBlue=phys('UR10e blue polymer caps',0x79afca,.12,.40,{clearcoat:.36,clearcoatRoughness:.25});
 MAT.urJoint=phys('UR10e cast joint housings',0x62686a,.52,.40,{clearcoat:.12});
 MAT.urBlack=std('UR10e seals',0x202326,.04,.77);
 MAT.whiteText=std('Printed marking',0xdce6e4,.02,.65);
 // Workwear textile normal and color maps. Woven detail is procedural; anthropometry is a CC0 base mesh.
 const fabric=canvas(512),fc=fabric.getContext('2d'),norm=canvas(512),nc=norm.getContext('2d'),fi=fc.createImageData(512,512),ni=nc.createImageData(512,512);
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){let i=(y*512+x)*4,w=(Math.sin(x*Math.PI*.5)+Math.sin(y*Math.PI*.5))*.45+(rand()-.5)*.6;let z=clamp(150+w*19,0,255);fi.data.set([z,z,z,255],i);ni.data.set([128+Math.sin(x*Math.PI*.5)*18,128+Math.sin(y*Math.PI*.5)*18,250,255],i)}
 fc.putImageData(fi,0,0);nc.putImageData(ni,0,0);
 const cloth={map:tex(fabric,true,9,9),normalMap:tex(norm,false,9,9),normalScale:new T.Vector2(.38,.38)};
 MAT.operatorJacket=std('Navy woven industrial jacket',0x324857,0,.84,cloth);
 MAT.operatorTrousers=std('Charcoal woven work trousers',0x343c43,0,.91,cloth);
 MAT.operatorReflective=std('Workwear sleeve reflective patch',0xa9b6a0,.19,.58);
 MAT.operatorBoot=phys('Safety boot leather',0x202629,.02,.72,{clearcoat:.08});
 MAT.operatorGlove=std('Cut-resistant dark work glove',0x354144,.02,.88,cloth);
 MAT.operatorSkin=phys('Skin tone',0xbd906f,.0,.72,{clearcoat:.06});
 MAT.operatorEye=std('Sclera',0xcfd3cb,0,.42);MAT.operatorIris=std('Iris',0x2c302a,0,.28);
 MAT.operatorCap=std('Work cap',0x273742,0,.82,cloth);
 MAT.operatorLens=phys('Safety spectacle lens',0xb9d9df,.03,.15,{transparent:true,opacity:.30,depthWrite:false,clearcoat:1});

}
function geobox(w,h,d,b=0){
 const k=[w,h,d,b].map(n=>n.toFixed(4)).join('/');
 if(cache.has(k))return cache.get(k);
 let g;if(!b)g=new T.BoxGeometry(w,h,d);else{
  b=Math.min(b,w*.22,h*.22,d*.22);const ww=w/2-b,hh=h/2-b;
  const s=new T.Shape();s.moveTo(-ww,-hh);s.lineTo(ww,-hh);s.lineTo(ww,hh);s.lineTo(-ww,hh);s.closePath();
  g=new T.ExtrudeGeometry(s,{depth:d-2*b,steps:1,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:3});g.translate(0,0,-d*.5+b);
 }
 cache.set(k,g);return g;
}
function mesh(name,geo,mat,parent,x=0,y=0,z=0,shadow=true){let m=new T.Mesh(geo,mat);m.name=name;m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m}
function box(name,parent,x,y,z,w,h,d,mat,b=0,shadow=true){return mesh(name,geobox(w,h,d,b),mat,parent,x,y,z,shadow)}
function cylinder(name,parent,x,y,z,r,h,mat,rt=r,n=32){let key=['c',rt,r,h,n].join('/'),g=cache.get(key);if(!g){g=new T.CylinderGeometry(rt,r,h,n);cache.set(key,g)}return mesh(name,g,mat,parent,x,y,z)}
function torus(name,parent,x,y,z,r,t,mat){let k=['t',r,t].join('/'),g=cache.get(k);if(!g){g=new T.TorusGeometry(r,t,8,40);cache.set(k,g)}return mesh(name,g,mat,parent,x,y,z)}
function sphere(name,parent,x,y,z,r,mat){const k='s'+r;let g=cache.get(k);if(!g){g=new T.SphereGeometry(r,20,14);cache.set(k,g)}return mesh(name,g,mat,parent,x,y,z)}
function group(name,parent,x=0,y=0,z=0){let g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g}
function rod(name,parent,a,b,r,material,topR=r,n=18){let A=v(...a),B=v(...b),d=B.clone().sub(A);let o=cylinder(name,parent,0,0,0,r,d.length(),material,topR,n);o.position.copy(A.add(B).multiplyScalar(.5));o.quaternion.setFromUnitVectors(Y,d.normalize());return o}
function tube(name,parent,points,r,mat){let curve=new T.CatmullRomCurve3(points.map(p=>v(...p)));return mesh(name,new T.TubeGeometry(curve,Math.max(12,points.length*7),r,8,false),mat,parent)}
function label(name,parent,body,x,y,z,w,h,opts={}){
 const c=canvas(1024,Math.max(96,Math.floor(1024*h/w))),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
 if(opts.bg){ctx.fillStyle=opts.bg;ctx.fillRect(0,0,c.width,c.height)}
 ctx.fillStyle=opts.color||'#e0ebe8';ctx.textAlign=opts.align||'center';ctx.textBaseline='middle';ctx.font='bold '+Math.round(c.height*(opts.size||.55))+'px Arial,sans-serif';ctx.fillText(body,opts.align==='left'?45:c.width/2,c.height*.52,c.width-45);
 const texture=tex(c),mat=new T.MeshStandardMaterial({map:texture,transparent:true,side:T.DoubleSide,depthWrite:false,roughness:.72,metalness:0});const p=mesh(name,new T.PlaneGeometry(w,h),mat,parent,x,y,z,false);return p;
}
function bolt(parent,x,y,z,r=.014,mat=MAT.chrome,axis='y'){
 const b=cylinder('Hex socket fastener',parent,x,y,z,r,.010,mat,r,6);if(axis==='z')b.rotation.x=Math.PI/2;else if(axis==='x')b.rotation.z=Math.PI/2;
 const head=cylinder('Dark bolt socket',parent,x,y+.0055,z,r*.43,.0025,MAT.black,r*.43,6);if(axis==='z'){head.position.set(x,y,z+.0055);head.rotation.x=Math.PI/2;}else if(axis==='x'){head.position.set(x+.0055,y,z);head.rotation.z=Math.PI/2;}return b;
}
function profile(name,parent,a,b,t=.075){
 const A=v(...a),B=v(...b),d=B.clone().sub(A);const g=group(name,parent);g.position.copy(A.add(B).multiplyScalar(.5));g.quaternion.setFromUnitVectors(Y,d.clone().normalize());const l=d.length();
 box('Anodized profile',g,0,0,0,t,l,t,MAT.alu,.002);
 for(let axis of ['x','z'])for(let sign of [-1,1]){if(axis==='x')box('T-slot groove',g,sign*(t*.5+.0008),0,0,.002,l-.015,t*.18,MAT.slot,0,false);else box('T-slot groove',g,0,0,sign*(t*.5+.0008),t*.18,l-.015,.002,MAT.slot,0,false)}
 return g;
}
function floorSign(parent,x,z,w,d,body,bg,fg){
 const p=label(body,parent,body,x,.0025,z,w,d,{bg,color:fg,size:.49});p.rotation.x=-Math.PI/2;return p;
}
function marking(parent,x,z,w,d,color=MAT.yellow){return box('Floor safety marking',parent,x,.006,z,w,.009,d,color,0,false)}
function LEDbar(parent,x,y,z,length=1,rotate=0){let g=group('Linear industrial luminaire',parent,x,y,z);g.rotation.z=rotate;box('Light housing',g,0,0,0,length,.066,.115,MAT.navy,.008);box('Emissive diffuser',g,0,-.035,0,length-.05,.009,.083,MAT.light,.003,false);for(let dx of [-length*.43,length*.43])box('Suspension bracket',g,dx,.05,0,.045,.06,.09,MAT.steel,.004);return g}
function floorDecal(parent,x,z,w,d,opacity=.38){
 const c=canvas(128),ct=c.getContext('2d'),grad=ct.createRadialGradient(64,64,4,64,64,64);grad.addColorStop(0,'rgba(5,13,17,.80)');grad.addColorStop(.45,'rgba(5,13,17,.42)');grad.addColorStop(1,'rgba(5,13,17,0)');ct.fillStyle=grad;ct.fillRect(0,0,128,128);let m=new T.MeshBasicMaterial({map:tex(c),transparent:true,opacity,depthWrite:false});let o=mesh('Contact shadow',new T.PlaneGeometry(w,d),m,parent,x,.013,z,false);o.rotation.x=-Math.PI/2;return o;
}
function buildArchitecture(){
 box('6 x 6 m facility slab',root,0,-.13,0,6,.26,6,MAT.floor,.025);
 for(let x of [-2,0,2]){box('Floor expansion joint',root,x,.001,0,.006,.003,5.96,MAT.rubber,0,false)}
 for(let z of [-2,0,2])box('Floor expansion joint',root,0,.001,z,5.96,.003,.006,MAT.rubber,0,false);
 for(let x of [-2.50,2.50])marking(root,x,0,.055,4.65);
 for(let z of [-2.31,2.31])marking(root,0,z,5.0,.055);
 for(let x=-2.36;x<2.4;x+=.34)marking(root,x,2.24,.17,.085,MAT.yellow);
 floorSign(root,0,2.56,2.0,.28,'CELL 01  ·  ROBOTGYM','#293d47','#e2c277');
 floorSign(root,-1.65,1.83,1.05,.21,'WORK AREA','#d79e3a','#172a33');
 architecture=group('Industrial workshop envelope',root);
 box('Back acoustic / concrete wall',architecture,0,1.54,-2.97,6,3.08,.13,MAT.wall,.008);
 box('Back skirting',architecture,0,.10,-2.88,6,.20,.07,MAT.dark,.006);
 for(let x of [-2.8,-1.4,0,1.4,2.8]){box('Panel seam',architecture,x,1.52,-2.891,.012,2.87,.012,MAT.dark,0,false)}
 // Left cutaway wall with a proper inspection window.
 box('Lower side wall',architecture,-2.96,.50,-.57,.14,1.0,4.6,MAT.concrete,.008);
 box('Upper side header',architecture,-2.96,2.93,-.57,.14,.27,4.6,MAT.wall,.012);
 for(let z of [-2.83,-1.35,.12,1.70])box('Side structural mullion',architecture,-2.96,1.9,z,.15,1.85,.10,MAT.navy,.006);
 const window=box('Observation glazing',architecture,-2.96,1.92,-.57,.028,1.6,4.45,MAT.glass,0,false);window.castShadow=false;
 for(let x of [-2.82,2.82]){box('Back structural column',architecture,x,1.57,-2.78,.22,3.14,.18,MAT.dark,.006);for(let z of [-2.65])box('Column shoe',architecture,x,.035,z,.40,.07,.32,MAT.steel,.008)}
 box('Overhead cable tray',architecture,0,2.90,-2.74,5.6,.11,.26,MAT.dark,.004);
 for(let i=0;i<23;i++)box('Cable tray slat',architecture,-2.7+i*.24,2.966,-2.74,.035,.022,.28,MAT.steel,0,false);
 for(let c=0;c<3;c++)tube('Facility harness',architecture,[[-2.65,2.98,-2.70+c*.048],[-.8,2.98,-2.70+c*.048],[.9,2.98,-2.70+c*.048],[2.53,2.98,-2.70+c*.048],[2.67,2.80,-2.70+c*.048]],.014,MAT.rubber);
 // Brand plate and warning signage.
 box('Facility title plate',architecture,0,2.40,-2.862,2.62,.40,.04,MAT.navy,.008);
 label('ROBOTGYM sign',architecture,'ROBOTGYM  /  PHYSICAL AI',0,2.45,-2.839,2.49,.19,{color:'#f1f4f2',size:.57});
 label('Cell label',architecture,'DATA ACQUISITION  ·  CELL 01',0,2.30,-2.839,2.42,.092,{color:'#85ccc7',size:.55});
 box('Warning placard',architecture,2.18,2.40,-2.85,.57,.29,.035,MAT.yellow,.008);label('Warning label',architecture,'ROBOT IN MOTION',2.18,2.40,-2.827,.53,.22,{color:'#23323a',size:.30});
 // Cable access, emergency shutdown and wall vents.
 box('Main breaker enclosure',architecture,2.15,1.15,-2.74,.66,.93,.22,MAT.navy,.025);
 box('Breaker door',architecture,2.15,1.15,-2.608,.61,.89,.046,MAT.steel,.01);box('Door handle',architecture,2.38,1.15,-2.58,.045,.16,.05,MAT.black,.007);
 label('AC power',architecture,'POWER DISTRIBUTION',2.15,1.42,-2.58,.54,.11,{bg:'#22313a',color:'#d2dadb',size:.34});
 for(let i=0;i<6;i++)box('Vent slot',architecture,2.15,.84+i*.036,-2.58,.39,.013,.013,MAT.dark,0,false);
 box('E-stop housing',architecture,-2.14,1.39,-2.78,.22,.25,.13,MAT.yellow,.012);
 let stop=cylinder('Emergency stop',architecture,-2.14,1.41,-2.68,.065,.053,MAT.red,.080,32);stop.rotation.x=Math.PI/2;
 label('Emergency stop text',architecture,'E-STOP',-2.14,1.25,-2.704,.22,.08,{color:'#1e262a',size:.55});
 LEDbar(architecture,0,2.79,-2.25,2.85);
 LEDbar(architecture,0,2.79,-.65,2.85);
}
// Context is illustrative adjacent lab volume; only the marked cell is 36 m².
let hall,ceiling,ambientLights=[];
function detailEnvironment(){
 hall=group('Adjacent science park lab context',architecture);
 ceiling=group('Structural ceiling and utilities',hall);
 // Continuous floor at cell elevation: four surrounding rectangles, no overlap.
 for(const [x,z,w,d] of [[0,5.65,14,5.3],[0,-4.85,14,3.7],[-5,0,4,6],[5,0,4,6]])box('Continuous sealed concrete',hall,x,-.13,z,w,.254,d,MAT.floor,.005);
 for(const [x,z,w,d] of [[-.0,4.1,12.8,.006],[-4.1,0,.006,6],[4.1,0,.006,6],[0,-4.1,12.8,.006]])box('Surrounding expansion seam',hall,x,-.001,z,w,.004,d,MAT.rubber);
 box('Far rear service wall',hall,0,2.18,-6.45,14,4.36,.16,MAT.wall,.008);
 box('Adjacent lab west wall',hall,-6.88,2.18,.60,.16,4.36,13.8,MAT.wall,.007);
 for(let x of [-6.50,-4.45,-2.25,.05,2.3,4.55,6.55]){box('Far structural pilaster',hall,x,2.2,-6.29,.29,4.4,.31,MAT.dark,.01);box('Far panel seam',hall,x,2.15,-6.34,.011,4.22,.015,MAT.slot)}
 for(let z of [-5.6,-2.6,.5,3.5,6.5]){box('West column',hall,-6.73,2.19,z,.31,4.38,.34,MAT.dark,.012);box('West baseboard',hall,-6.77,.105,z,.05,.21,2.9,MAT.dark)}
 // Lit observation corridor beyond window: framed door, equipment storage, safety rails.
 for(let z of [-4.8,-1.9,1.05]){
  box('Adjacent lab storage frame',hall,-5.83,1.06,z,.76,2.12,1.38,MAT.navy,.018);
  for(let k=0;k<3;k++){let dz=z-.45+k*.45;box('Storage cabinet door',hall,-5.415,1.04,dz,.07,1.90,.42,MAT.wall,.006);box('Cabinet pull',hall,-5.36,1.10,dz+.13,.06,.18,.035,MAT.dark,.004);box('Door label',hall,-5.37,1.66,dz,.015,.07,.18,MAT.navy)}
  box('Shelf plinth',hall,-5.83,.09,z,.8,.18,1.43,MAT.dark);
 }
 // Continuous glass corridor mullions at west side, handrail and baseplate.
 for(let z=-5.6;z<3.6;z+=1.45){box('Corridor window frame',hall,-6.06,2.53,z,.093,1.36,.075,MAT.alu,.005);box('Corridor glass inset',hall,-6.07,2.51,z+.71,.035,1.18,1.35,MAT.glass,0,false);}
 box('Corridor upper header',hall,-6.06,3.23,-.95,.14,.14,9.3,MAT.dark,.005);
 for(let z of [-4.8,-1.9,1.05])LEDbar(hall,-4.63,3.45,z,2.25,0);
 // Back wall's exposed panel upper extensions, wall safety and service conduits.
 for(let x=-2.80;x<=2.85;x+=1.4)box('Wall extension mullion',hall,x,3.56,-2.93,.10,.95,.14,MAT.navy,.007);
 box('Clerestory frosted strip',hall,0,3.57,-2.96,5.57,.78,.10,MAT.glass);
 box('Upper structural lintel',hall,0,4.06,-2.88,6.0,.15,.24,MAT.dark,.008);
 // Ceiling plane and regularly spaced I-beams. Hidden in elevation / cutaway view.
 box('Ceiling slab',ceiling,0,4.40,.1,14.1,.22,13.2,MAT.concrete,.009,false);
 for(let z of [-5.2,-2.3,.6,3.5,6.4]){
  box('Steel ceiling beam web',ceiling,0,4.14,z,13.85,.27,.12,MAT.navy,.004);
  for(let y of [3.985,4.29])box('Steel ceiling beam flange',ceiling,0,y,z,13.85,.026,.29,MAT.dark,.003);
  for(let x of [-4.6,0,4.6])LEDbar(ceiling,x,3.90,z+.45,2.45);
 }
 // HVAC duct, rolled joints, suspension ties and insulated air outlets.
 function duct(a,b,r){rod('Galvanized HVAC duct',ceiling,a,b,r,MAT.steel,r,40);const A=v(...a),B=v(...b),axis=B.clone().sub(A).normalize();for(let t=.10;t<.97;t+=.17){let q=A.clone().lerp(B,t),ring=torus('Duct rolled seam',ceiling,q.x,q.y,q.z,r+.003,.008,MAT.alu);ring.quaternion.setFromUnitVectors(Z,axis);}}
 duct([-3.7,3.65,-5.8],[-3.7,3.65,6.2],.20);duct([-3.7,3.65,-1.9],[5.8,3.65,-1.9],.15);
 for(let z of [-4.6,-1.8,1.25,4.2]){for(let x of [-3.94,-3.46])rod('Threaded hanger',ceiling,[x,3.48,z],[x,4.30,z],.012,MAT.chrome);box('Duct hanger bracket',ceiling,-3.7,3.43,z,.52,.036,.065,MAT.dark);}
 // Metallic conduit pipes, clips and a safety distribution box behind the station.
 for(let x of [1.82,1.92,2.03]){tube('Surface-mounted conduit',architecture,[[x,1.60,-2.70],[x,2.08,-2.70],[x,2.23,-2.76],[x,2.78,-2.76]],.019,MAT.alu);for(let y of [1.83,2.15,2.67])box('Conduit clip',architecture,x,y,-2.76,.055,.037,.07,MAT.dark,.003);}
 box('Network distribution junction',architecture,-2.38,1.73,-2.77,.37,.40,.17,MAT.navy,.013);
 box('Network junction door',architecture,-2.38,1.73,-2.675,.34,.36,.023,MAT.steel,.007);
 label('Electrical warning',architecture,'24V DC  /  LAN',-2.38,1.79,-2.660,.29,.066,{bg:'#2c3435',color:'#e6d59d',size:.50});
 for(let i=0;i<5;i++)tube('Patch cable',architecture,[[-2.49+i*.048,1.53,-2.69],[-2.49+i*.048,1.42,-2.65],[-2.60+i*.045,1.03,-2.72],[-2.60+i*.045,.20,-2.75]],.009,i%2?MAT.teal:MAT.rubber);
 // Near aisle rubber protection strip, subtly worn edge marks and stainless threshold.
 for(let x of [-2.53,2.53])for(let z=-2.22;z<2.21;z+=.38){if(rand()>.64)marking(root,x+(rand()-.5)*.037,z,.014,.025,MAT.dark);}
 const scratch=canvas(512,512),ctx=scratch.getContext('2d');ctx.clearRect(0,0,512,512);
 for(let j=0;j<120;j++){let x=rand()*512,y=rand()*512;ctx.strokeStyle='rgba(28,31,29,'+(rand()*.17)+')';ctx.lineWidth=.5+rand()*1.7;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*76,y+rand()*46);ctx.stroke();}
 const st=tex(scratch);const sm=new T.MeshStandardMaterial({map:st,transparent:true,roughness:.8,depthWrite:false,opacity:.72});
 for(let [x,z,w,d] of [[0,1.42,3.6,1.70],[-1.9,.72,1.15,1.72],[2.04,-.15,1.30,1.70]]){let o=mesh('Foot traffic micro-scuffs',new T.PlaneGeometry(w,d),sm,root,x,.013,z,false);o.rotation.x=-Math.PI/2}
}
function detailWorkcell(){
 // Extra service details are real geometry, not baked into the render.
 let G=group('Service accessories',root);
 for(let x of [-1.52,1.52])for(let z of [-.98,.24]){
  box('Triangular mounting bracket',G,x,.78,z,.16,.08,.17,MAT.alu,.01);
  for(let k of [-1,1])bolt(G,x+k*.053,.82,z,.012,MAT.chrome);
 }
 box('Under-table wiring duct',G,0,.72,-.91,2.77,.13,.14,MAT.navy,.008);
 for(let x=-1.27;x<1.30;x+=.075)box('Slotted wiring duct fin',G,x,.72,-.83,.031,.085,.021,MAT.slot);
 for(let k=0;k<4;k++)tube('Bench cable loom',G,[[ -1.46,.40,-.83+k*.025],[-1.46,.70,-.85+k*.025],[-.85,.72,-.85+k*.025],[.87,.72,-.85+k*.025],[1.46,.72,-.85+k*.025],[1.52,.43,-.85+k*.025]],.009,k===2?MAT.teal:MAT.rubber);
 // Pedestal stack tower and operator pendant with calibrated stop button.
 const p=group('Operator teach pendant',G,1.55,.91,.38);
 box('Pendant housing',p,0,.072,0,.15,.15,.22,MAT.navy,.015);box('Pendant rubber bumper',p,0,.061,.005,.162,.052,.235,MAT.black,.010);
 box('Pendant LCD',p,0,.149,-.026,.111,.007,.088,MAT.black,.003);
 for(let x of [-.039,0,.039])for(let z of [.032,.064])box('Pendant membrane key',p,x,.153,z,.025,.008,.022,MAT.steel,.002);
 let sw=cylinder('Pendant emergency stop',p,-.054,.163,-.068,.025,.022,MAT.red,.029,24);
 tube('Pendant tether',G,[[1.55,.99,.27],[1.73,.90,.30],[1.72,.58,.30],[1.64,.41,-.32],[1.43,.61,-.79]],.011,MAT.rubber);
 // A signal tower, genuine mounting base, amber and green lenses.
 const tower=group('Machine status stack light',G,1.83,2.62,-1.16);
 cylinder('Stack light base',tower,0,.04,0,.055,.08,MAT.navy);
 cylinder('Stack light support',tower,0,.13,0,.022,.17,MAT.chrome);
 cylinder('Stack light green lens',tower,0,.25,0,.041,.070,MAT.green,.041,32);
 cylinder('Stack light amber lens',tower,0,.325,0,.041,.070,MAT.orange,.041,32);
 cylinder('Stack light red lens',tower,0,.40,0,.041,.070,MAT.red,.041,32);
 cylinder('Stack light cap',tower,0,.447,0,.043,.019,MAT.black,.043,32);
 // Calibration artifact, checkerboard, serial tag and a spare carton outside work envelope.
 let checker=canvas(384,288),ct=checker.getContext('2d');ct.fillStyle='#eeeae0';ct.fillRect(0,0,384,288);ct.fillStyle='#151a19';for(let i=0;i<8;i++)for(let j=0;j<6;j++)if((i+j)%2===0)ct.fillRect(i*48,j*48,48,48);
 let cm=std('Calibration board print',0xffffff,0,.8,{map:tex(checker)});
 box('Calibration target aluminium plate',G,-1.29,1.012,-.08,.27,.009,.21,MAT.alu,.003);
 let cal=mesh('8x6 checkerboard calibration artifact',new T.PlaneGeometry(.25,.1875),cm,G,-1.29,1.018,-.08,false);cal.rotation.x=-Math.PI/2;
 for(let x of [-1.41,-1.17])bolt(G,x,1.020,-.18,.008);
 for(let z of [-.27,.23]){box('Worktop rear tool strip',G,-1.19,1.005,z,.14,.019,.10,MAT.dark,.003)}
 // Small sensor interface box mounted to the side of capture gantry.
 box('PoE and trigger I/O module',G,1.83,1.59,-1.16,.15,.32,.11,MAT.navy,.008);
 label('I/O plate',G,'TRIGGER I/O',1.83,1.68,-1.098,.12,.04,{color:'#dde5e0',size:.44});
 for(let i=0;i<5;i++){box('Ethernet port',G,1.83,1.60-i*.034,-1.098,.049,.020,.009,MAT.black,.002);let L=cylinder('I/O link activity',G,1.876,1.60-i*.034,-1.09,.005,.006,MAT.green,.005,10);L.rotation.x=Math.PI/2;}
}
function bench(){
 const bench=group('Industrial modular workbench',root,0,0,-.37);
 const W=3.36,D=1.48,Y0=.95;
 floorDecal(root,0,-.37,3.9,2.05,.72);
 for(let x of [-1.52,1.52])for(let z of [-.61,.61]){
  profile('Workbench leg',bench,[x,.07,z],[x,.91,z],.086);
  box('Adjustable foot pad',bench,x,.035,z,.19,.07,.19,MAT.dark,.014);
  cylinder('Leveling screw',bench,x,.085,z,.032,.12,MAT.chrome);
  for(let xoff of [-.054,.054])for(let zoff of [-.054,.054])bolt(bench,x+xoff,.074,z+zoff,.015);
 }
 for(let z of [-.61,.61]){profile('Lengthwise frame',bench,[-1.52,.82,z],[1.52,.82,z],.07);profile('Lower structural member',bench,[-1.52,.26,z],[1.52,.26,z],.07)}
 for(let x of [-1.52,1.52]){profile('Cross frame',bench,[x,.82,-.61],[x,.82,.61],.07);profile('Lower cross frame',bench,[x,.26,-.61],[x,.26,.61],.07)}
 box('Lower cable and utility shelf',bench,0,.33,-.05,2.96,.035,1.1,MAT.dark,.009);
 box('Precision worktop',bench,0,Y0,-.02,W,.092,D,MAT.steel,.014);
 box('Black tool surface coating',bench,0,Y0+.051,-.02,W-.06,.018,D-.06,MAT.foam,.004);
 // Surface grid and rows of threaded holes in the top plate.
 box('Calibration tooling plate',bench,0,1.024,.18,1.28,.045,.78,MAT.steel,.009);
 for(let i=0;i<10;i++)for(let j=0;j<5;j++){
  const x=-.54+i*.12,z=-.10+j*.14;
  cylinder('Fixture threaded insert',bench,x,1.048,z,.009,.0025,MAT.black,.009,12);
  if((i===0||i===9)&&(j===0||j===4))bolt(bench,x,1.052,z,.012,MAT.chrome);
 }
 for(let x of [-1.54,1.54])for(let z of [-.62,.62])bolt(bench,x,1.015,z,.018,MAT.alu);
 box('Front edge branding rail',bench,0,.912,.74,3.2,.105,.038,MAT.navy,.005);
 label('Workbench logo',bench,'ROBOTGYM    ·    DUAL ARM DATA CELL',0,.916,.762,2.0,.074,{size:.47,color:'#c8e6e5'});
 // Control enclosures and cable management.
 for(let x of [-1.03,1.03]){
   box('Servo drive cabinet',bench,x,.52,-.29,.53,.44,.56,MAT.navy,.028);box('Cabinet door',bench,x,.53,.002,.47,.38,.029,MAT.dark,.008);
   for(let j=0;j<10;j++)box('Drive ventilation',bench,x,.42+j*.028,.020,.34,.009,.013,MAT.black,0,false);
   cylinder('Controller status',bench,x-.16,.677,.025,.015,.015,MAT.green).rotation.x=Math.PI/2;
   tube('Power cable',bench,[[x,.49,-.56],[x,.58,-.68],[x,.87,-.62],[x,1.01,-.34]],.022,MAT.rubber);
 }
 // Integrated e-stop, duty indication.
 box('E-stop panel',bench,1.40,.87,.768,.23,.13,.075,MAT.yellow,.007);
 const est=cylinder('Mushroom emergency stop',bench,1.40,.87,.823,.051,.055,MAT.red,.068,32);est.rotation.x=Math.PI/2;
 const p=cylinder('Cycle status button',bench,1.22,.87,.809,.023,.022,MAT.green);p.rotation.x=Math.PI/2;
 return bench;
}
function lensCamera(name,parent,x,y,z,target){
 const g=group(name,parent,x,y,z);g.quaternion.setFromUnitVectors(Z,v(...target).sub(v(x,y,z)).normalize());
 box('Depth sensor aluminium unibody',g,0,0,0,.25,.074,.075,MAT.navy,.012);
 box('Optical front plate',g,0,0,.043,.237,.065,.020,MAT.black,.007);
 for(let dx of [-.082,0,.082]){let shell=cylinder('Optical barrel',g,dx,0,.059,.026,.025,MAT.chrome,.026,24);shell.rotation.x=Math.PI/2;let len=cylinder('Coated depth optic',g,dx,0,.075,.019,.012,MAT.lens,.019,24);len.rotation.x=Math.PI/2;let ring=torus('Lens retaining ring',g,dx,0,.082,.021,.003,MAT.black);if(dx===0)len.material=MAT.lens}
 cylinder('Camera power LED',g,.109,.022,.058,.006,.008,MAT.blueLed).rotation.x=Math.PI/2;
 for(let dx of [-.109,.109])for(let yy of [-.021,.021])bolt(g,dx,yy,.055,.005,MAT.chrome,'z');
 label('Sensor serial',g,'RGB-D',0,-.026,.057,.07,.016,{size:.5,color:'#b6d4dd'});
 return g;
}
function gantry(){
 const G=group('Multi-view capture gantry',root);
 const xL=-1.86,xR=1.86,zB=-1.17,zF=.52,H=2.63;
 for(let x of [xL,xR])for(let z of [zB,zF]){
   profile('Sensor gantry vertical',G,[x,.06,z],[x,H,z],.083);
   box('Gantry floor plate',G,x,.023,z,.23,.046,.23,MAT.steel,.012);for(let dx of [-.07,.07])for(let dz of [-.07,.07])bolt(G,x+dx,.052,z+dz,.014);
   box('Upper gusset',G,x,H-.14,z,.115,.26,.10,MAT.dark,.008);
   for(let y of [H-.22,H-.1])bolt(G,x+.001,y,z+.054,.013,MAT.chrome,'z');
 }
 for(let z of [zB,zF])profile('Long capture rail',G,[xL,H,z],[xR,H,z],.085);
 for(let x of [xL,xR])profile('Cross capture rail',G,[x,H,zB],[x,H,zF],.085);
 for(let z of [-.37])profile('Central sensor rail',G,[xL,H,z],[xR,H,z],.065);
 const cams=CAPTURE_POS;
 for(let i=0;i<cams.length;i++){
   const [x,y,z]=cams[i];box('Sensor mounting cradle',G,x,y+.07,z,.15,.12,.12,MAT.steel,.007);lensCamera('RGB-D camera '+(i+1),G,x,y,z,CAPTURE_TARGET);
   tube('Sensor synchronization harness',G,[[x,y+.035,z],[x,y+.12,z],[x,H+.055,z],[x*.40,H+.055,z],[0,H+.055,-.37],[1.84,H+.055,-.37],[1.84,H+.055,-1.17],[1.84,2.39,-1.17],[1.84,1.05,-1.17]],.010,MAT.rubber);
 }
 LEDbar(G,0,H-.077,zB+.20,2.25);
 // Top cable trunk and metal tags.
 box('Gantry wire rail',G,0,H+.07,-.38,3.54,.045,.095,MAT.dark,.006);
 for(let x=-1.65;x<1.7;x+=.22)box('Cable guide',G,x,H+.098,-.38,.032,.031,.13,MAT.rubber,.003);
 box('Station header panel',G,0,H+.005,.591,1.04,.20,.035,MAT.navy,.007);label('Header sign',G,'CELL 01   /   RGB-D SYNC',0,H+.006,.614,1.0,.14,{color:'#dcf1ef',size:.43});
}
function screenTexture(){
 const c=canvas(960,540),ctx=c.getContext('2d');
 ctx.fillStyle='#071d27';ctx.fillRect(0,0,960,540);ctx.fillStyle='#112e3b';ctx.fillRect(16,16,928,75);
 ctx.font='bold 30px Arial';ctx.fillStyle='#b8e9e0';ctx.fillText('ROBOTGYM | CELL 01',35,65);ctx.font='bold 20px Arial';ctx.fillStyle='#69d9b0';ctx.fillText('● DATA SYNC',722,62);
 const panels=[[20,111,448,240,'CAMERA 01 / RGB'],[484,111,455,240,'CAMERA 02 / DEPTH']];
 panels.forEach(([x,y,w,h,n],i)=>{ctx.fillStyle='#142f3c';ctx.fillRect(x,y,w,h);ctx.fillStyle='#7d99aa';ctx.font='17px Arial';ctx.fillText(n,x+13,y+25);ctx.strokeStyle='#456775';ctx.lineWidth=2;for(let k=0;k<8;k++){ctx.beginPath();ctx.moveTo(x+12+k*(w-24)/7,y+49);ctx.lineTo(x+12+k*(w-24)/7,y+h-10);ctx.stroke()}for(let k=0;k<5;k++){ctx.beginPath();ctx.moveTo(x+12,y+49+k*(h-62)/4);ctx.lineTo(x+w-12,y+49+k*(h-62)/4);ctx.stroke()}ctx.strokeStyle=i?'#e8c275':'#5ddac1';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x+w*.15,y+h*.75);ctx.lineTo(x+w*.33,y+h*.40);ctx.lineTo(x+w*.61,y+h*.62);ctx.lineTo(x+w*.82,y+h*.38);ctx.stroke();ctx.strokeRect(x+w*.30,y+h*.44,w*.38,h*.30);});
 for(let i=0;i<3;i++){ctx.fillStyle='#102d3a';ctx.fillRect(20+i*312,367,290,148);ctx.fillStyle='#83a0ad';ctx.font='18px Arial';ctx.fillText(['ROBOT A','ROBOT B','SENSOR SYNC'][i],35+i*312,400);ctx.fillStyle='#77dfbc';ctx.font='bold 27px Arial';ctx.fillText(['READY','READY','LOCKED'][i],35+i*312,440);ctx.strokeStyle='#41707d';ctx.lineWidth=3;ctx.beginPath();for(let k=0;k<27;k++){let x=35+i*312+k*9,y=482+Math.sin(k*.65+i*2)*9+Math.cos(k*.23)*5;if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.stroke()}
 return tex(c)
}
function monitor(parent,x,y,z,rot=0){
 const g=group('HMI data acquisition display',parent,x,y,z);g.rotation.y=rot;
 box('HMI casing',g,0,0,0,.66,.405,.055,MAT.navy,.016);
 box('HMI protective bezel',g,0,0,.032,.633,.378,.018,MAT.black,.010);
 const tm=screenTexture(),m=new T.MeshStandardMaterial({map:tm,emissiveMap:tm,emissive:0xffffff,emissiveIntensity:.43,metalness:.1,roughness:.29});
 mesh('Live dashboard screen',new T.PlaneGeometry(.598,.337),m,g,0,.006,.043,false);
 box('HMI stand',g,0,-.27,-.026,.062,.18,.073,MAT.steel,.008);
 box('HMI foot',g,0,-.37,-.02,.25,.027,.17,MAT.steel,.006);
 cylinder('HMI power LED',g,.286,-.177,.043,.006,.002,MAT.green).rotation.x=Math.PI/2;
 for(let i=0;i<3;i++)box('Screen control',g,.235-i*.031,-.177,.045,.013,.008,.004,MAT.steel,.001);
 return g;
}
function enclosure(){
 // Small mobile computer pedestal at the right of the cell.
 const c=group('Edge compute and recorder cabinet',root,2.34,0,-.83);
 floorDecal(root,2.34,-.83,.94,1.2,.55);
 box('Compute tower frame',c,0,.55,0,.71,1.08,.77,MAT.navy,.026);
 box('Front equipment hatch',c,0,.55,.403,.66,1.00,.035,MAT.dark,.014);
 box('Front recessed panel',c,0,.55,.428,.59,.91,.016,MAT.black,.007);
 for(let i=0;i<9;i++){let y=.19+i*.092;box('GPU / sensor recording module',c,0,y,.442,.55,.074,.032,MAT.steel,.005);for(let x=-.22;x<.18;x+=.027)box('Module vent',c,x,y,.461,.016,.043,.005,MAT.black,0,false);let l=cylinder('Module light',c,.235,y,.467,.008,.004,i%3===0?MAT.blueLed:MAT.green,.008,16);l.rotation.x=Math.PI/2;}
 for(let x of [-.25,.25])for(let z of [-.26,.26]){let wheel=cylinder('Trolley caster',c,x,.06,z,.066,.06,MAT.rubber);wheel.rotation.z=Math.PI/2}
 box('Compute cabinet top',c,0,1.108,0,.75,.048,.80,MAT.steel,.012);monitor(c,0,1.51,.05,-.18);
 label('Edge compute label',c,'EDGE COMPUTE / SENSOR SYNC',0,1.03,.45,.58,.060,{bg:'#254952',color:'#cbe3e1',size:.40});
 tube('I/O harness',root,[[2.34,.35,-1.20],[2.34,.15,-1.3],[1.92,.10,-1.32],[1.85,.20,-1.18],[1.85,1.10,-1.18]],.027,MAT.rubber);
 // Material staging cart on left.
 const cart=group('Cardboard material cart',root,-2.33,0,-.80);
 for(let x of [-.25,.25])for(let z of [-.31,.31]){profile('Cart upright',cart,[x,.11,z],[x,.94,z],.04);let wheel=cylinder('Cart caster',cart,x,.065,z,.065,.045,MAT.rubber);wheel.rotation.z=Math.PI/2;}
 for(let y of [.31,.83])box('Material cart shelf',cart,0,y,0,.61,.041,.72,MAT.steel,.009);
 for(let i=0;i<5;i++){box('Flat cardboard sheet',cart,0,.86+i*.016,0,.50,.012,.59,MAT.paper,.001);box('Corrugated edge',cart,0,.86+i*.016,.297,.50,.013,.005,MAT.edge,0,false)}
 box('Spare folding sample',cart,0,.43,0,.47,.19,.51,MAT.paper,.006);
 for(let x of [-.27,.27])box('Cart safety panel',cart,x,.53,.01,.04,.30,.63,MAT.navy,.005);
 label('Cart label',cart,'MATERIAL',0,.80,.376,.48,.056,{bg:'#29444c',color:'#e2c484',size:.52});
}
function joint(name,parent,r,w){
 const g=group(name,parent);
 cylinder('Joint housing',g,0,0,0,r,w,MAT.white,r*.98,48);
 cylinder('Outer actuator band',g,0,0,0,r*1.012,w*.43,MAT.steel,r*1.012,48);
 for(let sign of [-1,1]){
   cylinder('Bearing seal',g,0,sign*(w/2+.004),0,r*.84,.016,MAT.black,r*.84,40);
   cylinder('Actuator face',g,0,sign*(w/2+.013),0,r*.71,.015,MAT.teal,r*.71,40);
   cylinder('Center machined hub',g,0,sign*(w/2+.024),0,r*.29,.012,MAT.chrome,r*.29,32);
   for(let i=0;i<8;i++){let a=i*Math.PI/4;let x=Math.cos(a)*r*.59,z=Math.sin(a)*r*.59;
      cylinder('Recessed hex bolt',g,x,sign*(w/2+.025),z,r*.059,.009,MAT.chrome,r*.059,6);
      cylinder('Bolt recess',g,x,sign*(w/2+.030),z,r*.025,.003,MAT.black,r*.025,6);
   }
 }
 return g;
}
function taperedLink(name,parent,L,r1,r2){
 const g=group(name,parent);const pts=[[-L*.5,r1*.72],[-L*.46,r1*.91],[-L*.35,r1],[-L*.15,r1*.91],[L*.17,r2*1.04],[L*.38,r2],[L*.47,r2*.9],[L*.50,r2*.72]];
 const shape=pts.map(([y,r])=>new T.Vector2(r,y));mesh('Tapered powder-coated structural housing',new T.LatheGeometry(shape,64),MAT.white,g);
 for(let yy of [-L*.43,L*.43]){let ring=torus('Joint seam',g,0,yy,0,yy<0?r1*.88:r2*.87,.006,MAT.black);ring.rotation.x=Math.PI/2}
 const inner=box('Stamped link reinforcement',g,0,0,r1*.69,r1*.85,L*.67,.032,MAT.steel,.009);
 for(let z of [-1,1]){
  box('Molded access cover',g,0,-L*.04,z*(r1*.70),r1*.70,L*.38,.019,MAT.white,.013);
  for(let yy of [-L*.19,L*.12]){let b=bolt(g,0,yy,z*(r1*.82),r1*.065,MAT.chrome,'z');}
 }
 label('Link serial plate',g,'RG–A6',0,-L*.06,r1*.834,r1*.71,L*.09,{bg:'#424949',size:.55,color:'#e4e9e3'});
 for(let yy of [-L*.20,L*.20])bolt(g,0,yy,r1*.72,r1*.085,MAT.chrome,'z');
 return g;
}
function gripper(parent){
 const g=group('Electric parallel gripper',parent);
 cylinder('ISO tool flange',g,0,0,0,.068,.045,MAT.chrome,.068,32);
 cylinder('Tool locking ring',g,0,-.030,0,.060,.024,MAT.black,.060,32);
 box('Electric gripper actuator',g,0,-.088,0,.136,.105,.104,MAT.navy,.016);
 box('Servo guide rail',g,0,-.145,0,.174,.026,.086,MAT.chrome,.003);
 for(let x of [-.049,.049])for(let z of [-.035,.035])bolt(g,x,-.075,z,.007,MAT.chrome);
 label('Gripper code',g,'GRIP',0,-.085,.054,.108,.040,{color:'#aedfdb',size:.52});
 let jaws=[];
 for(let sign of [-1,1]){let jaw=group('Gripper finger',g,sign*.062,-.158,0);
  box('Machined finger',jaw,0,-.039,0,.027,.097,.046,MAT.chrome,.004);
  box('Rubber pad',jaw,-sign*.012,-.075,0,.012,.037,.049,MAT.rubber,.003);
  for(let k=0;k<5;k++)box('Grip texture',jaw,-sign*.019,-.062-k*.006,0,.003,.003,.046,MAT.dark,0,false);
  jaws.push(jaw)
 }
 return{g,jaws}
}
// Official UR10e URDF visual offsets and nominal joint origins (metres, radians).
// The seven meshes are converted from the BSD-3-Clause ROS2 visual DAE files.
const UR_NAMES=['base','shoulder','upperarm','forearm','wrist1','wrist2','wrist3'];
const UR_DATA=new Map(),UR_GEOMETRY=new Map();
const UR_ORIGINS=[
 [0,0,.1807,0,0,0],[0,0,0,Math.PI/2,0,0],[-.6127,0,0,0,0,0],
 [-.57155,0,.17415,0,0,0],[0,-.11985,0,Math.PI/2,0,0],[0,.11655,0,Math.PI/2,Math.PI,Math.PI]
];
const UR_VISUAL=[
 [0,0,0,0,0,Math.PI],[0,0,0,0,0,Math.PI],[0,0,.1762,Math.PI/2,0,-Math.PI/2],
 [0,0,.0393,Math.PI/2,0,-Math.PI/2],[0,0,-.135,Math.PI/2,0,0],
 [0,0,-.120,0,0,0],[0,-.0005,-.1168,Math.PI/2,0,0]
];
async function loadURAssets(){
 await Promise.all(UR_NAMES.map(async name=>{
  const r=await fetch('./assets/ur10e/'+name+'.bin');if(!r.ok)throw Error('Missing UR10e mesh '+name);UR_DATA.set(name,await r.arrayBuffer());
 }));
}
function urParts(name){
 if(UR_GEOMETRY.has(name))return UR_GEOMETRY.get(name);
 const raw=UR_DATA.get(name);if(!raw)throw Error('UR mesh not loaded: '+name);
 const d=new DataView(raw),count=d.getUint32(4,true);if(d.getUint32(0,false)!==0x55524d31)throw Error('Bad URM1 header');
 let offset=8,parts=[];
 for(let p=0;p<count;p++){
  const material=d.getUint32(offset,true),nv=d.getUint32(offset+4,true),ni=d.getUint32(offset+8,true);offset+=12;
  const P=new Float32Array(nv*3),N=new Float32Array(nv*3),UV=new Float32Array(nv*2),I=new Uint16Array(ni);
  for(let i=0;i<P.length;i++,offset+=2)P[i]=d.getInt16(offset,true)/20000;
  for(let i=0;i<N.length;i++,offset++)N[i]=d.getInt8(offset)/127;
  if(offset%2)offset++;
  for(let i=0;i<ni;i++,offset+=2)I[i]=d.getUint16(offset,true);
  for(let i=0;i<nv;i++){UV[i*2]=Math.atan2(P[i*3+1],P[i*3])/(2*Math.PI)+.5;UV[i*2+1]=P[i*3+2]*3}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('uv',new T.BufferAttribute(UV,2));g.setIndex(new T.BufferAttribute(I,1));g.computeBoundingSphere();
  parts.push({g,material});
 }
 UR_GEOMETRY.set(name,parts);return parts;
}
function rpy(obj,p){obj.position.set(p[0],p[1],p[2]);obj.rotation.set(p[3],p[4],p[5],'ZYX');return obj;}
function attachUR(parent,name,index){
 const visual=rpy(group('UR10e '+name+' visual',parent),UR_VISUAL[index]);
 const mats=[MAT.urLight,MAT.urBlue,MAT.urJoint,MAT.urBlack,MAT.urLight];
 for(const p of urParts(name))mesh('UR10e '+name, p.g,mats[p.material]||MAT.urLight,visual);
}
const IK_Q=new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2); // tool0 +Z down in scene coordinates
function robot(name,x,z,side){
 const R=group(name,root),bY=1.062;
 const base=group('Machined mounting pedestal',R,x,bY,z);
 cylinder('Stainless 50 mm adapter',base,0,-.025,0,.151,.050,MAT.steel,.151,64);
 for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;bolt(base,Math.cos(a)*.13,-.002,Math.sin(a)*.13,.008,MAT.dark);}
 const zUp=group('REP-103 base link',R,x,bY,z);zUp.rotation.x=-Math.PI/2;
 const mount=group('base_link_inertia',zUp);mount.rotation.z=Math.PI;attachUR(mount,'base',0);
 const joints=[];let link=mount;
 for(let i=0;i<6;i++){
  const origin=rpy(group('UR10e nominal origin '+(i+1),link),UR_ORIGINS[i]);
  const joint=group('UR10e revolute joint '+(i+1),origin);joints.push(joint);
  attachUR(joint,UR_NAMES[i+1],i+1);link=joint;
 }
 const flange=rpy(group('UR flange',link),[0,0,0,0,-Math.PI/2,-Math.PI/2]);
 const tool0=rpy(group('ROS tool0',flange),[0,0,0,Math.PI/2,0,Math.PI/2]);
 const end=gripper(tool0);end.g.rotation.x=-Math.PI/2;
 const home=v(side*.65,1.62,.045);
 label('Cell robot ID',base,side<0?'A / UR10e':'B / UR10e',0,-.012,.152,.17,.034,{bg:'#273033',color:'#e7ede9',size:.52});
 return {R,base,joints,tool0,end,home,side,q:new Array(6).fill(0),samples:[],errors:[]};
}
function applyQ(r,q){for(let k=0;k<6;k++)r.joints[k].rotation.z=q[k];r.R.updateWorldMatrix(true,true);}
function solveLinear(A,b){
 let n=b.length,M=A.map((r,i)=>[...r,b[i]]);
 for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;
  [M[i],M[p]]=[M[p],M[i]];const d=M[i][i];if(Math.abs(d)<1e-11)return new Array(n).fill(0);
  for(let j=i;j<=n;j++)M[i][j]/=d;
  for(let k=0;k<n;k++)if(k!==i){let m=M[k][i];for(let j=i;j<=n;j++)M[k][j]-=m*M[i][j]}
 }return M.map(r=>r[n]);
}
function ik(r,target,seed,iters=90){
 let q=seed.slice(),err=Infinity,ang=Infinity;
 for(let it=0;it<iters;it++){
  applyQ(r,q);const p=r.tool0.getWorldPosition(v(0,0,0)),rot=r.tool0.getWorldQuaternion(new T.Quaternion());
  const e=target.clone().sub(p),dq=IK_Q.clone().multiply(rot.invert());if(dq.w<0)dq.set(-dq.x,-dq.y,-dq.z,-dq.w);
  const len=Math.hypot(dq.x,dq.y,dq.z),angle=2*Math.atan2(len,Math.max(0,dq.w)),w=len>1e-9?angle/len:2;
  const a=v(dq.x*w,dq.y*w,dq.z*w);err=e.length();ang=a.length();
  if(err<.0012&&ang<.012)break;
  const weight=.34,E=[e.x,e.y,e.z,a.x*weight,a.y*weight,a.z*weight],J=[];
  for(const j of r.joints){const op=j.getWorldPosition(v(0,0,0)),axis=Z.clone().applyQuaternion(j.getWorldQuaternion(new T.Quaternion())),t=axis.clone().cross(p.clone().sub(op));J.push([t.x,t.y,t.z,axis.x*weight,axis.y*weight,axis.z*weight]);}
  const damping=.033,A=J.map((u,i)=>J.map((z,j)=>u.reduce((sum,t,k)=>sum+t*z[k],0)+(i===j?damping*damping:0))),b=J.map(u=>u.reduce((sum,t,k)=>sum+t*E[k],0)),delta=solveLinear(A,b);
  q=q.map((v,k)=>v+clamp(delta[k],-.18,.18));
 }
 applyQ(r,q);
 const pos=r.tool0.getWorldPosition(v(0,0,0)),rot=r.tool0.getWorldQuaternion(new T.Quaternion());
 err=pos.distanceTo(target);ang=rot.angleTo(IK_Q);
 const heights=r.joints.map(j=>j.getWorldPosition(v(0,0,0)).y);
 const penalty=heights.slice(1).reduce((a,h)=>a+Math.max(0,1.095-h)*10,0);
 return {q,err,ang,penalty,heights};
}
function motionTarget(r,t){
 const alpha=seg(t,4,8)*Math.PI/2;
 const point=v(r.side*(.27+.185*Math.cos(alpha)),1.071+.044+.185*Math.sin(alpha)+.245,-.18);
 return r.home.clone().lerp(point,seg(t,1,3)).lerp(r.home,seg(t,9,11.7));
}
function buildTrajectory(r){
 let best=null,bestScore=Infinity;
 for(const pan of [-Math.PI,-Math.PI/2,0,Math.PI/2,Math.PI])for(const elbow of [-1,1]){
  const seed=[pan,-1.6,elbow*1.75,-1.6,-Math.PI/2,0],a=ik(r,r.home,seed,130);
  const score=a.err*50+a.ang+a.penalty+Math.max(0,1.50-a.heights[2])*2 +a.q.reduce((a,q)=>a+Math.abs(q)*.005,0);
  if(score<bestScore){best=a;bestScore=score;}
 }
 let q=best.q;
 for(let i=0;i<=120;i++){
  let t=i/10,a=ik(r,motionTarget(r,t),q,40);q=a.q;r.samples.push(q.slice());r.errors.push([a.err,a.ang]); 
 }
 applyQ(r,r.samples[0]);
 console.log('UR10e',r.side,'max TCP error',Math.max(...r.errors.map(x=>x[0])).toFixed(4),'m; max angle',Math.max(...r.errors.map(x=>x[1])).toFixed(4),'rad');
}
function pose(r,t,grip=0){
 const f=clamp(t*10,0,120),i=Math.floor(f),j=Math.min(120,i+1),q=r.samples[i].map((x,k)=>lerp(x,r.samples[j][k],f-i));
 r.q=q;applyQ(r,q);
 const opening=lerp(.062,.027,grip);r.end.jaws.forEach((j,i)=>j.position.x=(i===0?-1:1)*opening);
}
function cardboard(){
 fixture=group('Folding fixture and workpiece',root,0,1.071,-.18);
 box('Fixture base',fixture,0,0,0,1.08,.036,.58,MAT.dark,.006);
 for(let s of [-1,1]){
  box('Fixture clamp block',fixture,s*.46,.052,-.0,.09,.095,.32,MAT.chrome,.005);
  for(let z of [-.10,.10])bolt(fixture,s*.46,.102,z,.015);
 }
 const length=.41,baseW=.54,sideW=.20,th=.012;
 fold=group('Scored corrugated carton blank',fixture,0,.044,0);
 box('Carton central base',fold,0,0,0,baseW,th,length,MAT.paper,.001);
 // Two fixed end flaps act as a simple prepared blank; side panels fold around scored hinges.
 for(let s of [-1,1]){box('Prepared end flap',fold,0,.082,s*(length/2-.005),baseW,.153,th,MAT.paper,.001);box('End flap crease',fold,0,.004,s*(length/2),baseW,.004,.018,MAT.edge,0,false)}
 function flap(s){let g=group(s<0?'Left score hinge':'Right score hinge',fold,s*baseW/2,0,0);box('Side flap sheet',g,s*sideW/2,0,0,sideW,th,length,MAT.paper,.001);box('Fluted outer edge',g,s*sideW,0,0,.004,th,length,MAT.edge);for(let j=0;j<19;j++)box('Individual flute',g,s*(sideW+.002),0,-length/2+.012+j*.021,.002,th*.82,.008,j%2?MAT.paper:MAT.edge,0,false);box('Score crease',g,s*.007,.007,0,.012,.003,length,MAT.edge);return g}
 foldL=flap(-1);foldR=flap(1);
 // Optical pose fiducials printed on fixture rather than the workpiece.
 for(let x of [-.37,.37])for(let z of [-.25,.25]){
   let c=canvas(128),ct=c.getContext('2d');ct.fillStyle='#efede4';ct.fillRect(0,0,128,128);ct.fillStyle='#182629';ct.fillRect(11,11,106,106);ct.fillStyle='#efede4';for(let i=0;i<5;i++)for(let j=0;j<5;j++)if((i*7+j*3+(x>0?3:0)+(z>0?5:0))%4>1)ct.fillRect(21+i*17,21+j*17,17,17);
   let m=new T.MeshBasicMaterial({map:tex(c)}),plane=mesh('Optical fiducial',new T.PlaneGeometry(.070,.070),m,fixture,x,.025,z,false);plane.rotation.x=-Math.PI/2;
 }
}

// Batch opaque static meshes by material / shadow flags. Preserve every articulated
// subassembly as its own parent so the IK animation remains editable and deterministic.
function batchMeshes(parent,children=parent.children.slice()){
 parent.updateWorldMatrix(true,true);
 const inv=parent.matrixWorld.clone().invert(), batches=new Map();
 for(const obj of children)obj.traverse(o=>{
   if(!o.isMesh||Array.isArray(o.material)||o.material.transparent)return;
   const k=o.material.uuid+'|'+o.castShadow+'|'+o.receiveShadow;
   if(!batches.has(k))batches.set(k,[]);
   batches.get(k).push(o)
 });
 const q=new T.Vector3(),n=new T.Vector3(),mx=new T.Matrix4(),nm=new T.Matrix3();
 for(const list of batches.values()){
  if(list.length<2)continue;
  const mat=list[0].material,cast=list[0].castShadow,receive=list[0].receiveShadow;
  let nv=0,ni=0;for(const o of list){const g=o.geometry;nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
  let pos=new Float32Array(nv*3),normal=new Float32Array(nv*3),uv=new Float32Array(nv*2),index=new (nv>65535?Uint32Array:Uint16Array)(ni),vo=0,io=0;
  for(const o of list){
   let g=o.geometry,a=g.attributes.position,b=g.attributes.normal,c=g.attributes.uv;
   mx.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(mx);
   for(let i=0;i<a.count;i++){q.fromBufferAttribute(a,i).applyMatrix4(mx);q.toArray(pos,(vo+i)*3);if(b)n.fromBufferAttribute(b,i).applyMatrix3(nm).normalize();else n.set(0,1,0);n.toArray(normal,(vo+i)*3);if(c){uv[(vo+i)*2]=c.getX(i);uv[(vo+i)*2+1]=c.getY(i)}}
   if(g.index)for(let i=0;i<g.index.count;i++)index[io++]=g.index.getX(i)+vo;else for(let i=0;i<a.count;i++)index[io++]=vo+i;
   vo+=a.count;o.removeFromParent();
  }
  let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere();
  let o=mesh('Optimized '+mat.name,g,mat,parent,0,0,0,cast);o.receiveShadow=receive;
 }
}
function optimize(){
 const staticChildren=root.children.filter(o=>o!==architecture&&o!==robotA.R&&o!==robotB.R&&o!==fixture&&o!==human?.R);
 for(const o of staticChildren)if(o.isGroup)batchMeshes(o);batchMeshes(architecture,architecture.children.filter(o=>o!==hall));batchMeshes(hall,hall.children.filter(o=>o!==ceiling));batchMeshes(ceiling);
 // Fixture base is static; hinge geometry and grippers must retain their own pivots.
 batchMeshes(fixture,fixture.children.filter(o=>o!==fold));
 batchMeshes(fold,fold.children.filter(o=>o!==foldL&&o!==foldR));batchMeshes(foldL);batchMeshes(foldR);
 for(const r of [robotA,robotB]){
  batchMeshes(r.base);
  batchMeshes(r.end.g,r.end.g.children.filter(o=>!r.end.jaws.includes(o)));
  for(const j of r.end.jaws)batchMeshes(j)
 }
}
// Human stage: original workwear on MakeHuman's CC0 anthropometric source geometry.
 // World-space hand landmarks are synthetic kinematic positions, not measured tracking.
function makeHuman(){
 const R=group('Human demonstration operator',root,0,0,.57);R.rotation.y=Math.PI;
 const {meta,bin}=humanAsset,view=new DataView(bin),parts=[],J=meta.joints;
 if(view.getUint32(0,false)!==0x484d5831)throw Error('Bad HMX1 operator');
 const materials={jacket:MAT.operatorJacket,trousers:MAT.operatorTrousers,reflective:MAT.operatorReflective,boots:MAT.operatorBoot,head:MAT.operatorSkin,gloves:MAT.operatorGlove,eyes:MAT.operatorEye,lashes:MAT.operatorIris};
 let off=8;
 for(const p of meta.parts){
  const nv=view.getUint32(off,true),ni=view.getUint32(off+4,true);off+=8;const P=new Float32Array(nv*3),UV=new Float32Array(nv*2),idx=new Uint16Array(ni);
  for(let i=0;i<P.length;i++,off+=2)P[i]=view.getInt16(off,true)/10000;
  for(let i=0;i<UV.length;i++,off+=4)UV[i]=view.getFloat32(off,true);
  for(let i=0;i<idx.length;i++,off+=2)idx[i]=view.getUint16(off,true);
  let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P.slice(),3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(UV,2));g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();
  const o=mesh('Operator '+p.name,g,materials[p.name],R);o.frustumCulled=false;parts.push({geo:g,rest:P,name:p.name});
 }
 const head=group('Operator cap, eyes and safety spectacles',R);
 const cap=mesh('Cloth work cap',new T.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI*.58),MAT.operatorCap,head,0,1.600,.043);cap.scale.set(.101,.076,.107);
 box('Cap bill',head,0,1.613,.143,.174,.012,.115,MAT.operatorCap,.005);
 for(const sign of [-1,1]){
  const e=J[(sign>0?'l':'r')+'-eye-target'];let iris=sphere('Visible dark iris',head,e[0],e[1],e[2]-.011,.009,MAT.operatorIris);iris.scale.set(1,.84,.32);
  box('Spectacle lens',head,sign*.039,1.549,.166,.068,.038,.012,MAT.operatorLens,.006);
  tube('Spectacle frame',head,[[sign*.006,1.56,.172],[sign*.034,1.569,.172],[sign*.073,1.56,.154],[sign*.094,1.55,.06]],.0035,MAT.operatorCap);
 }
 box('Spectacle bridge',head,0,1.55,.171,.022,.006,.008,MAT.operatorCap,.002);
 const collar=group('Workwear seam and ID',R);
 // Jacket zipper and a visible ID patch. No logo from the original body model.
 box('Jacket zipper',collar,0,1.13,.123,.008,.35,.007,MAT.operatorCap,.001);
 box('Operator ID badge',collar,.085,1.27,.122,.075,.045,.005,MAT.navy,.003);
 label('Operator ID label',collar,'RG / 01',.085,1.27,.126,.065,.028,{bg:'#20333b',color:'#d4e1da',size:.47});
 const arms=[1,-1].map(sign=>{let k=sign===1?'l':'r',sh=v(...J[k+'-shoulder']),el=v(...J[k+'-elbow']),wr=v(...J[k+'-hand']),palm=v(...J[k+'-hand-2']);return {sign,k,sh,el,wr,palm,upper:el.clone().sub(sh),fore:wr.clone().sub(el),handDir:palm.clone().sub(wr).normalize(),landmarks:[],wrist:null}});
 // Anatomical digit chains; palm normal is mirrored with the rest hand.
 for(const h of arms){
  h.digits=Array.from({length:5},(_,i)=>({rest:Array.from({length:4},(_,j)=>v(...J[h.k+'-finger-'+(i+1)+'-'+(j+1)]))}));
  const across=h.digits[1].rest[0].clone().sub(h.digits[4].rest[0]);
  const normal=h.handDir.clone().cross(across).normalize().multiplyScalar(h.sign);
  for(const d of h.digits){d.axis=d.rest[3].clone().sub(d.rest[0]).normalize().cross(normal).normalize();d.now=d.rest.map(x=>x.clone());d.rot=d.rest.slice(0,3).map(()=>new T.Quaternion());}
 }
 // Cache rest-point blend weights so deformation involves no topology or weights rebuild.
 for(const part of parts){part.weights=[];for(let i=0;i<part.rest.length;i+=3){
   let p=v(part.rest[i],part.rest[i+1],part.rest[i+2]),a=arms[p.x>=0?0:1],isArm=p.y>.88&&p.y<1.45&&Math.abs(p.x)>.13;
   let arm=isArm?smooth((Math.abs(p.x)-.145)/.085):0;if(part.name==='gloves')arm=1;
   const fore=smooth((p.clone().sub(a.el).dot(a.fore.clone().normalize())+.045)/.09),hand=smooth((p.clone().sub(a.wr).dot(a.fore.clone().normalize())+.025)/.060);
   let digit=null,best=.032;
   if(part.name==='gloves')for(const d of a.digits)for(let j=0;j<3;j++){const segment=d.rest[j+1].clone().sub(d.rest[j]),t=clamp(p.clone().sub(d.rest[j]).dot(segment)/segment.lengthSq(),0,1),dist=p.distanceTo(d.rest[j].clone().addScaledVector(segment,t));if(dist<best){best=dist;digit={d,j,t,blend:smooth((.032-dist)/.018)*(j===0?smooth((t+.18)/.65):1)};}}
   part.weights.push({a,arm,fore,hand,digit});
 }}
 human={R,head,collar,arms,parts,J,landmarks:[]};human.R.visible=false;return human;
}
function humanPose(t){
 if(!human)return;const a=seg(t,1,3),f=seg(t,4,8),back=seg(t,9,11.7),activity=a*(1-back),alpha=f*Math.PI/2,lean=.072*activity;
 const leanAt=y=>lean*clamp((y-.86)/.53,0,1);
 human.head.position.z=lean;human.collar.position.z=lean*.65;
 for(const h of human.arms){
  const sh=h.sh.clone();sh.z+=leanAt(sh.y);
  const home=v(h.sign*.235,1.055,.19),reach=v(h.sign*(.27+.17*Math.cos(alpha)+.071),1.115+.17*Math.sin(alpha)-.010,.43);
  let wr=home.clone().lerp(reach,activity),dir=wr.clone().sub(sh),d=clamp(dir.length(),.035,h.upper.length()+h.fore.length()-.009);dir.normalize();wr.copy(sh).addScaledVector(dir,d);
  const l1=h.upper.length(),l2=h.fore.length(),along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  let bend=v(h.sign*.85,-.78,-.18);bend.addScaledVector(dir,-bend.dot(dir)).normalize();let el=sh.clone().addScaledVector(dir,along).addScaledVector(bend,height);
  h.shNow=sh;h.elNow=el;h.wrNow=wr;h.qU=new T.Quaternion().setFromUnitVectors(h.upper.clone().normalize(),el.clone().sub(sh).normalize());h.qF=new T.Quaternion().setFromUnitVectors(h.fore.clone().normalize(),wr.clone().sub(el).normalize());
  const aim=v(-h.sign*.27,-.48+f*.38,.84).normalize();h.qH=new T.Quaternion().setFromUnitVectors(h.handDir,aim);
  h.curl=seg(t,2.4,3.8)*(1-seg(t,8.4,9.65));
  const points=[['wrist',h.wr]];
  for(let digit=0;digit<5;digit++){
   const d=h.digits[digit],q=new T.Quaternion();d.now[0].copy(d.rest[0]);
   const angles=digit===0?[.20,.28,.22]:[.40,.58,.35];
   for(let j=0;j<3;j++){q.multiply(new T.Quaternion().setFromAxisAngle(d.axis,angles[j]*h.curl));d.rot[j].copy(q);d.now[j+1].copy(d.rest[j+1]).sub(d.rest[j]).applyQuaternion(q).add(d.now[j]);}
   for(let j=0;j<4;j++)points.push(['finger_'+(digit+1)+'_'+(j+1),d.now[j]]);
  }
  h.landmarks=points.map(([name,p])=>({name,position_m:p.clone().sub(h.wr).applyQuaternion(h.qH).add(wr)}));
 }
 let p=v(0,0,0),base=v(0,0,0),u=v(0,0,0),lower=v(0,0,0),w=v(0,0,0);
 for(const part of human.parts){const attr=part.geo.attributes.position,arr=attr.array,rest=part.rest;
  for(let i=0,k=0;i<rest.length;i+=3,k++){p.set(rest[i],rest[i+1],rest[i+2]);base.copy(p);base.z+=leanAt(p.y);
   let b=part.weights[k];if(b.arm>.001){const h=b.a;
    u.copy(p).sub(h.sh).applyQuaternion(h.qU).add(h.shNow);lower.copy(p).sub(h.el).applyQuaternion(h.qF).add(h.elNow);w.copy(p);if(b.digit){const {d,j,blend}=b.digit;w.lerp(p.clone().sub(d.rest[j]).applyQuaternion(d.rot[j]).add(d.now[j]),blend);}w.sub(h.wr).applyQuaternion(h.qH).add(h.wrNow);
    u.lerp(lower,b.fore).lerp(w,b.hand).lerp(base,1-b.arm);u.toArray(arr,i);
   }else base.toArray(arr,i);
  }attr.needsUpdate=true;part.geo.computeVertexNormals();
 }
 human.R.updateWorldMatrix(true,true);
}
function flapDistance(p){
 let best=Infinity;
 for(const [flap,sign] of [[foldL,-1],[foldR,1]]){let q=flap.worldToLocal(p.clone()),a=q.clone();a.x=clamp(a.x,sign<0?-.20:0,sign<0?0:.20);a.y=clamp(a.y,-.006,.006);a.z=clamp(a.z,-.205,.205);best=Math.min(best,a.distanceTo(q));}
 return rounded(best);
}
function humanCapture(t){
 const out={timestamp_ms:Math.round(t*1000),phase:step,carton_world:worldPose(fold),left_flap_world:worldPose(foldL),right_flap_world:worldPose(foldR),operator_world:worldPose(human.R),hands:{}};
 for(const h of human.arms){out.hands[h.k==='l'?'left':'right']={finger_curl:rounded(h.curl),fingertip_flap_gap_m:h.landmarks.filter(l=>l.name.endsWith('_4')).map(l=>flapDistance(human.R.localToWorld(l.position_m.clone()))),landmarks:h.landmarks.map(l=>({name:l.name,position_m:human.R.localToWorld(l.position_m.clone()).toArray().map(rounded)})),shoulder_m:human.R.localToWorld(h.shNow.clone()).toArray().map(rounded),elbow_m:human.R.localToWorld(h.elNow.clone()).toArray().map(rounded)}}
 return out;
}
function updateMotion(time){
 const t=clamp(time,0,DURATION);
 let approach=seg(t,1,3),folding=seg(t,4,8),retreat=seg(t,9,11.7);
 const alpha=folding*Math.PI/2;
 foldL.rotation.z=-alpha;foldR.rotation.z=alpha;
 let rt=demoMode==='human'?0:t;
 pose(robotA,rt,demoMode==='human'?0:seg(t,2.7,3.5)*(1-seg(t,8.6,9.4)));
 pose(robotB,rt,demoMode==='human'?0:seg(t,2.7,3.5)*(1-seg(t,8.6,9.4)));
 if(human){human.R.visible=demoMode==='human';if(human.R.visible)humanPose(t)}
 const p=t<1?0:t<4?1:t<8?2:3;if(step!==p||!$('phase-name').textContent){step=p;updatePhase()}
 $('timeline').value=Math.round(t/DURATION*1000);
 $('progress-fill').style.width=t/DURATION*100+'%';
 $('time').textContent=t.toFixed(1).padStart(4,'0')+' / 12.0 s';dirty=true;sensorDirty=true;
}
// Synthetic capture uses the same scene geometry and trajectory; cameras are nominal,
 // not calibrated hardware. Poses use world metres, Y up, and XYZW quaternions.
function captureCamera(i){
 const c=new T.PerspectiveCamera(CAPTURE_FOV,CAPTURE_W/CAPTURE_H,.05,10);
 const pos=v(...CAPTURE_POS[i]),target=v(...CAPTURE_TARGET);c.position.copy(pos).addScaledVector(target.clone().sub(pos).normalize(),.09);c.lookAt(target);c.updateMatrixWorld(true);return c;
}
const rounded=x=>Math.round(x*1e6)/1e6;
function worldPose(o){return {position_m:o.getWorldPosition(v(0,0,0)).toArray().map(rounded),quaternion_xyzw:o.getWorldQuaternion(new T.Quaternion()).toArray().map(rounded)}}
function sensorCalibration(){const f=CAPTURE_H/(2*Math.tan(CAPTURE_FOV*Math.PI/360));return CAPTURE_POS.map((_,i)=>({id:'rgbd_'+(i+1),width:CAPTURE_W,height:CAPTURE_H,intrinsics:{fx:rounded(f),fy:rounded(f),cx:CAPTURE_W/2,cy:CAPTURE_H/2},camera_to_world:worldPose(captureCamera(i)),convention:'Three.js camera: +X right, +Y up, -Z forward; image pixel origin top-left'}))}
function captureRecord(t){
 scene.updateMatrixWorld(true);
 const r=(obj)=>({joint_rad:obj.q.map(rounded),tool0_world:worldPose(obj.tool0)});
 return {timestamp_ms:Math.round(t*1000),phase:step,robot_a:r(robotA),robot_b:r(robotB),carton_world:worldPose(fold),left_flap_world:worldPose(foldL),right_flap_world:worldPose(foldR),flap_angles_rad:[rounded(foldL.rotation.z),rounded(foldR.rotation.z)]};
}
function initSensor(){
 const rt=new T.WebGLRenderTarget(CAPTURE_W,CAPTURE_H,{type:T.UnsignedByteType,depthBuffer:true});
 const depthMat=new T.ShaderMaterial({toneMapped:false,vertexShader:'varying float viewZ;void main(){vec4 p=modelViewMatrix*vec4(position,1.0);viewZ=-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying float viewZ;void main(){float d=1.0-clamp((viewZ-0.2)/3.8,0.0,1.0);gl_FragColor=vec4(vec3(d),1.0);}'});
 const idMats=INSTANCES.map(i=>new T.MeshBasicMaterial({color:i.color,toneMapped:false,side:T.DoubleSide}));
 sensorState={rt,depthMat,idMats,cameras:CAPTURE_POS.map((_,i)=>captureCamera(i)),pixels:new Uint8Array(CAPTURE_W*CAPTURE_H*4)};
}
function sensorPixels(id,gamma){
 const {rt,pixels}=sensorState,ctx=$(id).getContext('2d');renderer.readRenderTargetPixels(rt,0,0,CAPTURE_W,CAPTURE_H,pixels);
 const data=ctx.createImageData(CAPTURE_W,CAPTURE_H);
 for(let y=0;y<CAPTURE_H;y++)for(let x=0;x<CAPTURE_W;x++){const a=((CAPTURE_H-1-y)*CAPTURE_W+x)*4,b=(y*CAPTURE_W+x)*4;
 for(let k=0;k<3;k++){let z=pixels[a+k]/255;if(gamma)z=z<=.0031308?12.92*z:1.055*Math.pow(z,1/2.4)-.055;data.data[b+k]=Math.round(z*255)}data.data[b+3]=255}
 ctx.putImageData(data,0,0);
}
function drawCapture(now){
 if(useWebGPU||!$('offline-sensor').hidden||!$('capture-panel').open||!sensorDirty||now-sensorLast<220)return;
 sensorDirty=false;sensorLast=now;
 try{
  if(!sensorState)initSensor();
  const {rt,depthMat,cameras}=sensorState,c=cameras[Number($('sensor-select').value)],bg=scene.background,over=scene.overrideMaterial,fog=scene.fog,transparent=[],original=[];
  try{
   if(floorReflection)floorReflection.visible=false;renderer.setRenderTarget(rt);renderer.render(scene,c);sensorPixels('sensor-rgb',true);
   scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material.transparent){transparent.push(o);o.visible=false}});
   scene.background=new T.Color(0);scene.fog=null;scene.overrideMaterial=depthMat;renderer.render(scene,c);sensorPixels('sensor-depth',false);
   scene.overrideMaterial=null;scene.traverseVisible(o=>{if(o.isMesh){original.push([o,o.material]);o.material=sensorState.idMats[instanceOf(o)]}});renderer.render(scene,c);sensorPixels('sensor-seg',true);
  }finally{scene.background=bg;scene.fog=fog;scene.overrideMaterial=over;original.forEach(([o,m])=>o.material=m);transparent.forEach(o=>o.visible=true);if(floorReflection)floorReflection.visible=highQuality;renderer.setRenderTarget(null);}
  const d=demoMode==='human'?humanCapture(cycle):captureRecord(cycle);$('capture-status').textContent='t = '+d.timestamp_ms+' ms · SYNTHETIC';
  $('capture-pose').textContent=demoMode==='human'?'雙手 42 個合成關鍵點 · '+d.hands.left.landmarks[0].position_m.map(x=>x.toFixed(3)).join(', ')+' m':'Robot A  tool0: '+d.robot_a.tool0_world.position_m.map(x=>x.toFixed(3)).join(', ')+' m';
 }catch(err){console.warn('Virtual sensor preview unavailable',err);$('capture-status').textContent='相機預覽不可用；仍可下載合成軌跡';showOfflineSensor();}
}
const phases=['待命與定位','接近與夾持','同步折疊','保壓與回位'];
function updatePhase(){$('phase-name').textContent=phases[step];document.querySelectorAll('[data-step]').forEach(el=>el.classList.toggle('active',Number(el.dataset.step)===step))}
function setPlaying(on){playing=on;if(playing&&cycle>=DURATION-.01){cycle=0;updateMotion(cycle)}
 $('play').textContent=playing?'⏸ 暫停示範':cycle>=DURATION-.01?'▶ 再次示範':cycle>0?'▶ 繼續示範':'▶ 啟動示範';
 $('status-pill').classList.toggle('running',playing);$('status-pill').innerHTML='<i></i>'+(playing?'執行中':cycle>=DURATION-.01?'完成':cycle>0?'暫停':'待命');dirty=true}
async function makeEnvironment(){
 try{
  const r=await fetch('./assets/surfaces/workshop.hdr');if(!r.ok)throw Error('HDRI not loaded');
  const d=new RGBELoader().parse(await r.arrayBuffer());const hdr=new T.DataTexture(d.data,d.width,d.height,T.RGBAFormat,T.HalfFloatType);hdr.colorSpace=T.LinearSRGBColorSpace;hdr.minFilter=hdr.magFilter=T.LinearFilter;hdr.flipY=true;hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true;
  scene.environment=hdr;scene.environmentIntensity=.38;scene.environmentRotation.y=.35;return;
 }catch(e){console.warn('HDRI unavailable; using analytic lighting',e);if(useWebGPU)return;}
 const e=new T.Scene();e.background=new T.Color(0x53626a);
 const panel=(x,y,z,w,h,d,color,intensity,rotation=0)=>{let m=new T.MeshBasicMaterial({color});let o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.y=rotation;m.color.multiplyScalar(intensity);e.add(o)};
 panel(0,4,0,8,.05,6,0xdceeff,2.5);panel(0,1,-5,7,4,.04,0xb9d9df,1.0);panel(-5,2,0,.04,4,7,0xbde6ff,1.8);panel(4,2,3,.05,4,5,0xffd9ad,1.65);
 const pmrem=new T.PMREMGenerator(renderer);const target=pmrem.fromScene(e,.04);scene.environment=target.texture;scene.environmentIntensity=.58;pmrem.dispose();
}
// Optional real-time cinematic pass: view-space depth AO, subtle emissive bloom,
// exposure/tonemapping and vignette. The underlying PBR meshes remain interactive.
let film=null;
function initFilm(){
 if(useWebGPU||!renderer.extensions.has('EXT_color_buffer_float'))return;
 const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 rt.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.NearestFilter;
 const mat=new T.ShaderMaterial({uniforms:{tColor:{value:rt.texture},tDepth:{value:rt.depthTexture},invProjection:{value:camera.projectionMatrixInverse},resolution:{value:new T.Vector2(1,1)},projScale:{value:1}},
 depthTest:false,depthWrite:false,toneMapped:true,
 vertexShader:`varying vec2 uvScreen;
 void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`uniform sampler2D tColor,tDepth;uniform mat4 invProjection;uniform vec2 resolution;uniform float projScale;varying vec2 uvScreen;
 vec3 getView(vec2 uv,float d){vec4 p=invProjection*vec4(uv*2.0-1.,d*2.-1.,1.);return p.xyz/p.w;}
 float occlusion(vec3 center,vec3 n,vec2 uv,vec2 dir,float radius){
   vec2 q=uv+dir*radius/resolution;
   if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))return 0.;
   float d=texture2D(tDepth,q).x;if(d>.99999)return 0.;
   vec3 diff=getView(q,d)-center;float l=length(diff);
   float hemi=max(0.,dot(n,diff/max(l,.0001))-.10);
   return hemi*(1.-smoothstep(.045,.62,l))*smoothstep(.004,.025,l);
 }
 void main(){
   vec2 uv=uvScreen;vec3 c=texture2D(tColor,uv).rgb;float d=texture2D(tDepth,uv).x;float ao=0.;
   if(d<.99999){vec3 p=getView(uv,d);vec3 n=normalize(cross(dFdx(p),dFdy(p)));if(n.z<0.)n=-n;
     float radius=clamp(projScale*.36/max(-p.z,.1),4.,42.);
     float angle=6.2831853*fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.9898,78.233)))*43758.5453);
     for(int i=0;i<8;i++){float a=angle+6.2831853*float(i)/8.;vec2 dir=vec2(cos(a),sin(a));ao+=occlusion(p,n,uv,dir,radius*.48)+occlusion(p,n,uv,dir,radius);}
     ao=min(.36,ao*.105);
   }
   // Very restrained bloom on physical emitters; no broad artificial flare.
   vec3 glow=vec3(0.);
   for(int i=0;i<8;i++){float a=6.2831853*float(i)/8.;vec2 off=vec2(cos(a),sin(a))*5./resolution;vec3 z=texture2D(tColor,uv+off).rgb;glow+=max(z-vec3(1.35),vec3(0.));}
   c=c*(1.-ao)+glow*.010;
   float vig=1.-.12*smoothstep(.38,.80,length((uv-.5)*vec2(1.12,1.)));
   gl_FragColor=vec4(c*vig,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`});
 const fs=new T.Scene();const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;fs.add(quad);film={rt,mat,scene:fs,camera:new T.Camera()};
}
function resizeFilm(){if(!film)return;const sz=renderer.getDrawingBufferSize(new T.Vector2());film.rt.setSize(sz.x,sz.y);film.mat.uniforms.resolution.value.copy(sz);}
function initReflection(){
 if(useWebGPU)return;
 const base=Reflector.ReflectorShader,shader={...base,
  vertexShader:base.vertexShader.replace('varying vec4 vUv;','varying vec4 vUv; varying vec3 vEye; varying vec3 vN;').replace('vUv = textureMatrix','vEye=(modelViewMatrix*vec4(position,1.)).xyz; vN=normalMatrix*vec3(0.,0.,1.); vUv = textureMatrix'),
  fragmentShader:base.fragmentShader.replace('varying vec4 vUv;','varying vec4 vUv; varying vec3 vEye; varying vec3 vN;').replace('vec4 base = texture2DProj( tDiffuse, vUv );','vec2 uv=vUv.xy/vUv.w; vec2 d=vec2(.0035); vec4 base=texture2D(tDiffuse,uv)*.40 + .15*(texture2D(tDiffuse,uv+vec2(d.x,0.))+texture2D(tDiffuse,uv-vec2(d.x,0.))+texture2D(tDiffuse,uv+vec2(0.,d.y))+texture2D(tDiffuse,uv-vec2(0.,d.y)));').replace('vec4( blendOverlay( base.rgb, color ), 1.0 )','vec4(base.rgb, .035 + .18*pow(1.-abs(dot(normalize(-vEye),normalize(vN))),3.))')};
 floorReflection=new Reflector(new T.PlaneGeometry(5.94,5.94),{textureWidth:768,textureHeight:768,clipBias:.003,shader});
 floorReflection.name='Subtle planar floor reflection';floorReflection.rotation.x=-Math.PI/2;floorReflection.position.y=.001;floorReflection.material.transparent=true;floorReflection.material.depthWrite=false;floorReflection.renderOrder=1;root.add(floorReflection);
}
function drawScene(){
 if(floorReflection)floorReflection.visible=highQuality;
 if(!highQuality||!film){renderer.render(scene,camera);return;}
 film.mat.uniforms.projScale.value=film.rt.height*.5*camera.projectionMatrix.elements[5];
 try{renderer.setRenderTarget(film.rt);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(film.scene,film.camera);}catch(e){console.warn('Cinematic rendering disabled:',e);renderer.setRenderTarget(null);film.rt.dispose();film.mat.dispose();film=null;renderer.render(scene,camera);$('render-status').textContent='PBR · 1:1 · WEBGL2';}
}
async function init(){
 renderer=useWebGPU?new T.WebGPURenderer({antialias:true,powerPreference:'high-performance'}):new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});if(useWebGPU)await renderer.init();renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 host.appendChild(renderer.domElement);
 scene=new T.Scene();scene.background=new T.Color(0x16252e);scene.fog=new T.Fog(0x263439,22,38);
 camera=new T.PerspectiveCamera(44,1,.035,65);camera.position.set(4.05,2.53,5.70);
 controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1.48,-.38);controls.enableDamping=true;controls.dampingFactor=.085;controls.minDistance=1.15;controls.maxDistance=13;controls.maxPolarAngle=Math.PI/2-.025;
 controls.addEventListener('change',()=>{dirty=true});controls.update();initFilm();
 await Promise.all([makeEnvironment(),loadURAssets(),loadSurfaceMaps(browserImage),loadOperatorAsset()]);materials();
 const ambient=new T.HemisphereLight(0xc5e2ff,0x626f63,.56);scene.add(ambient);
 const key=new T.DirectionalLight(0xffe9ce,1.55);key.position.set(3.7,6,4.7);key.castShadow=true;key.shadow.mapSize.set(3072,3072);key.shadow.camera.left=-5.2;key.shadow.camera.right=5.2;key.shadow.camera.top=5.2;key.shadow.camera.bottom=-5.2;key.shadow.camera.near=.3;key.shadow.camera.far=20;key.shadow.bias=-.00015;key.shadow.normalBias=.013;key.shadow.radius=3.5;scene.add(key);
 const fill=new T.DirectionalLight(0xaecfff,.48);fill.position.set(-5,3,1);scene.add(fill);
 const back=new T.DirectionalLight(0xe1f0ed,.58);back.position.set(0,4,-4);scene.add(back);
 function spot(c,p,t,power,angle,shadow=false){const o=new T.SpotLight(c,power,9,angle,.60,2);o.position.set(...p);o.target.position.set(...t);if(shadow){o.castShadow=true;o.shadow.mapSize.set(1024,1024);o.shadow.bias=-.00007;o.shadow.normalBias=.018;o.shadow.camera.near=.1;o.shadow.camera.far=8;}scene.add(o,o.target);return o;}
 spot(0xffe4ba,[1.25,3.78,1.55],[.15,1.08,-.18],70,.80,true);
 spot(0xd8f2ff,[-1.25,3.15,-.94],[0,1.14,-.18],45,.95);
 spot(0xb3e1ff,[-4.8,3.6,-.25],[-3,1.0,-.5],90,1.0);
 root=group('RobotGym 6 x 6 metre showcase',scene);
 let stage=mesh('Studio surrounding floor',new T.PlaneGeometry(80,80),std('Surrounding dark floor',0x1f2e35,.02,.87),scene,0,-.263,0,false);stage.rotation.x=-Math.PI/2;
 buildArchitecture();bench();gantry();enclosure();cardboard();detailEnvironment();detailWorkcell();
 robotA=robot('ROBOT A · UR10e',-1.03,-.65,-1);robotB=robot('ROBOT B · UR10e',1.03,-.65,1);buildTrajectory(robotA);buildTrajectory(robotB);makeHuman();
 optimize();initReflection();
 for(const [name,pos] of [['ROBOT A',[-1.03,1.95,-.65]],['ROBOT B',[1.03,1.95,-.65]],['RGB-D × 4',[0,2.73,-.37]],['6D POSE / FIXTURE',[0,1.18,-.18]],['EDGE COMPUTE',[2.34,1.53,-.8]]]){
  const e=document.createElement('div');e.className='hotspot';e.textContent=name;e.hidden=true;$('hotspots').append(e);hotspots.push({e,p:v(...pos)})
 }
 if(useWebGPU)showOfflineSensor();
 $('backend-link').href=useWebGPU?'./':'?renderer=webgpu';$('backend-link').textContent=useWebGPU?'切換 WebGL2':gpuRequested?'WebGPU 未啟用 · WebGL2':'嘗試 WebGPU（實驗）';
 const resizer=()=>{let w=Math.max(viewport.clientWidth,1),h=Math.max(viewport.clientHeight,1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();resizeFilm();dirty=true};new ResizeObserver(resizer).observe(viewport);resizer();
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!ready)return;ready=false;staticPreview('WebGL context lost');});
 updateMotion(0);updatePhase();setPlaying(false);renderer.shadowMap.needsUpdate=true;
 ready=true;$('loading').hidden=true;$('render-status').textContent=useWebGPU?'WEBGPU · 實驗':film?'PBR + SSAO + REFLECTION':'HDRI + PBR · WEBGL2';
 dirty=true;requestAnimationFrame(render);
}
const views={
 hero:{pos:[4.05,2.53,5.70],target:[0,1.48,-.38],fov:44},
 task:{pos:[1.75,2.10,2.95],target:[0,1.45,-.27],fov:44},
 vision:{pos:[.001,6.3,-.17],target:[0,1.03,-.18],fov:40},
 operator:{pos:[.06,1.70,2.12],target:[0,1.44,-.29],fov:58},
 human:{pos:[3.04,2.19,1.50],target:[0,1.19,-.03],fov:47}
};
function setCamera(name){if(!ready)return;const c=views[name];currentCamera=name;ceiling.visible=name!=='vision';renderer.shadowMap.needsUpdate=true;
 controls.enableDamping=false;controls.update();camera.position.set(...c.pos);controls.target.set(...c.target);camera.fov=c.fov;camera.updateProjectionMatrix();controls.update();controls.enableDamping=true;
 document.querySelectorAll('[data-camera]').forEach(b=>{let now=b.dataset.camera===name;b.classList.toggle('active',now);b.setAttribute('aria-pressed',String(now))});dirty=true}
function placeLabels(){for(const {e,p} of hotspots){if(!$('labels').checked){e.hidden=true;continue}let q=p.clone().project(camera);let visible=q.z>=-1&&q.z<=1&&Math.abs(q.x)<.96&&Math.abs(q.y)<.94;e.hidden=!visible;if(visible){e.style.left=(q.x+1)*50+'%';e.style.top=(1-q.y)*50+'%'}}}
function render(now){requestAnimationFrame(render);if(!ready)return;let delta=Math.min(.08,(now-lastTime)/1000||0);lastTime=now;
 if(playing){cycle=Math.min(DURATION,cycle+delta);updateMotion(cycle);renderer.shadowMap.needsUpdate=true;if(cycle>=DURATION)setPlaying(false)}
 controls.update();
 if(dirty){dirty=false;try{drawScene();placeLabels();sensorDirty=true}catch(e){ready=false;staticPreview(e)}}
 if(ready)drawCapture(now);
}
function zoom(f){if(!ready)return;let d=camera.position.clone().sub(controls.target),l=clamp(d.length()*f,controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(d.normalize().multiplyScalar(l));controls.update();dirty=true}
function showOfflineSensor(){
 $('sensor-views').hidden=true;$('offline-sensor').hidden=false;$('sensor-select').disabled=false;updateOfflineSensor();
}
function updateOfflineSensor(){
 if($('offline-sensor').hidden)return;
 $('offline-sensor').src='./data/'+demoMode+'/rgbd_'+(1+Number($('sensor-select').value))+'-preview.jpg';
 $('capture-status').textContent='Blender 離線合成樣本 · t = '+(demoMode==='human'?'6200':'4700')+' ms';
 $('capture-pose').textContent='RGB / 軸向深度 / Instance ID · ZIP 內含原始 PNG 與標定';
}
function switchDemo(mode){
 demoMode=mode;updateOfflineSensor();document.querySelectorAll('[data-demo]').forEach(b=>{const on=b.dataset.demo===mode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
 $('mode-help').textContent=mode==='human'?'獨立人類示範：兩支機械臂固定在待命姿態；非安全驗證。':'示意雙臂運動，非實際機器人控制指令。';
 if(ready){setPlaying(false);cycle=0;updateMotion(0);setCamera(mode==='human'?'human':'hero');renderer.shadowMap.needsUpdate=true}
}
function bind(){
 document.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>switchDemo(b.dataset.demo)));

 $('capture-panel').addEventListener('toggle',()=>{sensorDirty=true});$('sensor-select').addEventListener('change',()=>{sensorDirty=true;updateOfflineSensor()});
 document.querySelectorAll('[data-camera]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.camera==='human'&&demoMode!=='human')switchDemo('human');else setCamera(b.dataset.camera)}));
 $('play').addEventListener('click',()=>{if(ready)setPlaying(!playing)});$('restart').addEventListener('click',()=>{if(ready){setPlaying(false);cycle=0;updateMotion(0);updatePhase();setPlaying(false);renderer.shadowMap.needsUpdate=true}});
 $('timeline').addEventListener('input',e=>{if(!ready)return;setPlaying(false);cycle=Number(e.target.value)/1000*DURATION;updateMotion(cycle);updatePhase();setPlaying(false);renderer.shadowMap.needsUpdate=true});
 $('labels').addEventListener('change',()=>{dirty=true});$('shell').addEventListener('change',()=>{if(!ready)return;architecture.visible=$('shell').checked;renderer.shadowMap.needsUpdate=true;dirty=true});
 $('quality').addEventListener('change',()=>{if(!ready)return;highQuality=$('quality').checked;renderer.setPixelRatio(highQuality?Math.min(devicePixelRatio||1,1.65):.9);resizeFilm();renderer.shadowMap.enabled=highQuality;renderer.shadowMap.needsUpdate=true;dirty=true;$('render-status').textContent=highQuality?(useWebGPU?'WEBGPU · 實驗':film?'PBR + SSAO + REFLECTION':'HDRI + PBR · WEBGL2'):'PERFORMANCE · 1:1'});
 $('zoom-in').addEventListener('click',()=>zoom(.83));$('zoom-out').addEventListener('click',()=>zoom(1.2));$('reset').addEventListener('click',()=>setCamera('hero'));
 $('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(viewport.requestFullscreen)await viewport.requestFullscreen();else viewport.classList.toggle('fake-full')}catch{viewport.classList.toggle('fake-full')}});
}
function staticPreview(error){
 console.warn('Switching to offline-rendered preview:',error);
 const fallback=document.createElement('img');fallback.className='static-preview';fallback.alt='同一工站模型的 Blender 光照渲染預覽';fallback.src='./preview.jpg?v=6';host.replaceChildren(fallback);
 viewport.classList.add('static-mode');
 showOfflineSensor();
 $('loading').hidden=true;$('render-status').textContent='CYCLES · V5 靜態預覽';
 document.querySelector('.controls-hint').textContent='此瀏覽器無法初始化 WebGL 2 · 使用靜態渲染預覽';
 document.querySelector('.topmeta .led').nextElementSibling.textContent='STATIC PREVIEW';
 for(const id of ['play','restart','timeline','labels','shell','quality','zoom-in','zoom-out'])$(id).disabled=true;
 $('mode-help').textContent='即時動畫需啟用 WebGL 2；此處呈現同一模型的離線渲染。';
 function choose(name){if(name==='human'&&demoMode!=='human')switchDemo('human');else if(name!=='human'&&demoMode!=='robot')switchDemo('robot');$('mode-help').textContent=name==='human'?'人類示範的離線姿態；機械臂待命，非安全驗證。':'同一模型的離線渲染，動畫需 GPU 加速。';fallback.src=({hero:'./preview.jpg?v=6',task:'./preview-close.jpg?v=6',operator:'./preview-operator.jpg?v=6',vision:'./preview-top.jpg?v=6',human:'./preview-human.jpg?v=6'})[name];document.querySelectorAll('[data-camera]').forEach(b=>{let on=b.dataset.camera===name;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))})}
 document.querySelectorAll('[data-camera]').forEach(b=>{if(['hero','task','operator','vision','human'].includes(b.dataset.camera))b.addEventListener('click',()=>choose(b.dataset.camera));else b.disabled=true});$('reset').addEventListener('click',()=>choose('hero'));document.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.demo==='human'?'human':'hero')));
}
bind();
init().catch(e=>{console.error(e);if(useWebGPU){location.replace('./?renderer=webgl');return;}staticPreview(e);});
