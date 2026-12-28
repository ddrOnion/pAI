from PIL import Image
import numpy as np, pathlib,sys
src=pathlib.Path(sys.argv[1]);dest=pathlib.Path(sys.argv[2]);dest.parent.mkdir(parents=True,exist_ok=True)
name=src.stem
a=np.asarray(Image.open(src).convert('RGB'),dtype=np.float32)/255.
# Conservative edge-preserving reconstruction of finite-sample path-tracing noise.
for sigma,spread in [(.09,1.30),(.055,.9)]:
 p=np.pad(a,((2,2),(2,2),(0,0)),mode='edge')
 h,w,_=a.shape;ws=np.zeros((h,w,1),np.float32);acc=np.zeros_like(a)
 for dy in range(-2,3):
  for dx in range(-2,3):
   q=p[2+dy:2+dy+h,2+dx:2+dx+w];dc=np.mean((q-a)**2,axis=2,keepdims=True)
   weight=np.exp(-dc/(2*sigma*sigma)-(dx*dx+dy*dy)/(2*spread*spread))
   acc+=q*weight;ws+=weight
 a=acc/np.maximum(ws,1e-6)
# preserve microcontrast: only mild post denoise, no synthetic objects.
out=Image.fromarray(np.uint8(np.clip(a,0,1)*255+.5),'RGB')
out.save(dest,quality=88,optimize=True,progressive=True)
print(name,out.size)
