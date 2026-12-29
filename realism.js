// RobotGym architectural realism pass; local assets, no runtime CDN.
import * as T from 'three';
import {Reflector} from './vendor/Reflector.js';
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js';

const shapes = new Map();
export function equipmentBox(w,h,d,bevel=0){
  const r=Math.min(bevel,Math.min(w,h,d)*.20), key=[w,h,d,r].map(n=>n.toFixed(5)).join('/');
  if(!shapes.has(key))shapes.set(key,r>=.001?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d));
  return shapes.get(key);
}
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function readBrowserImage(path){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('Cannot load '+path));im.src=path;});}
function texture(c,color=true,repeat=[1,1],aniso=8){const t=new T.CanvasTexture(c);t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=aniso;return t;}
export async function photographicSurfaces(mat,floor,read=readBrowserImage,aniso=8){
 const base='./showcase/assets/surfaces/';
 // Entire original 4K scan is reconstructed at 2K, not one quarter repeated.
 const maps=await Promise.all(['color','normal','rough'].map(async k=>{
  const c=canvas(2048),ctx=c.getContext('2d');
  await Promise.all([0,1].flatMap(r=>[0,1].map(async col=>{const im=await read(base+'floor-'+k+'-'+r+col+'.webp');ctx.drawImage(im,col*1024,r*1024,1024,1024)})));
  return texture(c,k==='color',[4.5,3.675],aniso);
 }));
 floor.color.set('#ffffff');floor.map=maps[0];floor.normalMap=maps[1];floor.normalScale.set(.43,.43);floor.roughnessMap=maps[2];floor.roughness=.95;floor.needsUpdate=true;
 const metal=await Promise.all(['color','normal','rough'].map(async k=>{
   const im=await read(base+'cabinet-'+k+'.webp'),c=canvas(1024);c.getContext('2d').drawImage(im,0,0,1024,1024);return texture(c,k==='color',[1.5,1.5],aniso);
 }));
 mat.darkMetal.map=metal[0];mat.darkMetal.color.set('#63727a');mat.darkMetal.normalMap=metal[1];mat.darkMetal.normalScale.set(.33,.33);mat.darkMetal.roughnessMap=metal[2];mat.darkMetal.roughness=.96;mat.darkMetal.needsUpdate=true;
}
export function subtleFloorReflection(w,d){
 const src=Reflector.ReflectorShader;
 const shader={...src,
 vertexShader:src.vertexShader.replace('varying vec4 vUv;','varying vec4 vUv; varying vec3 vEye; varying vec3 vNormal;').replace('vUv = textureMatrix','vEye=(modelViewMatrix*vec4(position,1.)).xyz; vNormal=normalMatrix*vec3(0.,0.,1.); vUv = textureMatrix'),
 fragmentShader:src.fragmentShader.replace('varying vec4 vUv;','varying vec4 vUv; varying vec3 vEye; varying vec3 vNormal;')
 .replace('vec4 base = texture2DProj( tDiffuse, vUv );',`vec2 uv=vUv.xy/vUv.w; vec2 d=vec2(.0045); vec3 base=texture2D(tDiffuse,uv).rgb*.32;
 base+=.11*(texture2D(tDiffuse,uv+vec2(d.x,0.)).rgb+texture2D(tDiffuse,uv-vec2(d.x,0.)).rgb+texture2D(tDiffuse,uv+vec2(0.,d.y)).rgb+texture2D(tDiffuse,uv-vec2(0.,d.y)).rgb);
 base+=.06*(texture2D(tDiffuse,uv+d).rgb+texture2D(tDiffuse,uv-d).rgb+texture2D(tDiffuse,uv+vec2(d.x,-d.y)).rgb+texture2D(tDiffuse,uv+vec2(-d.x,d.y)).rgb);`)
 .replace('vec4( blendOverlay( base.rgb, color ), 1.0 )','vec4(base, .018+.15*pow(1.-abs(dot(normalize(-vEye),normalize(vNormal))),3.))')};
 const m=new Reflector(new T.PlaneGeometry(w,d),{textureWidth:768,textureHeight:768,multisample:0,clipBias:.003,shader});
 m.name='Soft Fresnel floor reflection';m.rotation.x=-Math.PI/2;m.position.y=.003;m.material.transparent=true;m.material.depthWrite=false;m.renderOrder=1;return m;
}
// Deterministic surface microstructure: original, not image-sourced.
export function microMaterials(){
 let seed=6431;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 const n=512,al=canvas(n),nr=canvas(n),rr=canvas(n),ac=al.getContext('2d'),nc=nr.getContext('2d'),rc=rr.getContext('2d');
 let a=ac.createImageData(n,n),b=nc.createImageData(n,n),c=rc.createImageData(n,n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const p=(y*n+x)*4,noise=(rand()-.5),sx=Math.sin(x*Math.PI/2),sy=Math.sin(y*Math.PI/2),v=169+18*sx*sy+13*noise;
  a.data.set([v,v,v,255],p);b.data.set([128+sx*22,128+sy*22,250,255],p);const q=205+9*noise;c.data.set([q,q,q,255],p);
 }
 ac.putImageData(a,0,0);nc.putImageData(b,0,0);rc.putImageData(c,0,0);
 const fabric=new T.MeshPhysicalMaterial({name:'Woven task chair upholstery',color:'#26333c',map:texture(al,true,[3,3]),normalMap:texture(nr,false,[3,3]),normalScale:new T.Vector2(.28,.28),roughnessMap:texture(rr,false,[3,3]),roughness:1,sheen:0.65,sheenColor:new T.Color('#809198'),sheenRoughness:.85});
 const k=canvas(1024,320),kc=k.getContext('2d');kc.fillStyle='#15191c';kc.fillRect(0,0,1024,320);
 for(let row=0;row<5;row++)for(let col=0;col<15;col++){const x=21+col*63,y=17+row*58;kc.fillStyle='#2b3439';kc.fillRect(x,y,55,49);kc.fillStyle='#161b1e';kc.fillRect(x+2,y+42,51,5);kc.fillStyle='#c1cbd0';kc.font='15px sans-serif';kc.fillText('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[(row*15+col)%36],x+9,y+17);}
 const key=new T.MeshStandardMaterial({name:'Printed keyboard caps',map:texture(k),roughness:.72,metalness:.02});
 const w=canvas(512,512),wc=w.getContext('2d'),im=wc.createImageData(512,512);
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){const p=(y*512+x)*4;const xx=x+11*Math.sin(y*.015)+4*Math.sin(y*.043),v=Math.sin(xx*.25)*9+Math.sin(xx*.81)*4+(rand()-.5)*8;im.data.set([155+v,110+v*.75,72+v*.5,255],p);}wc.putImageData(im,0,0);
 return {fabric,key,walnut:texture(w,true,[2,1])};
}
/** Depth-aware near-field AO and restrained highlight diffusion. No true GI. */
export function cinematicRenderer(renderer){
 if(!renderer.extensions.has('EXT_color_buffer_float'))return null;
 const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter,samples:0});
 rt.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.NearestFilter;
 const uniforms={tColor:{value:rt.texture},tDepth:{value:rt.depthTexture},invProjection:{value:new T.Matrix4()},resolution:{value:new T.Vector2(1,1)},projScale:{value:1}};
 const m=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:true,
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D tColor,tDepth; uniform mat4 invProjection;uniform vec2 resolution;uniform float projScale;varying vec2 vUv;
 vec3 viewPos(vec2 uv,float d){vec4 p=invProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
 float occl(vec3 p,vec3 n,vec2 uv,vec2 dir,float radius){
 vec2 q=uv+dir*radius/resolution;if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))return 0.;
 float d=texture2D(tDepth,q).x;if(d>.99998)return 0.;vec3 delta=viewPos(q,d)-p;float len=length(delta);
 return max(0.,dot(n,delta/max(len,.0001))-.12)*(1.-smoothstep(.035,.42,len))*smoothstep(.004,.018,len);
 }
 float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 void main(){vec2 uv=vUv;vec3 col=texture2D(tColor,uv).rgb;
 // Contrast-adaptive directional edge smoothing, preserving subpixel metal edges.
 vec2 px=1./resolution;
 float L=luma(texture2D(tColor,uv-vec2(px.x,0.)).rgb);
 float R=luma(texture2D(tColor,uv+vec2(px.x,0.)).rgb);
 float B=luma(texture2D(tColor,uv-vec2(0.,px.y)).rgb);
 float U=luma(texture2D(tColor,uv+vec2(0.,px.y)).rgb);
 vec2 grad=vec2(R-L,U-B);float contrast=length(grad);
 vec2 tangent=vec2(-grad.y,grad.x)/max(contrast,.00001);
 if(contrast>.085){vec3 a=texture2D(tColor,uv+tangent*px*.55).rgb;
 vec3 b=texture2D(tColor,uv-tangent*px*.55).rgb;
 col=mix(col,(a+b)*.5,min(.28,contrast*.32));}
 float d=texture2D(tDepth,uv).x;float ao=0.;
 if(d<.99998){vec3 p=viewPos(uv,d);vec3 dx=dFdx(p),dy=dFdy(p);vec3 n=normalize(cross(dx,dy));if(n.z<0.)n=-n;
 float radius=clamp(projScale*.30/max(-p.z,.08),3.,46.);
 // Fixed directions avoid sparkling noise between frames.
 for(int i=0;i<8;i++){float a=6.2831853*(float(i)+.37)/8.;vec2 dir=vec2(cos(a),sin(a));ao+=occl(p,n,uv,dir,radius*.38)+occl(p,n,uv,dir,radius);}
 ao=min(.31,ao*.082);}
 vec3 glow=vec3(0.);for(int i=0;i<6;i++){float a=6.2831853*float(i)/6.;vec2 offs=vec2(cos(a),sin(a))*5./resolution;glow+=max(texture2D(tColor,uv+offs).rgb-vec3(1.4),vec3(0.));}
 col=col*(1.-ao)+glow*.012;float vig=1.-.07*smoothstep(.36,.81,length((uv-.5)*vec2(1.15,1.)));gl_FragColor=vec4(col*vig,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const post=new T.Scene();post.add(new T.Mesh(new T.PlaneGeometry(2,2),m));const cam=new T.Camera();
 return {resize(){const p=renderer.getDrawingBufferSize(new T.Vector2());rt.setSize(p.x,p.y);uniforms.resolution.value.copy(p);},render(scene,camera){uniforms.invProjection.value.copy(camera.projectionMatrixInverse);uniforms.projScale.value=rt.height*.5*camera.projectionMatrix.elements[5];renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,cam);},dispose(){rt.dispose();m.dispose();}};
}
