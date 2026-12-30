import * as T from 'three';
// Six separate charts per box. Coordinates shared by the glTF exporter and WebGL.
export function prepareAtlas(scene,materials){
 const charts=[],copies=new Map(),size=1536;
 let count=0;
 scene.traverse(o=>{
   if(!o.isMesh||!materials.includes(o.material)||o.geometry.attributes.position.count!==24)return;
   const {width:w,height:h,depth:d}=o.geometry.parameters||{};
   if(!(w*h+w*d+h*d>.38))return;
   const g=o.geometry=o.geometry.clone(),uv=new T.BufferAttribute(new Float32Array(48),2);
   g.setAttribute('uv1',uv);
   if(!copies.has(o.material))copies.set(o.material,o.material.clone());
   o.material=copies.get(o.material);
   o.name='GI_'+String(++count).padStart(3,'0');
   [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]].forEach(([a,b],face)=>{
     charts.push({a,b,face,uv,source:g.attributes.uv});
   });
 });
 let x=0,y=0,row=0;
 for(const c of charts.sort((a,b)=>b.b-a.b)){
   const w=Math.max(3,Math.ceil(c.a*23)),h=Math.max(3,Math.ceil(c.b*23));
   if(x+w+12>size){x=0;y+=row;row=0;}
   if(y+h+12>size)throw Error('GI atlas overflow');
   for(let j=c.face*4;j<c.face*4+4;j++)c.uv.setXY(j,(x+6+c.source.getX(j)*w)/size,1-(y+6+(1-c.source.getY(j))*h)/size);
   row=Math.max(row,h+12);x+=w+12;
 }
 console.info('GI atlas',count,'meshes',charts.length,'faces',y+row,'rows');
 return [...copies.values()];
}
