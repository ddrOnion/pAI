// Optional CPU/offline baking from the exact browser scene (no scene reconstruction).
// npm install --no-save @napi-rs/canvas; node tools/export_tour.mjs /tmp/robotgym-tour
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUT=path.resolve(process.argv[2]||'/tmp/robotgym-tour');
fs.mkdirSync(OUT,{recursive:true});
const adapter=path.join(OUT,'adapter');
fs.mkdirSync(adapter,{recursive:true});
fs.writeFileSync(path.join(adapter,'package.json'),'{"type":"module"}');
const files=['gallery.js','articulated.js','indirect-atlas.js','scene-builder.js','realism.js','equipment-detail.js','detail-kit.js','ur10e-loader.js','data/layout-80ping.js','vendor/Reflector.js','vendor/RoundedBoxGeometry.js','vendor/RGBELoader.js','vendor/three.module.min.js'];
for(const rel of files){
 let dest=path.join(adapter,rel);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 const three=pathToFileURL(path.join(adapter,'vendor/three.module.min.js')).href;
 fs.writeFileSync(dest,fs.readFileSync(path.join(repo,rel),'utf8').replace(/from ['"]three['"]/g, "from '"+three+"'"));
}
const require=createRequire(import.meta.url);
const {createCanvas,loadImage}=require('@napi-rs/canvas');
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null};
globalThis.fetch=async url=>{
 const b=fs.readFileSync(path.resolve(repo,url));
 return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
};
const {buildRobotGymScene}=await import(pathToFileURL(path.join(adapter,'scene-builder.js')).href);
const {ZONES,PRESET_VIEWS}=await import(pathToFileURL(path.join(adapter,'data/layout-80ping.js')).href);
const world=buildRobotGymScene(null,{offline:true,readImage:p=>loadImage(path.resolve(repo,p))});
const result=await world.ready;console.log('Robot instances',result[1]);
world.setCutawayMode(false);world.ceilingGroup.visible=true;world.updateAnimation(2.0);
const scene=world.scene;scene.updateMatrixWorld(true);
scene.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Nonfinite transform '+o.name);});
fs.writeFileSync(OUT+'/views.json',JSON.stringify([...Object.entries(PRESET_VIEWS).map(([id,v])=>({id,...v})),...ZONES.map(z=>({id:z.id,...z.camera,name:z.title}))]));
const gl={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{wrapS:10497,wrapT:10497}],accessors:[],bufferViews:[],buffers:[],extensionsUsed:['KHR_texture_transform','KHR_materials_emissive_strength','KHR_materials_clearcoat']};
let chunks=[],offset=0;
const add=(arr,type,components,target)=>{let p=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),b=gl.bufferViews.length;gl.bufferViews.push({buffer:0,byteOffset:offset,byteLength:p.length,target});chunks.push(p);offset+=p.length;let pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}let obj={bufferView:b,componentType:components,count:arr.length/({SCALAR:1,VEC2:2,VEC3:3}[type]),type};if(type==='VEC3'&&target===34962){let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){let j=i%3;mn[j]=Math.min(mn[j],arr[i]);mx[j]=Math.max(mx[j],arr[i]);}obj.min=mn;obj.max=mx;}gl.accessors.push(obj);return gl.accessors.length-1};
const textures=new Map(),mats=new Map(),geos=new Map(),meshes=new Map();
function texture(t,rough=false){if(!textures.has(t.uuid+(rough?"r":""))){let n=gl.images.length,uri='tex_'+n+'.png';let img=t.image;if(rough){const c=createCanvas(img.width,img.height),ctx=c.getContext('2d');ctx.drawImage(img,0,0);let data=ctx.getImageData(0,0,c.width,c.height);for(let i=2;i<data.data.length;i+=4)data.data[i]=255;ctx.putImageData(data,0,0);img=c;}if(img.width>=2048&&img.height>=2048&&t.colorSpace==='srgb'&&!rough){uri='tex_'+n+'.jpg';fs.writeFileSync(OUT+'/'+uri,img.toBuffer('image/jpeg',93));}else fs.writeFileSync(OUT+'/'+uri,img.toBuffer('image/png'));gl.images.push({uri});gl.textures.push({source:n,sampler:0});textures.set(t.uuid+(rough?"r":""),n)}let info={index:textures.get(t.uuid+(rough?"r":""))};if(t.repeat.x!==1||t.repeat.y!==1)info.extensions={KHR_texture_transform:{scale:[t.repeat.x,t.repeat.y]}};return info}
function material(m){if(mats.has(m.uuid))return mats.get(m.uuid);const a={name:m.name||'Printed surface',pbrMetallicRoughness:{baseColorFactor:[m.color.r,m.color.g,m.color.b,m.opacity],metallicFactor:m.metalness||0,roughnessFactor:m.roughness??.7}};if(m.map)a.pbrMetallicRoughness.baseColorTexture=texture(m.map);if(m.roughnessMap)a.pbrMetallicRoughness.metallicRoughnessTexture=texture(m.roughnessMap,true);if(m.normalMap)a.normalTexture={...texture(m.normalMap),scale:m.normalScale.x};if(m.transparent){a.alphaMode='BLEND';a.doubleSided=true}if(m.emissive){a.emissiveFactor=[m.emissive.r,m.emissive.g,m.emissive.b];if(m.emissiveMap)a.emissiveTexture=texture(m.emissiveMap);if(m.emissiveIntensity>1)a.extensions={KHR_materials_emissive_strength:{emissiveStrength:m.emissiveIntensity}};else a.emissiveFactor=a.emissiveFactor.map(v=>v*m.emissiveIntensity);}if(m.clearcoat){a.extensions={...a.extensions,KHR_materials_clearcoat:{clearcoatFactor:m.clearcoat,clearcoatRoughnessFactor:m.clearcoatRoughness}}}if(m.isMeshBasicMaterial&&m.map&&!m.transparent){a.emissiveTexture=texture(m.map);a.emissiveFactor=[.22,.22,.22]} if(m.isMeshBasicMaterial&&!m.map&&!m.transparent){a.emissiveFactor=[m.color.r*.4,m.color.g*.4,m.color.b*.4]}let n=gl.materials.length;gl.materials.push(a);mats.set(m.uuid,n);return n}
scene.traverseVisible(o=>{if(!o.isMesh||o.name==='Contact shadow'||o.material.name==='Inspection glazing'||o.material.isShaderMaterial)return;let g=o.geometry,m=o.material;if(Array.isArray(m))m=m[0];if(!geos.has(g.uuid)){let attrs={};for(let [name,k] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0'],['uv1','TEXCOORD_1']]){let a=g.attributes[name];if(a){let arr=new Float32Array(a.array);if(name.startsWith('uv'))for(let i=1;i<arr.length;i+=2)arr[i]=1-arr[i];attrs[k]=add(arr,a.itemSize===2?'VEC2':'VEC3',5126,34962);}}let prim={attributes:attrs};if(g.index){let arr=new Uint32Array(g.index.array);let b=add(arr,'SCALAR',5125,34963);prim.indices=b;}geos.set(g.uuid,prim)}let key=g.uuid+m.uuid;if(!meshes.has(key)){meshes.set(key,gl.meshes.length);gl.meshes.push({primitives:[{...geos.get(g.uuid),material:material(m)}]})}gl.scenes[0].nodes.push(gl.nodes.length);let par=o,tag='';while(par){if(par.name.startsWith('DYNAMIC__')){tag='DYNAMIC__';break}if(['CEILING','FULL_SOUTH_WALL','HIGH_WINDOW_TOP'].includes(par.name)){tag=par.name+'__';break}par=par.parent;}gl.nodes.push({name:tag+(o.name||'Mesh'),mesh:meshes.get(key),matrix:o.matrixWorld.toArray(),extras:{label_surface:!!m.transparent}});});
gl.buffers.push({uri:'tour.bin',byteLength:offset});fs.writeFileSync(OUT+'/tour.bin',Buffer.concat(chunks));fs.writeFileSync(OUT+'/tour.gltf',JSON.stringify(gl));
console.log('geometry',gl.meshes.length,gl.nodes.length,'textures',gl.images.length,'bytes',offset);
