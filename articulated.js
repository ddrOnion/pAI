import * as T from 'three';
import {equipmentBox} from './realism.js';
import {addTSlotProfile} from './detail-kit.js';
const surface=(color,metalness,roughness,clearcoat=0)=>new T.MeshPhysicalMaterial({color,metalness,roughness,clearcoat,clearcoatRoughness:.23});
const graphite=surface(0x24272b,.56,.31,.32),seal=surface(0x11151a,.09,.65),alloy=surface(0xbac1c6,.83,.29),chrome=surface(0xdfe3e6,.9,.19),shell=surface(0xe3e7e8,.19,.33,.42),glass=surface(0x0b1921,.45,.105,.84),wire=surface(0xb62333,.12,.45),panel=surface(0xa3a7ab,.3,.42),blue=surface(0x177b88,.4,.27);
const light=new T.MeshStandardMaterial({color:0x70f7ef,emissive:0x32cfc8,emissiveIntensity:1.2});
function group(p,x=0,y=0,z=0,name=''){let o=new T.Group();o.position.set(x,y,z);o.name=name;p.add(o);return o}
function mesh(p,g,m,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;o.userData.manufacturingDetail=true;p.add(o);return o}
function box(p,m,x,y,z,w,h,d,r=.003){return mesh(p,equipmentBox(w,h,d,r),m,x,y,z)}
function drum(p,m,x,y,z,r,h,axis='y',n=32){
 const o=mesh(p,new T.CylinderGeometry(r,r,h,n),m,x,y,z);
 if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;return o
}
function ball(p,m,x,y,z,a,b=a,c=a){let o=mesh(p,new T.SphereGeometry(1,28,18),m,x,y,z);o.scale.set(a,b,c);return o}
function hose(p,m,r,...pts){mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),22,r,8),m,0,0,0)}
// Closed loft through elliptical sections. Radii and offsets in metres.
function skin(p,m,x,y,z,sections){
 const verts=[],idx=[],n=40;
 for(const [h,a,b=a,d=0] of sections)for(let j=0;j<n;j++){
  let t=j*2*Math.PI/n;verts.push(a*Math.sin(t),h,d+b*Math.cos(t))
 }
 for(let i=0;i<sections.length-1;i++)for(let j=0;j<n;j++){
  const k=i*n+j,l=i*n+(j+1)%n;idx.push(k,l,k+n,k+n,l,l+n)
 }
 const end=(sections.length-1)*n;
 for(let j=1;j<n-1;j++)idx.push(0,j+1,j,end,end+j,end+j+1);
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();return mesh(p,g,m,x,y,z)
}
function joint(p,s,y,r){
 ball(p,graphite,0,y,0,r,r,r);
 for(const [offset,rad,depth,m] of [[.52,.84,.48,seal],[.78,.77,.085,alloy],[.88,.69,.15,graphite],[.98,.44,.08,chrome],[1.04,.34,.05,seal]])
 drum(p,m,s*offset*r,y,0,r*rad,r*depth,'x');
 for(let i=0;i<8;i++){let a=i*Math.PI/4;drum(p,chrome,s*.97*r,y+r*.56*Math.cos(a),r*.56*Math.sin(a),.0036,.004,'x',6)}
}
function hand(p,s){
 const palm=group(p,0,0,0,'Palm');
 box(palm,graphite,0,-.034,0,.105,.075,.052,.01);
 box(palm,alloy,0,-.034,.028,.082,.05,.009);
 for(let j=0;j<4;j++){
  const x=(j-1.5)*.025, f=group(palm,x,-.069,0);f.rotation.z=(j-1.5)*.054;
  for(let k=0;k<3;k++){
   let y=-k*.029;drum(f,alloy,0,y,0,.0105,.021,'x',16);
   box(f,k===2?seal:graphite,0,y-.015,.003+k*.003,.020,.027,.021,.004);
  }
 }
 const thumb=group(palm,-s*.046,-.018,.007);thumb.rotation.z=-s*.7;
 box(thumb,graphite,0,-.027,0,.026,.058,.031,.005);ball(thumb,seal,0,-.059,.008,.014,.021,.014);
 return palm
}
function arm(p,s,human){
 const a=group(p,0,0,0,'Shoulder'),L=human?.298:.39,F=human?.254:.328;
 joint(a,s,0,.092);
 skin(a,human?shell:graphite,0,0,0,[[-L+.064,.044],[-L+.076,.054],[-.15,.068],[-.104,.071],[-.084,.054]]);
 for(const y of [-.086,-L+.066])drum(a,alloy,0,y,0,.056,.012);
 drum(a,graphite,0,-L+.042,0,.041,.07);
 for(let j=0;j<4;j++)drum(a,alloy,0,-L+.043+j*.005,0,.043,.002);
 const e=group(a,0,-L,0,'Elbow');joint(e,s,0,.061);
 for(const z of [.025,.037])hose(e,z<.03?wire:seal,.004,[0,.047,z],[s*.03,.024,.061],[s*.02,-.045,.053],[0,-.079,.038]);
 skin(e,human?shell:graphite,0,0,0,[[-F+.045,.037],[-F+.055,.046],[-.115,.064],[-.085,.062],[-.073,.055]]);
 drum(e,alloy,0,-.075,0,.058,.026);
 for(let k=0;k<5;k++)drum(e,k%2?graphite:chrome,0,-F+.01+k*.009,0,.045,.009);
 const w=group(e,0,-F,0,'Wrist');joint(w,s,0,.041);
 const palm=hand(w,s);palm.position.y=-.034;
 return t=>{
   let u=Math.sin(t*.82+s*.23);
   a.rotation.z=s*(human?.14:.44+.039*u);a.rotation.x=human?.075:-.14;
   e.rotation.z=-s*(human?.21:1.02+.10*u);e.rotation.x=human?-.36+.13*u:-.32+.04*u;
   w.rotation.z=s*(human?.08:.11);w.rotation.y=s*(.22+u*.10);
   palm.rotation.x=-.23+.08*u;
 }
}
export function pedestal(parent,x,z){
 const base=group(parent,x,.89,z,'Pedestal cell');
 const rail=(a,b)=>addTSlotProfile(base,a,b,.047,alloy,seal);
 box(base,panel,0,-.425,0,1.56,.71,1.54,.012);
 for(const s of [-1,1]){
  box(base,seal,.387*s,-.423,.781,.77,.688,.018);
  box(base,panel,.387*s,-.428,.797,.757,.657,.022,.007);
  box(base,graphite,.387*s,-.126,.812,.69,.021,.013);
  for(const v of [-1,1]){
   let X=.79*s,Z=.79*v;rail([X,-.77,Z],[X,1.287,Z]);
   drum(base,chrome,X,-.8,Z,.028,.09);drum(base,seal,X,-.866,Z,.06,.048);
   for(const y of [-.75,-.033,1.29])box(base,graphite,X,y,Z,.063,.064,.063);
  }
  for(const y of [-.75,-.033,1.29]){
   rail([-.79,y,.79*s],[.79,y,.79*s]);rail([.79*s,y,-.79],[.79*s,y,.79]);
  }
 }
 rail([-.79,1.29,.28],[.79,1.29,.28]);
 for(let s of [-1,1]){
  const c=group(base,s*.35,1.175,.28);drum(c,graphite,0,.057,0,.023,.087);
  c.rotation.x=-.0;const cam=box(c,graphite,0,0,0,.233,.066,.071,.014);cam.rotation.x=.35;
  for(let dx of [-.076,0,.076]){
   drum(c,seal,dx,-.01,.037,.021,.015,'z');drum(c,glass,dx,-.01,.046,.015,.007,'z');
  }
  hose(base,seal,.005,[s*.35,1.2,.26],[s*.5,1.238,.26],[s*.75,1.27,.26]);
 }
 const body=group(base,0,0,-.12,'DYNAMIC__PEDESTAL');
 box(body,graphite,0,.014,0,.36,.028,.29);
 box(body,graphite,0,.47,0,.206,.91,.175,.012);
 for(let dx of [-.082,-.033,.033,.082])box(body,seal,dx,.47,.09,.012,.87,.009);
 for(const y of [.39,.89]){
  box(body,graphite,0,y,.11,.255,.157,.065,.009);
  for(const s of [-1,1])for(const v of [-1,1])drum(body,chrome,s*.101,y+.055*v,.145,.007,.008,'z',6)
 }
 hose(body,seal,.006,[.08,.38,.124],[.12,.19,.11],[.045,.14,.123],[-.01,.34,.1]);
 box(body,alloy,0,.926,0,.57,.145,.167,.016);
 box(body,graphite,0,1.038,0,.185,.139,.151,.012);
 box(body,alloy,0,.914,.15,.142,.093,.025);
 const actions=[];
 for(const s of [-1,1]){
  for(let i=0;i<6;i++)drum(body,i%2?graphite:chrome,s*(.197+i*.018),.925,0,.089,.018,'x');
  actions.push(arm(group(body,s*.33,.925,0),s,false));
  for(const dx of (s<0?[0,.49]:[.49]))drum(base,alloy,s*dx,.046,.43,.033,.092)
 }
 return t=>actions.forEach(f=>f(t))
}
export function humanoid(p,phase){
 const accent=phase?blue:graphite,actions=[];
 for(let s of [-1,1]){
  const leg=group(p,s*.112,0,0);
  box(leg,seal,0,.022,.041,.134,.043,.259,.008);
  skin(leg,shell,0,0,0,[[.041,.066,.126,.041],[.056,.065,.124,.041],[.09,.057,.087,.015],[.11,.045,.053]]);
  joint(leg,s,.121,.057);
  drum(leg,graphite,0,.286,0,.043,.32);
  skin(leg,shell,0,0,0,[[.17,.041,.049],[.19,.05,.056],[.34,.069,.078,-.009],[.384,.067,.073],[.408,.054,.061]]);
  joint(leg,s,.464,.071);
  ball(leg,accent,0,.466,.049,.052,.061,.031);
  drum(leg,seal,0,.658,0,.054,.318);
  skin(leg,shell,0,0,0,[[.522,.055,.063],[.55,.064,.077],[.704,.084,.094],[.774,.079,.086],[.786,.067,.077]]);
  joint(leg,s,.842,.082);
  for(let [y,r] of [[.215,.053],[.36,.068],[.575,.068],[.746,.084]])drum(leg,alloy,s*r,y,0,.008,.009,'x',8);
  hose(leg,seal,.009,[s*.034,.581,-.047],[s*.045,.475,-.084],[s*.023,.347,-.057]);
 }
 skin(p,graphite,0,0,0,[[.793,.117,.085],[.865,.172,.116],[.935,.159,.111],[.958,.12,.087]]);
 for(let j=0;j<5;j++)drum(p,j%2?graphite:seal,0,.96+j*.026,0,.107+j*.003,.024);
 skin(p,shell,0,0,0,[[1.046,.123,.101],[1.073,.147,.116],[1.213,.203,.148],[1.30,.221,.137],[1.349,.189,.119],[1.39,.103,.084]]);
 box(p,graphite,0,1.258,.14,.235,.077,.029,.012);
 box(p,light,0,1.265,.156,.136,.006,.003);
 for(let j=0;j<5;j++)box(p,seal,0,1.098+j*.016,.121+j*.004,.081+j*.014,.006,.009);
 box(p,graphite,0,1.215,-.153,.238,.303,.111,.02);
 for(let s of [-1,1]){
  drum(p,alloy,s*.208,1.312,0,.064,.092,'x');
  actions.push(arm(group(p,s*.267,1.312,0),s,true));
  hose(p,accent,.014,[s*.094,1.09,.094],[s*.16,1.26,.098],[s*.129,1.373,.013],[s*.106,1.307,-.175]);
  for(let j=0;j<4;j++)drum(p,chrome,s*.105,1.238+j*.014,.157,.003,.004,'z',8);
 }
 drum(p,seal,0,1.42,0,.064,.112);drum(p,alloy,0,1.426,0,.066,.02);
 const head=group(p,0,1.46,0,'Sensor head');
 skin(head,shell,0,0,0,[[-.013,.061,.067],[.015,.086,.091],[.079,.107,.115],[.146,.106,.11],[.181,.09,.095],[.198,.066,.074],[.208,.027,.039],[.21,.002,.003]]);
 ball(head,graphite,0,.095,.059,.109,.072,.079);
 ball(head,glass,0,.098,.076,.105,.061,.072);
 for(let s of [-1,1]){
  drum(head,accent,s*.104,.095,0,.049,.018,'x');drum(head,alloy,s*.115,.095,0,.033,.007,'x');
  drum(head,graphite,s*.119,.095,0,.027,.005,'x');
  drum(head,alloy,s*.042,.102,.141,.019,.009,'z');drum(head,glass,s*.042,.102,.148,.015,.006,'z');
  ball(head,light,s*.042,.102,.152,.004)
 }
 return t=>{head.rotation.y=.18*Math.sin(.65*t+phase);head.rotation.x=.048*Math.sin(t+phase);actions.forEach(f=>f(t+phase))}
}
