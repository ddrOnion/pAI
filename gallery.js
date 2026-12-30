import * as T from 'three';

// Coordinates in metres. Keep the portal inside the full-height south wall group.
export function gallery({front,room,box,cyl,mat,texture,screen,readImage}){
 const finish=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
 const bronze=finish(0xb18c61,.74,.31),ink=finish(0x222e33,.43,.36),stone=finish(0xafa99e,.05,.69);
 const oak=mat.walnut.clone(),led=mat.warmLed,steel=mat.alum.clone();
 function part(p,m,x,y,z,w,h,d){
  const o=box(w,h,d,m,x,y,z,p,m!==led,true);o.userData.manufacturingDetail=true;return o;
 }
 function sign(p,x,y,z,w,h,angle,label,sub=''){
  const map=texture(1536,Math.round(1536*h/w),(c,W,H)=>{
   c.fillStyle='#152429';c.fillRect(0,0,W,H);
   c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff1d9';
   c.font='bold '+Math.min(H*(sub?.42:.62),W*1.52/label.length)+'px sans-serif';
   c.fillText(label,W/2,H*(sub?.37:.5),W*.91);
   if(sub){c.fillStyle='#deb885';c.font='bold '+H*.16+'px sans-serif';c.fillText(sub,W/2,H*.79,W*.9)}
  });
  const m=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.68,roughness:.47});
  const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.position.set(x,y,z);o.rotation.y=angle;p.add(o);
 }
 const X=-3.8;
 for(const x of [X-1.42,X+1.42]){
  const wash=new T.PointLight(0xffdcaa,3.8,2.75,2);wash.position.set(x,2.67,8.22);front.add(wash);
 }
 // Recessed illuminated lintel and rain canopy.
 part(front,ink,X,3.52,7.35,10.4,1.24,.18);
 for(let i=0;i<8;i++)part(front,ink,-7.98+i*1.2,3.51,7.46,1.19,1.21,.05);
 part(front,ink,X,2.92,7.88,5.32,.15,1.09);
 part(front,bronze,X,2.906,8.433,5.32,.024,.017);
 for(let i=0;i<16;i++)part(front,oak,X,2.83,7.5+i*.058,5.22,.035,.045);
 part(front,led,X,2.797,8.29,4.96,.02,.029);
 part(front,ink,X,2.544,7.51,3.38,.55,.14);
 sign(front,X,2.54,7.586,3.31,.535,0,'RobotGym','P H Y S I C A L   A I     /     T R A I N I N G   C E N T E R');
 for(const s of [-1,1]){
  const x=X+s*1.59;
  part(front,ink,x,1.42,7.458,1.76,2.84,.034);
  for(let i=0;i<20;i++)part(front,oak,X+s*(.79+i*.085),1.41,7.519,.052,2.8,.085);
  part(front,bronze,X+s*.73,1.138,7.57,.069,2.276,.12);
  part(front,led,X+s*.781,1.138,7.579,.013,2.24,.022);
  // Flush glass leaves open inward along the jambs.
  const leaf=new T.Group();leaf.position.set(X+s*.655,0,7.35);leaf.rotation.y=-s*.075;front.add(leaf);
  box(.018,2.18,.63,mat.glass,0,1.14,-.33,leaf,false,false);
  for(const z of [-.02,-.643])part(leaf,ink,0,1.135,z,.041,2.23,.031);
  for(const y of [.056,2.222])part(leaf,ink,0,y,-.33,.043,.073,.66);
  for(const y of [.83,1.39])part(leaf,steel,0,y,-.53,.16,.02,.024);
  for(const side of [-1,1])cyl(.014,.014,.71,20,bronze,.076*side,1.11,-.53,leaf);
  part(leaf,steel,0,1.47,-.33,.021,.022,.59);
  // Architectural planters with individual lanceolate leaves.
  const px=X+2.03*s;
  cyl(.278,.21,.48,48,stone,px,.24,7.96,front);
  cyl(.253,.253,.018,40,ink,px,.481,7.96,front);
  for(let i=0;i<39;i++){
   const a=i*2.4,r=.04+.27*(i%13)/12,h=.38+.59*(1-r/.36)+.14*Math.sin(i*4);
   const o=new T.Mesh(new T.SphereGeometry(1,10,7),mat.foliage);
   o.scale.set(.039,h/2,.012);o.position.set(px+r*.49*Math.cos(a),.47+h*.46,7.96+r*.49*Math.sin(a));
   o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(r*Math.cos(a),h,r*Math.sin(a)).normalize());
   o.userData.manufacturingDetail=true;o.castShadow=true;front.add(o);
  }
 }
 for(let i=-4;i<=4;i++)for(let j=0;j<4;j++)part(front,stone,X+.62*i,-.091,7.66+.62*j,.617,.18,.617);
 part(front,ink,X,.004,7.96,1.64,.009,.9);
 for(let i=-19;i<=19;i++)part(front,mat.darkMetal,X,.01,7.96+i*.022,1.61,.005,.009);
 part(front,bronze,X,.008,7.35,1.34,.015,.14);
 part(front,ink,-2.77,1.25,7.606,.16,.31,.087);
 part(front,mat.cyanLed,-2.77,1.32,7.652,.095,.009,.008);
 // Visitor wayfinding inside the entrance, facing the aisle.
 part(room,ink,-4.755,1.5,6.61,.075,3,1.06);
 sign(room,-4.712,1.62,6.61,.99,.55,Math.PI/2,'01','SHOWROOM    >');
 part(room,led,-4.708,1.48,6.115,.015,2.93,.019);
 // Bronze shadow gaps, stone counter and low glass exhibit plinths.
 part(room,stone,-6.85,.887,6.703,2.73,.034,.56);
 part(room,ink,-6.85,.61,6.46,2.645,.51,.019);
 for(let i=-1;i<=1;i++)part(room,oak,-6.85+i*.88,.611,6.44,.871,.484,.027);
 part(room,bronze,-6.85,.86,6.425,2.69,.014,.019);
 part(room,bronze,-6.85,1.73,6.995,2.62,1.54,.025);
 sign(room,-6.85,2.65,6.966,2.57,.242,Math.PI,'R O B O T G Y M    /    0 1');
 for(const [x,name] of [[-7.65,'UR10e'],[-6.05,'RGB-D']]){
  part(room,ink,x,.924,6.695,.475,.04,.426);
  part(room,bronze,x,.946,6.695,.47,.005,.421);
  sign(room,x,.79,6.422,.34,.089,Math.PI,name);
  for(const side of [-1,1])part(room,bronze,x+side*.228,1.192,6.49,.006,.49,.006);
  box(.46,.49,.41,mat.glassClear,x,1.194,6.695,room,false,false);
 }
 part(room,steel,-6.05,1.025,6.69,.033,.16,.036);
 part(room,ink,-6.05,1.14,6.69,.342,.096,.082);
 for(const dx of [-.119,0,.119]){
  cyl(.036,.036,.016,32,steel,-6.05+dx,1.14,6.648,room).rotation.x=Math.PI/2;
  cyl(.028,.028,.02,32,mat.cameraLens,-6.05+dx,1.14,6.642,room).rotation.x=Math.PI/2;
 }
 // Use the actual dual-arm render in the digital exhibit, retaining a procedural fallback.
 const path='./data/tour/preview-paired.jpg';
 const image=readImage?readImage(path):new Promise((ok,fail)=>new T.ImageLoader().load(path,ok,undefined,fail));
 return image.then(img=>{
  const map=texture(1600,900,c=>{
   c.fillStyle='#0d2026';c.fillRect(0,0,1600,900);
   c.drawImage(img,(img.width-img.height*1.04)/2,0,img.height*1.04,img.height,664,0,936,900);
   c.fillStyle='#e2bb82';c.font='bold 26px sans-serif';c.fillText('04    /    ROBOTICS',60,110);
   c.fillStyle='#f5f3ea';c.font='bold 86px sans-serif';c.fillText('Dual-arm',55,310);c.fillText('capture',55,410);
   c.fillStyle='#7ddace';c.fillRect(60,490,88,7);
   c.fillStyle='#d0dfdf';c.font='31px sans-serif';c.fillText('RGB-D   /   Hand pose',60,590);c.fillText('Object tracking',60,650);
  });
  screen.map=screen.emissiveMap=map;screen.color.setScalar(.15);screen.metalness=0;screen.envMapIntensity=.05;screen.emissive.set(0xffffff);screen.emissiveIntensity=.86;screen.roughness=.89;screen.needsUpdate=true;
 }).catch(e=>console.warn('Exhibit fallback',e));
}
