// Optional offline pipeline. The browser still runs directly without any build.
// Usage: npm install --no-save @napi-rs/canvas && node tools/export_showcase.mjs /tmp/robotgym-cell
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.dirname(here);
const OUT=path.resolve(process.argv[2]||path.join(repo,'showcase-export'));
fs.mkdirSync(OUT,{recursive:true});
const require=createRequire(import.meta.url),canvasModule=require.resolve('@napi-rs/canvas');
const sceneSource=fs.readFileSync(path.join(repo,'showcase','showcase.js'),'utf8');
const bundle=sceneSource.slice(sceneSource.indexOf('// All dimensions'),sceneSource.lastIndexOf('bind();'));
fs.copyFileSync(path.join(repo,'vendor','three.module.min.js'),path.join(OUT,'three.mjs'));
const header=`import * as T from './three.mjs';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const OUT=${JSON.stringify(OUT)};
const ASSET_DIR=${JSON.stringify(path.join(repo,'showcase','assets','ur10e'))};
const ASSETS=${JSON.stringify(path.join(repo,'showcase','assets'))};
const require=createRequire(import.meta.url);
const {createCanvas,loadImage}=require(${JSON.stringify(canvasModule)});
const widget=()=>({style:{},textContent:'',classList:{toggle(){}}});globalThis.document={createElement:()=>createCanvas(1,1),getElementById:widget,querySelectorAll:()=>[]};
`;
const footer=String.raw`
for(const n of UR_NAMES){const b=fs.readFileSync(ASSET_DIR+'/'+n+'.bin');UR_DATA.set(n,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));}
const hb=fs.readFileSync(ASSETS+'/operator/operator.bin');humanAsset={meta:JSON.parse(fs.readFileSync(ASSETS+'/operator/operator.json','utf8')),bin:hb.buffer.slice(hb.byteOffset,hb.byteOffset+hb.byteLength)};
await loadSurfaceMaps(p=>loadImage(ASSETS+'/'+p));
console.log('Scan maps',scanFloor?.[0].image.width,scanCabinet?.[0].image.width);
scene=new T.Scene();materials();root=group('RobotGym 6 x 6 m',scene);
buildArchitecture();bench();gantry();enclosure();cardboard();detailEnvironment();detailWorkcell();
robotA=robot('ROBOT A',-1.03,-.65,-1);robotB=robot('ROBOT B',1.03,-.65,1);buildTrajectory(robotA);buildTrajectory(robotB);makeHuman();
optimize();const frames=[];
for(let i=0;i<=120;i++){const t=i/10;updateMotion(t);scene.updateMatrixWorld(true);scene.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Nonfinite transform '+o.name+' time '+t);});frames.push(captureRecord(t));}
fs.writeFileSync(OUT+'/capture-sample.json',JSON.stringify({schema:'robotgym.synthetic.v1',notice:'Synthetic illustrative joint trajectory and object poses. Not hardware captures, RGB/depth frames, collision validation, or valid robot-control commands.',coordinate_system:'Three.js Y-up, metres, quaternions XYZW',duration_s:12,sampling_hz:10,phase_names:['Home','Approach','Fold','Hold/retract'],cameras:sensorCalibration(),frames}));
console.log('Capture sample:',frames.length,'synchronized timestamps');
demoMode='human';const humanFrames=[];
for(let i=0;i<=120;i++){let t=i/10;updateMotion(t);scene.updateMatrixWorld(true);const record=humanCapture(t);if(record.hands.left.landmarks.length!==21||record.hands.right.landmarks.length!==21)throw Error('Human sample lacks 21 landmarks per hand');humanFrames.push(record);}
fs.writeFileSync(OUT+'/human-capture-sample.json',JSON.stringify({schema:'robotgym.human.synthetic.v2',notice:'Kinematic synthetic operator landmarks (21 per hand), digit flexion and fingertip gap to idealized flap AABB. Gap is unsigned geometric distance, not contact force; not actual mocap, contact or safety validation; robots stationary at nominal home during demo.',duration_s:12,sampling_hz:10,coordinate_system:'Three.js Y-up, metres, XYZW for object quaternions; left/right operator anatomical naming',cameras:sensorCalibration(),phase_names:['Home','Approach','Fold','Hold/retract'],frames:humanFrames}));
console.log('Human sample:',humanFrames.length,'frames, 42 hand landmarks per frame');
if(process.argv[2]==='data-only')process.exit(0);
demoMode=process.argv[2]==='human'?'human':'robot';updateMotion(demoMode==='human'?6.2:4.7);scene.updateMatrixWorld(true);
fs.writeFileSync(OUT+'/capture-pose.json',JSON.stringify({mode:demoMode,instances:INSTANCES,cameras:sensorCalibration(),frame:demoMode==='human'?humanCapture(6.2):captureRecord(4.7)}));
const gl={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{wrapS:10497,wrapT:10497}],accessors:[],bufferViews:[],buffers:[],extensionsUsed:['KHR_texture_transform','KHR_materials_emissive_strength','KHR_materials_clearcoat']};
let chunks=[],offset=0;
const add=(arr,type,components,target)=>{let p=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),b=gl.bufferViews.length;gl.bufferViews.push({buffer:0,byteOffset:offset,byteLength:p.length,target});chunks.push(p);offset+=p.length;let pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}let obj={bufferView:b,componentType:components,count:arr.length/({SCALAR:1,VEC2:2,VEC3:3}[type]),type};if(type==='VEC3'&&target===34962){let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){let j=i%3;mn[j]=Math.min(mn[j],arr[i]);mx[j]=Math.max(mx[j],arr[i]);}obj.min=mn;obj.max=mx;}gl.accessors.push(obj);return gl.accessors.length-1};
const textures=new Map(),mats=new Map(),geos=new Map(),meshes=new Map();
function texture(t,rough=false){if(!textures.has(t.uuid+(rough?"r":""))){let n=gl.images.length,uri='tex_'+n+'.png';let img=t.image;if(rough){const c=createCanvas(img.width,img.height),ctx=c.getContext('2d');ctx.drawImage(img,0,0);let data=ctx.getImageData(0,0,c.width,c.height);for(let i=2;i<data.data.length;i+=4)data.data[i]=255;ctx.putImageData(data,0,0);img=c;}if(img.width>=2048&&img.height>=2048){uri='tex_'+n+'.jpg';fs.writeFileSync(OUT+'/'+uri,img.toBuffer('image/jpeg',93));}else fs.writeFileSync(OUT+'/'+uri,img.toBuffer('image/png'));gl.images.push({uri});gl.textures.push({source:n,sampler:0});textures.set(t.uuid+(rough?"r":""),n)}let info={index:textures.get(t.uuid+(rough?"r":""))};if(t.repeat.x!==1||t.repeat.y!==1)info.extensions={KHR_texture_transform:{scale:[t.repeat.x,t.repeat.y]}};return info}
function material(m){if(mats.has(m.uuid))return mats.get(m.uuid);const a={name:m.name||'Printed surface',pbrMetallicRoughness:{baseColorFactor:[m.color.r,m.color.g,m.color.b,m.opacity],metallicFactor:m.metalness||0,roughnessFactor:m.roughness??.7}};if(m.map)a.pbrMetallicRoughness.baseColorTexture=texture(m.map);if(m.roughnessMap)a.pbrMetallicRoughness.metallicRoughnessTexture=texture(m.roughnessMap,true);if(m.normalMap)a.normalTexture={...texture(m.normalMap),scale:m.normalScale.x};if(m.transparent){a.alphaMode='BLEND';a.doubleSided=true}if(m.emissive){a.emissiveFactor=[m.emissive.r,m.emissive.g,m.emissive.b];if(m.emissiveMap)a.emissiveTexture=texture(m.emissiveMap);if(m.emissiveIntensity>1)a.extensions={KHR_materials_emissive_strength:{emissiveStrength:m.emissiveIntensity}};else a.emissiveFactor=a.emissiveFactor.map(v=>v*m.emissiveIntensity);}if(m.clearcoat){a.extensions={...a.extensions,KHR_materials_clearcoat:{clearcoatFactor:m.clearcoat,clearcoatRoughnessFactor:m.clearcoatRoughness}}}if(m.isMeshBasicMaterial&&m.map){a.emissiveTexture=texture(m.map);a.emissiveFactor=[.7,.7,.7]}let n=gl.materials.length;gl.materials.push(a);mats.set(m.uuid,n);return n}
scene.traverseVisible(o=>{if(!o.isMesh||o.name==='Contact shadow'||o.material.name==='Inspection glazing')return;let g=o.geometry,m=o.material;if(Array.isArray(m))m=m[0];if(!geos.has(g.uuid)){let attrs={};for(let [name,k] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0']]){let a=g.attributes[name];if(a){let arr=new Float32Array(a.array);if(name==='uv')for(let i=1;i<arr.length;i+=2)arr[i]=1-arr[i];attrs[k]=add(arr,a.itemSize===2?'VEC2':'VEC3',5126,34962);}}let prim={attributes:attrs};if(g.index){let arr=new Uint32Array(g.index.array);let b=add(arr,'SCALAR',5125,34963);prim.indices=b;}geos.set(g.uuid,prim)}let key=g.uuid+m.uuid;if(!meshes.has(key)){meshes.set(key,gl.meshes.length);gl.meshes.push({primitives:[{...geos.get(g.uuid),material:material(m)}]})}gl.scenes[0].nodes.push(gl.nodes.length);let par=o,tag='';while(par){if(par===ceiling){tag='CEILING__';break}par=par.parent;}gl.nodes.push({name:tag+o.name,mesh:meshes.get(key),matrix:o.matrixWorld.toArray(),extras:{instance_id:instanceOf(o),label_surface:!!m.transparent}});});
gl.buffers.push({uri:'cell.bin',byteLength:offset});fs.writeFileSync(OUT+'/cell.bin',Buffer.concat(chunks));fs.writeFileSync(OUT+'/cell.gltf',JSON.stringify(gl));
console.log('geometry',gl.meshes.length,gl.nodes.length,'textures',gl.images.length,'bytes',offset);
`;
fs.writeFileSync(path.join(OUT,'adapter.mjs'),header+bundle+footer);
const result=spawnSync(process.execPath,[path.join(OUT,'adapter.mjs'),process.argv[3]||''],{stdio:'inherit'});
if(result.error)throw result.error;
process.exit(result.status??1);
