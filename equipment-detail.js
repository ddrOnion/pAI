// Original parametric manufacturing details, dimensions in metres. Shared geometry/materials.
import * as T from 'three';
import {equipmentBox} from './realism.js';
const geom=new Map(), mats=new Map();
function material(k,color,metal=.1,rough=.55,extra={}){
 if(!mats.has(k))mats.set(k,new T.MeshPhysicalMaterial({name:k,color,metalness:metal,roughness:rough,...extra}));
 return mats.get(k);
}
const rubber=()=>material('Moulded elastomer','#22282d',.0,.91);
const steel=()=>material('Satin fastener steel','#b4bbc0',.85,.29);
const black=()=>material('Anodised alloy','#20282e',.65,.39);
const zinc=()=>material('Galvanised chassis','#788795',.7,.42);
const nylon=()=>material('Glass-filled polymer','#353d40',.04,.68);
const poly=()=>material('Off-white powdercoat','#d9dfe0',.08,.44,{clearcoat:.23,clearcoatRoughness:.44});
const amber=()=>material('Safety marking orange','#de941d',.06,.55);
const glass=()=>material('Dark coated optical glass','#0a2029',.48,.12,{clearcoat:.8,clearcoatRoughness:.08});
function mesh(g,m,p,x=0,y=0,z=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;o.userData.manufacturingDetail=true;p.add(o);return o;
}
function block(p,m,w,h,d,x,y,z,r=.003){return mesh(equipmentBox(w,h,d,r),m,p,x,y,z);}
function cyl(p,m,r1,r2,h,x,y,z,n=16,axis='y'){
 const k=[r1,r2,h,n].join('/');
 if(!geom.has(k))geom.set(k,new T.CylinderGeometry(r1,r2,h,n));
 const o=mesh(geom.get(k),m,p,x,y,z);if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;return o;
}
function ring(p,m,r,t,x,y,z,axis='y',n=24){
 const k='r/'+[r,t,n].join('/');
 if(!geom.has(k))geom.set(k,new T.TorusGeometry(r,t,6,n));
 const o=mesh(geom.get(k),m,p,x,y,z);if(axis==='y')o.rotation.x=Math.PI/2;if(axis==='x')o.rotation.y=Math.PI/2;return o;
}
function cable(p,points,r=.006,m=rubber()){
 const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
 return mesh(new T.TubeGeometry(curve,20,r,7,false),m,p);
}
function bolt(p,x,y,z,axis='z',r=.006){
 cyl(p,steel(),r,r,r*.7,x,y,z,6,axis);
 // a recessed hex socket suggested by a dark central cap; not another coplanar plane
 const s=r*.44,h=r*.12;
 cyl(p,black(),s,s,h,x+(axis==='x'?r*.4:0),y+(axis==='y'?r*.4:0),z+(axis==='z'?r*.4:0),6,axis);
}
function label(p,name,x,y,z,w=.12,h=.035,rot=0){
 const k='label/'+name;
 if(!mats.has(k)){
  const c=document.createElement('canvas');c.width=512;c.height=128;const cx=c.getContext('2d');
  cx.fillStyle='#dce2e3';cx.fillRect(0,0,512,128);cx.fillStyle='#16242b';cx.fillRect(7,7,498,114);
  cx.font='bold 36px sans-serif';cx.fillStyle='#f1f5f3';cx.fillText(name,20,47);
  cx.font='21px monospace';cx.fillStyle='#93c3c7';cx.fillText('RG / LAB EQUIPMENT',20,81);
  for(let i=0;i<26;i++){cx.fillStyle=i%3!==0?'#c7d3d7':'#253c44';cx.fillRect(20+i*10,92,(i%3+1)*2,19);}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  mats.set(k,new T.MeshStandardMaterial({name,map:t,roughness:.76,metalness:.0}));
 }
 const o=mesh(new T.PlaneGeometry(w,h),mats.get(k),p,x,y,z);o.rotation.y=rot;o.castShadow=false;return o;
}
// Fits the existing UR10e tool flange; local longitudinal direction is +X.
export function installToolHead(flange){
 cyl(flange,steel(),.040,.040,.019,.006,0,0,28,'x');
 cyl(flange,black(),.033,.033,.008,.019,0,0,24,'x');
 block(flange,black(),.095,.079,.083,.069,0,0,.009);
 block(flange,zinc(),.065,.055,.09,.069,0,.002,.004);
 for(let s of [-1,1]){
  const y=s*.042;
  block(flange,steel(),.072,.014,.034,.128,y,0,.002);
  block(flange,nylon(),.039,.021,.032,.159,y-s*.006,0,.002);
  for(let i=0;i<5;i++)block(flange,rubber(),.004,.005,.027,.143+i*.006,y-s*.016,0,.001);
  for(let z of [-.028,.028])bolt(flange,.056,y*1.07,z,'y',.004);
 }
 block(flange,nylon(),.045,.052,.073,.046,0,.057,.005);
 for(const y of [-.015,.015]){
  cyl(flange,steel(),.009,.009,.005,.050,y,.096,18,'z');
  cyl(flange,glass(),.006,.006,.007,.050,y,.100,20,'z');
 }
 cable(flange,[[.046,-.023,.041],[.005,-.047,.067],[-.024,-.028,.047]],.005);
 label(flange,'EOAT 02',.069,0,.050,.06,.018);
}
// Casework and actual panel connectors; the outer enclosure stays at existing dimensions.
export function controllerFace(parent,cx,cy,z,width=.55,height=.42,id='EDGE I/O'){
 const p=new T.Group();p.position.set(cx,cy,z);parent.add(p);
 block(p,black(),width-.022,height-.022,.018,0,0,0,.005);
 for(let i=0;i<16;i++)block(p,nylon(),width*.34,.004,.004,-width*.24,-height*.31+i*.016,.012,.0005);
 for(let y of [-height*.4,height*.4])for(let x of [-width*.43,width*.43])bolt(p,x,y,.013,'z',.005);
 for(let i=0;i<4;i++){
  const x=width*(.04+i*.084);block(p,steel(),.03,.022,.009,x,-height*.22,.015,.001);
  block(p,rubber(),.021,.013,.006,x,-height*.22,.021,.001);
 }
 for(let i=0;i<3;i++){
  const x=width*(.10+i*.107);cyl(p,zinc(),.016,.016,.01,x,.012,.016,16,'z');cyl(p,rubber(),.011,.011,.013,x,.012,.022,16,'z');
  for(let az of [0,2.094,4.188])cyl(p,steel(),.0016,.0016,.003,x+.005*Math.cos(az),.012+.005*Math.sin(az),.03,8,'z');
 }
 block(p,material('Power status green','#61dc93',.05,.38,{emissive:'#2ec477',emissiveIntensity:1.2}),.016,.006,.005,width*.37,height*.3,.02,.001);
 label(p,id,width*.22,height*.30,.012,width*.32,.035);
 return p;
}
export function rackFrontDetails(parent,rx,index){
 const p=new T.Group();p.position.set(rx,1.22,-5.918);parent.add(p);
 // 42U cabinet: discrete rails and 2U/4U faceplates in front of retained backplane.
 for(let side of [-1,1]){
  block(p,black(),.045,2.05,.023,side*.365,0,0,.002);
  for(let i=0;i<26;i++)bolt(p,side*.365,-.985+i*.076,.018,'z',.004);
 }
 for(let u=0;u<12;u++){
  let y=-.91+u*.158;
  block(p,u%3===0?zinc():black(),.675,.146,.018,0,y,.006,.002);
  for(let i=0;i<4;i++){
   let xx=-.24+i*.115;
   block(p,nylon(),.100,.082,.009,xx,y+.005,.020,.002);
   for(let k=0;k<5;k++)block(p,rubber(),.073,.003,.005,xx,y-.025+k*.012,.027,.0006);
   block(p,steel(),.011,.05,.012,xx+.044,y,.03,.001);
  }
  block(p,steel(),.052,.035,.01,.278,y,.020,.002);
  block(p,rubber(),.038,.022,.005,.278,y,.026,.001);
  block(p,material('Rack link activity','#98e0b7',0,.5,{emissive:'#2ace7a',emissiveIntensity:.8}),.008,.005,.005,.302,y+.037,.03,.001);
 }
 label(p,'NODE '+String(index+1).padStart(2,'0'),0,1.015,.027,.32,.057);
 return p;
}
export function workcellDetails(parent,cx,cz,tableH,dual){
 const n=dual?'DUAL CONTROL':'SINGLE CTRL';
 controllerFace(parent,cx-.35,.36,cz+.300,.55,.42,n);
 controllerFace(parent,cx+.35,.36,cz+.300,.55,.42,'POWER / SYNC');
 // Local loom, connectors and intermediate cable anchors on the table rear.
 const p=new T.Group();p.position.set(cx,tableH,cz);parent.add(p);
 for(let side of [-1,1]){
  block(p,black(),.065,.035,.40,side*.72,.048,-.43,.004);
  for(let b=0;b<4;b++)block(p,steel(),.018,.043,.020,side*.72,.050,-.60+b*.1,.002);
  cable(p,[[side*.72,.07,-.65],[side*.60,.10,-.50],[side*.51,.11,-.35]],.007);
  cable(p,[[side*.79,-.40,-.71],[side*.78,-.04,-.73],[side*.72,.08,-.66]],.009);
 }
 // Fixture locator stops, fasteners, and orientation mark outside robot workpieces.
 for(let x of [-.27,.27])for(let z of [-.16,.16]){
  block(p,zinc(),.055,.023,.048,x,.044,z,.003);
  bolt(p,x,.060,z,'y',.005);
 }
 for(let x=-.6;x<=.6;x+=.15)block(p,black(),.003,.002,.023,x,.031,.79,.0004);
 label(p,'SYNC I/O',.50,-.005,.86,.20,.038);
}
export function benchmarkDetails(parent,cx,cz,W,D){
 // Thin custom door handles, hinges and mechanical latches.
 const z=cz+D/2+.026;
 for(const side of [-1,1]){
  const x=cx+side*.42;
  block(parent,black(),.047,.18,.035,x,1.05,z,.007);
  block(parent,steel(),.025,.135,.045,x,1.05,z+.038,.004);
  for(const y of [.44,1.75]){
   block(parent,black(),.080,.065,.030,x-side*.032,y,z,.004);
   bolt(parent,x-side*.048,y,z+.018,'z',.006);bolt(parent,x-side*.012,y,z+.018,'z',.006);
  }
 }
 const cc=cx+W/2-.36, front=cz+D/2-.30+.22;
 controllerFace(parent,cc,.46,front+.007,.52,.52,'CELL CONTROL');
 label(parent,'INTERLOCK',cx-.43,1.38,z+.019,.16,.052);
 for(const x of [cx-W/2,cx+W/2])for(const zz of [cz-D/2,cz+D/2]){
  block(parent,zinc(),.15,.013,.15,x,.011,zz,.003);
  for(let dx of [-.052,.052])for(let dz of [-.052,.052])bolt(parent,x+dx,.023,zz+dz,'y',.009);
 }
}
export function amrDetails(amr,id){
 // Chassis panels, recessed sensor gaskets, tread rings, tie-down lugs and serial plaque.
 for(let side of [-1,1]){
  const z=side*.309;
  block(amr,black(),.43,.104,.012,0,.151,z,.003);
  for(let x of [-.18,.18])for(let y of [.116,.183]){
   const b=bolt(amr,x,y,z+side*.009,'z',.006);
  }
  block(amr,zinc(),.20,.043,.016,0,.170,z+side*.011,.003);
  for(let j=0;j<8;j++)block(amr,rubber(),.015,.024,.005,-.07+j*.02,.17,z+side*.022,.001);
  for(let x of [-.24,.24]){
   ring(amr,rubber(),.065,.009,x,.075,z+side*.019,'z');
   cyl(amr,zinc(),.038,.038,.006,x,.075,z+side*.042,20,'z');
   for(let i=0;i<5;i++){let a=i*Math.PI*2/5;bolt(amr,x+.022*Math.cos(a),.075+.022*Math.sin(a),z+side*.046,'z',.004);}
  }
  label(amr,'AMR '+id,0,.232,z+side*.009,.17,.042,side===1?0:Math.PI);
  for(let x of [-.21,.21]){block(amr,steel(),.048,.016,.026,x,.278,side*.22,.004);}
 }
 for(let x of [-.39,.39]){
  block(amr,rubber(),.028,.08,.13,x,.123,.0,.005);
  for(const z of [-.19,.19]){block(amr,black(),.018,.068,.09,x,.16,z,.004);block(amr,glass(),.009,.043,.06,x+Math.sign(x)*.012,.16,z,.003);}
 }
 // Ribbed container sidewalls, under the lid, rather than a toy-like solid cuboid.
 for(let side of [-1,1])for(let i=0;i<5;i++){
  block(amr,material('Cargo tote reinforcing ribs','#214b8b',.02,.64),.021,.18,.012,-.21+i*.105,.39,side*.215,.002);
 }
}
export function humanoidDetails(h,armL,armR){
 // Concept robot, not a commercial manufacturer's replica. Shell seams, actuators and optical array.
 for(let x of [-.115,.115]){
  block(h,poly(),.092,.31,.065,x,.25,.035,.018);
  block(h,black(),.070,.26,.025,x,.66,-.047,.008);
  const a=x<0?-1:1;
  cyl(h,zinc(),.043,.043,.014,x+a*.057,.45,0,24,'x');
  bolt(h,x+a*.066,.45,0,'x',.012);
  cyl(h,black(),.035,.035,.062,x,.082,.0,20,'x');
  block(h,rubber(),.12,.022,.245,x,.014,.041,.006);
  for(let z of [-.045,.005,.055,.105])block(h,nylon(),.112,.004,.023,x,.0025,z,.001);
  for(let y of [.17,.32,.57,.73])bolt(h,x+.025,y,.071,'z',.0045);
  cable(h,[[x+a*.045,.82,-.045],[x+a*.065,.64,-.062],[x+a*.06,.48,-.046]],.006);
 }
 block(h,black(),.19,.07,.024,0,1.10,.132,.008);
 for(let i=0;i<5;i++)block(h,nylon(),.118,.004,.005,0,1.083+i*.012,.148,.0007);
 for(let y of [1.08,1.23,1.33]){bolt(h,-.12,y,-.247,'z',.005);bolt(h,.12,y,-.247,'z',.005);}
 label(h,'RG-H01',0,1.20,.149,.10,.027);
 block(h,black(),.145,.075,.034,0,1.593,.101,.013);
 for(let x of [-.039,.039]){
  cyl(h,zinc(),.023,.023,.009,x,1.605,.122,24,'z');
  cyl(h,glass(),.017,.017,.007,x,1.605,.130,24,'z');
 }
 cyl(h,glass(),.010,.010,.006,0,1.579,.124,16,'z');
 for(const [a,sign] of [[armL,-1],[armR,1]]){
  block(a,poly(),.071,.19,.050,0,-.151,.035,.010);
  block(a,black(),.054,.17,.035,0,-.427,-.036,.009);
  cyl(a,steel(),.027,.027,.016,sign*.047,-.29,0,20,'x');
  for(let y of [-.08,-.21,-.39,-.49])bolt(a,sign*.020,y,.062,'z',.004);
  cable(a,[[sign*.035,-.16,-.028],[sign*.054,-.27,-.041],[sign*.031,-.40,-.035]],.0045);
  for(let i=0;i<4;i++)block(a,rubber(),.010,.018,.008,-.023+i*.015,-.654,.022,.001);
 }
}
// Merge only static details sharing a material under the same parent. Dynamic
// UR wrists, AMR bodies and humanoid arms keep their existing animation hierarchy.
export function batchDetails(scene){
 let before=0,after=0;const parents=[];scene.traverse(o=>{if(o.children.length)parents.push(o);});
 for(const p of parents){
  const groups=new Map();
  for(const o of p.children){if(!o.isMesh||!o.userData.manufacturingDetail)continue;before++;const k=o.material.uuid+'/'+o.castShadow;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o);}
  for(const list of groups.values()){
   if(list.length<3){after+=list.length;continue;}
   let n=0,ix=0;for(const o of list){n+=o.geometry.attributes.position.count;ix+=o.geometry.index?.count||o.geometry.attributes.position.count;}
   const pos=new Float32Array(n*3),norm=new Float32Array(n*3),uv=new Float32Array(n*2),idx=new Uint32Array(ix);
   let base=0,offset=0;
   for(const o of list){
    o.updateMatrix();const g=o.geometry,normalMatrix=new T.Matrix3().getNormalMatrix(o.matrix);
    const a=g.attributes, v=new T.Vector3();
    for(let j=0;j<a.position.count;j++){
     v.fromBufferAttribute(a.position,j).applyMatrix4(o.matrix).toArray(pos,(base+j)*3);
     v.fromBufferAttribute(a.normal,j).applyNormalMatrix(normalMatrix).toArray(norm,(base+j)*3);
     if(a.uv){uv[(base+j)*2]=a.uv.getX(j);uv[(base+j)*2+1]=a.uv.getY(j);}
    }
    for(let j=0;j<(g.index?.count||a.position.count);j++)idx[offset++]=base+(g.index?g.index.getX(j):j);
    base+=a.position.count;
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();
   const o=new T.Mesh(g,list[0].material);o.name='Manufacturing details '+list[0].material.name;o.castShadow=list[0].castShadow;o.receiveShadow=true;
   p.remove(...list);p.add(o);after++;
  }
 }
 return {before,after};
}
