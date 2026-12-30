// Run after export_tour.mjs. Sample render geometry, never generate hardware commands.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'/tmp/robotgym-tour','adapter');
const T=await import(pathToFileURL(path.join(root,'vendor/three.module.min.js')));
const {buildRobotGymScene}=await import(pathToFileURL(path.join(root,'scene-builder.js')));
const {createCanvas,loadImage}=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.document={createElement:()=>createCanvas(1,1)};
globalThis.fetch=async url=>{const b=fs.readFileSync(url);return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}};
const w=buildRobotGymScene(null,{offline:true,readImage:loadImage});await w.ready;
const arms=w.zoneGroups.get('04').children.filter(o=>o.name==='DYNAMIC__UR10E');
const paired=[],bodies=[];
w.zoneGroups.get('04').traverse(o=>{if(o.name==='Palm')paired.push(o)});
w.zoneGroups.get('09').traverse(o=>{if(o.name==='DYNAMIC__HUMANOID')bodies.push(o)});
let clearance=Infinity;
let min=9,max=-9,contacts=0;
for(let i=0;i<=600;i++){
 w.updateAnimation(i/10);
 for(const palm of paired){
   palm.updateWorldMatrix(true,true);
   clearance=Math.min(clearance,new T.Box3().setFromObject(palm,true).min.y-(.89+.092));
 }
 for(const a of arms){
 a.updateMatrixWorld(true);let b=new T.Box3();
 a.traverse(o=>{if(o.isMesh&&o.parent.children.some(c=>c.material?.name==='EOAT 02'))b.expandByObject(o,true)});
 min=Math.min(min,b.min.y);max=Math.max(max,b.min.y);
 if(b.min.y<=1.038)contacts++;
 }}
console.log({palms:paired.length,humanoids:bodies.length,clearance,arms:arms.length,min,max,contacts});
if(arms.length!==2||paired.length!==2||bodies.length!==2||!Number.isFinite(clearance)||clearance<=0||!Number.isFinite(min)||min===9||contacts>0)throw Error("Tool clearance regression");
